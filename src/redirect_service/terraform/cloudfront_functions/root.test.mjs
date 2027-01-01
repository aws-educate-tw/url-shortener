import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("./copy_viewer_headers.js", import.meta.url), "utf8");
const handler = runInNewContext(source.replace("${frontend_hostname}", "app.example.org") + "\nhandler");

test("only GET and HEAD at the root redirect to the configured home", () => {
  for (const method of ["GET", "HEAD"]) {
    const request = {
      method, uri: "/", querystring: { campaign: { value: "sample" } },
      headers: { host: { value: "go.example.org" } },
    };
    const result = handler({ request });
    assert.equal(result.statusCode, 302);
    assert.equal(result.headers.location.value, "https://app.example.org/");
    assert.equal(result.headers["cache-control"].value, "no-store");
  }
});

test("short codes and preflights keep their request, host and referrer", () => {
  for (const [method, uri] of [["GET", "/spring"], ["HEAD", "/launch"], ["OPTIONS", "/"]]) {
    const headers = { host: { value: "go.example.org" }, referer: { value: "https://example.org/" } };
    const request = { method, uri, headers, querystring: { src: { value: "mail" } } };
    const result = handler({ request });
    assert.equal(result, request);
    assert.equal(result.uri, uri);
    assert.equal(result.headers["x-short-url-host"].value, "go.example.org");
    assert.equal(result.headers["x-short-url-referer"].value, "https://example.org/");
    assert.equal(result.querystring.src.value, "mail");
  }
});
