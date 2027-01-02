import unittest
from unittest.mock import Mock

from replay import Incomplete
from reviewer import Bridge


class BudgetTests(unittest.TestCase):
    def test_reserve_only_a_measured_prefix_at_the_full_write_price(self):
        usage = dict(input_tokens=4, output_tokens=116, cache_read_input_tokens=3000, cache_creation_input_tokens=8000)
        invoke = Mock(return_value=dict(usage=usage, stop_reason="tool_use"))
        bridge = Bridge([], invoke)
        block = dict(type="text", text="a " * 15500)
        prompt = dict(role="user", content=[block])
        request = dict(model=bridge.model, system="policy", tools=[], max_tokens=4096)
        bridge.send(dict(request, messages=[dict(prompt, content=[dict(block, cache_control={"type": "ephemeral"})])]))
        self.assertEqual(bridge.spent, 47_229_600)
        history = [prompt, dict(role="assistant", content="read"), dict(role="user", content="b " * 7000)]
        for change in [dict(system="changed"), dict(tools=[dict(name="file_read")]),
                       dict(messages=[dict(prompt, content=[dict(block, text="z " * 15500)]), *history[1:]])]:
            with self.assertRaisesRegex(Incomplete, "budget"):
                bridge.send(dict(request, messages=history) | change)
        bridge.send(dict(request, messages=history))
        self.assertEqual(invoke.call_count, 2)
        bridge.spent = 399_999_999
        with self.assertRaisesRegex(Incomplete, "budget"):
            bridge.send(dict(request, messages=history))
        self.assertEqual(invoke.call_count, 2)
