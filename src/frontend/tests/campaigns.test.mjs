import test from "node:test";
import assert from "node:assert/strict";
import { trackingLink } from "../app/features/campaigns/links.ts";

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

test("empty fields leave the original URL unchanged", () => {
  for (const raw of ["https://example.org", "https://example.org/a%20b?x=%20#notes"]) {
    assert.equal(trackingLink(raw, { source: "  ", campaign: "" }), raw);
  }
});

test("preserves international paths and encodes campaign text once", () => {
  const path = "/\u6d3b\u52d5";
  const campaign = "\u53f0\u5317 & \u793e\u7fa4";
  const raw = new URL(path + "?q=1#agenda", "https://example.org");
  const result = new URL(trackingLink(raw.href, { source: "event", campaign }));
  assert.equal(decodeURIComponent(result.pathname), path);
  assert.equal(result.searchParams.get("q"), "1");
  assert.equal(result.searchParams.get("utm_campaign"), campaign);
  assert.equal(result.hash, "#agenda");
});

test("requires a web destination without credentials", () => {
  for (const value of ["file:///tmp", "javascript:void(0)", "//example.org", "https://user@example.org"]) {
    assert.throws(() => trackingLink(value, {}));
  }
});
