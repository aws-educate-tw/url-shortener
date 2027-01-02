import unittest
from unittest.mock import Mock

from replay import Incomplete
from reviewer import Bridge


class BudgetTests(unittest.TestCase):
    def test_charge_previous_reply_once_when_returned_in_the_next_request(self):
        usage = dict(input_tokens=2000, output_tokens=4000, cache_read_input_tokens=0, cache_creation_input_tokens=0)
        reply = dict(role="assistant", content=[dict(type="text", text="word " * 4000)])
        bridge = Bridge([], Mock(return_value=dict(reply, usage=usage, stop_reason="tool_use")))
        prompt = dict(role="user", content="question")
        request = dict(model=bridge.model, tools=[], max_tokens=4096)
        bridge.send(dict(request, messages=[prompt]))
        bridge.spent = 240_000_000
        with self.assertRaisesRegex(Incomplete, "budget"):
            bridge.send(dict(request, messages=[prompt, dict(reply, content="x" * 30000), prompt]))
        bridge.send(dict(request, messages=[prompt, reply, prompt]))

    def test_reserve_only_a_measured_prefix_at_the_full_write_price(self):
        usage = dict(input_tokens=4, output_tokens=116, cache_read_input_tokens=3000, cache_creation_input_tokens=8000)
        invoke = Mock(return_value=dict(usage=usage, stop_reason="tool_use"))
        bridge = Bridge([], invoke)
        block = dict(type="text", text="a " * 15500)
        prompt = dict(role="user", content=[block])
        request = dict(model=bridge.model, system="policy", tools=[], max_tokens=4096)
        bridge.send(dict(request, messages=[dict(prompt, content=[dict(block, cache_control={"type": "ephemeral"})])]))
        self.assertEqual(bridge.spent, 47_229_600)
        bridge.spent = 125_000_000
        history = [prompt, dict(role="assistant", content="read"), dict(role="user", content="b " * 7000)]
        for field in ("cache_read_input_tokens", "cache_creation_input_tokens"):
            partial = {key: value for key, value in usage.items() if key != field}
            other = Bridge([], Mock(return_value=dict(usage=partial, stop_reason="tool_use")))
            other.spent = bridge.spent
            other.send(dict(request, messages=[prompt]))
            with self.assertRaisesRegex(Incomplete, "budget"):
                other.send(dict(request, messages=history))
        for change in [dict(system="changed"), dict(tools=[dict(name="file_read")]),
                       dict(messages=[dict(prompt, content=[dict(block, text="z " * 15500)]), *history[1:]])]:
            with self.assertRaisesRegex(Incomplete, "budget"):
                bridge.send(dict(request, messages=history) | change)
        bridge.send(dict(request, messages=history, max_tokens=2048))
        self.assertEqual(invoke.call_count, 2)
        bridge.spent = 399_999_999
        with self.assertRaisesRegex(Incomplete, "budget"):
            bridge.send(dict(request, messages=history))
        self.assertEqual(invoke.call_count, 2)
