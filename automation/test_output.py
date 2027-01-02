import json
import unittest
from unittest.mock import Mock

from replay import Incomplete
from reviewer import Bridge, stop_reason


class OutputTests(unittest.TestCase):
    def test_only_fixed_stop_reasons_reach_the_job_log(self):
        for reason in ("budget: input", "budget: output", "request size", "response: truncated", "coverage"):
            self.assertEqual(stop_reason(Incomplete(reason)), reason)
        for error in (RuntimeError("private text"), Incomplete("coverage: private text")):
            self.assertNotIn("private", stop_reason(error))

    def test_fit_output_without_accepting_a_truncated_review(self):
        result = dict(usage=dict(input_tokens=30, output_tokens=1024), stop_reason="max_tokens")
        invoke = Mock(return_value=result)
        request = dict(model=Bridge.model, messages=[], tools=[], max_tokens=4096)
        remaining = (len(json.dumps(request)) + 4096) * 5500 + 1024 * 22000
        for shortfall, reason in [(1, "budget"), (0, "response")]:
            bridge = Bridge([], invoke)
            bridge.spent = 400_000_000 - remaining + shortfall
            with self.assertRaisesRegex(Incomplete, reason):
                bridge.send(request.copy())
        invoke.assert_called_once_with("ocr", request=dict(request, max_tokens=1024))
