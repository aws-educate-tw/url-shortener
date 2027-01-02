import assert from "node:assert/strict";
import test from "node:test";
import { handler } from "../session/index.mjs";

process.env.APP_ORIGIN = "https://app.example.org";
process.env.AUTH_API = "https://auth.example.org/stage";
process.env.LINKS_API = "https://api.example.org/stage";

function request(method, path, revision, cookies) {
  return {
    requestContext: { http: { method } }, rawPath: "/api/" + path, cookies,
    headers: { origin: process.env.APP_ORIGIN, "x-session-revision": revision, "content-type": "application/json" },
  };
}

test("sign-in returns a public revision and keeps the credential in a host cookie", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({ access_token: "fixture" }));
  const login = await handler({ ...request("POST", "auth/login"), body: "{}" });
  assert.equal(login.statusCode, 200);
  const { revision } = JSON.parse(login.body);
  assert.ok(revision);
  assert.doesNotMatch(login.body, /fixture/);
  assert.match(login.cookies[0], /^__Host-shortener=.+; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
  const cookies = [login.cookies[0].split(";")[0]];
  const list = request("GET", "short-urls", revision, cookies);
  list.rawQueryString = "limit=20";
  upstream.mock.mockImplementation(async (url, init) => {
    assert.equal(url, process.env.LINKS_API + "/short-urls?limit=20");
    assert.equal(init.headers.authorization, "Bearer fixture");
    assert.equal(init.headers.cookie, undefined);
    return Response.json({ data: [] });
  });
  const result = await handler(list);
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers["cache-control"], "private, no-store");
  const logout = await handler(request("POST", "auth/logout", revision, cookies));
  assert.equal(logout.statusCode, 204);
  assert.match(logout.cookies[0], /Max-Age=0/);
});

test("missing sessions, stale tabs, foreign writes and unknown routes stop locally", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch", () => assert.fail());
  const cookies = ["__Host-shortener=current:fixture"];
  assert.equal((await handler(request("GET", "auth/users/me"))).statusCode, 401);
  assert.equal((await handler(request("POST", "short-urls", "old", cookies))).statusCode, 401);
  for (const origin of [undefined, "https://other.example.org"]) {
    const write = request("POST", "auth/login");
    write.headers.origin = origin;
    assert.equal((await handler(write)).statusCode, 403);
  }
  for (const path of ["other", "short-urls/..", "short-urls/a%2Fb"]) {
    assert.equal((await handler(request("GET", path, "current", cookies))).statusCode, 404);
  }
  assert.equal(upstream.mock.callCount(), 0);
});

test("upstream failures keep their status without forwarding sensitive content", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch");
  const report = request("POST", "analytics/query", "demo", ["__Host-shortener=demo:fixture"]);
  for (const status of [401, 403, 404, 409, 429, 503]) {
    upstream.mock.mockImplementation(async () => new Response("private", { status }));
    const response = await handler(report);
    assert.equal(response.statusCode, status);
    assert.doesNotMatch(response.body, /private/);
  }
  assert.equal(upstream.mock.calls.filter(({ arguments: [, init] }) => init.method === "POST").length, 6);
  upstream.mock.mockImplementation(async (url) => new Response(null, { status: url.endsWith("/me") ? 401 : 403 }));
  assert.equal((await handler(report)).statusCode, 401);
});
