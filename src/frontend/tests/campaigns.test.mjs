import test from "node:test";
import assert from "node:assert/strict";
import { trackingLink } from "../public/campaigns/links.mjs";

test("preserves fragments and unrelated repeated parameters", () => {
  const url = new URL(trackingLink("https://example.org/path?a=1&a=2#agenda", { campaign: "Taiwan & friends" }));
  assert.deepEqual(url.searchParams.getAll("a"), ["1", "2"]);
  assert.equal(url.hash, "#agenda");
  assert.equal(url.searchParams.get("utm_campaign"), "Taiwan & friends");
});

test("overwrites supplied tags once and retains unspecified tags", () => {
  const link = trackingLink("https://example.org?utm_source=a&utm_source=b&utm_term=go", { source: "web" });
  assert.deepEqual(new URL(link).searchParams.getAll("utm_source"), ["web"]);
  assert.equal(new URL(link).searchParams.get("utm_term"), "go");
});

test("requires a web destination without credentials", () => {
  for (const value of ["file:///tmp", "javascript:void(0)", "//example.org", "https://user@example.org"]) {
    assert.throws(() => trackingLink(value, {}));
  }
});
