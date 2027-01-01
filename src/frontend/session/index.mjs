import { randomUUID } from "node:crypto";

const cookie = "__Host-shortener=";
const flags = "; Path=/; Secure; HttpOnly; SameSite=Strict";

function reply(statusCode, data, cookies) {
  return {
    statusCode, cookies,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
    body: statusCode === 204 ? "" : JSON.stringify(data ?? {}),
  };
}

// Only forward dashboard operations. Never use a request URL as the upstream.
function linkPath(method, path) {
  if (path === "/analytics/query" && method === "POST") return path;
  if (path === "/short-urls" && ["GET", "POST"].includes(method)) return path;
  if (!path.startsWith("/short-urls/") || !["GET", "PATCH", "DELETE"].includes(method)) return;
  const code = decodeURIComponent(path.slice("/short-urls/".length));
  if (code && code !== "." && code !== ".." && !/[\\/%]/.test(code)) {
    return "/short-urls/" + encodeURIComponent(code);
  }
}

async function signIn(body) {
  const result = await fetch(process.env.AUTH_API + "/auth/login", {
    method: "POST", headers: { "content-type": "application/json" }, body,
    redirect: "error", signal: AbortSignal.timeout(9000),
  });
  if (!result.ok) return reply(result.status);
  const { access_token: token } = await result.json();
  if (typeof token !== "string" || !/^[\w.-]+$/.test(token) || token.length > 3900) {
    return reply(502);
  }
  // The public revision detects stale tabs. It cannot authorize a request on its own.
  const revision = randomUUID();
  return reply(200, { revision }, [cookie + revision + ":" + token + flags]);
}

export async function handler(event) {
  const { headers, rawPath, rawQueryString, cookies = [] } = event;
  const { method } = event.requestContext.http;
  const origin = headers.origin;
  if ((method !== "GET" || origin) && (!origin || origin !== process.env.APP_ORIGIN)) {
    return reply(403);
  }
  if (headers["sec-fetch-site"] && headers["sec-fetch-site"] !== "same-origin") return reply(403);
  if (!rawPath.startsWith("/api/")) return reply(404);
  const path = rawPath.slice(4);
  const body = event.isBase64Encoded ? Buffer.from(event.body, "base64") : event.body;
  if (body && headers["content-type"]?.split(";")[0] !== "application/json") return reply(415);

  try {
    if (method === "POST" && path === "/auth/login") return await signIn(body);
    const revision = headers["x-session-revision"];
    const session = cookies.find((value) => value.startsWith(cookie))?.slice(cookie.length);
    if (!revision || !session || session.split(":", 1)[0] !== revision) return reply(401);
    if (method === "POST" && path === "/auth/logout") {
      return reply(204, undefined, [cookie + flags + "; Max-Age=0"]);
    }

    const profile = method === "GET" && path === "/auth/users/me";
    const route = profile ? path : linkPath(method, path);
    if (!route) return reply(404);
    const base = profile ? process.env.AUTH_API : process.env.LINKS_API;
    const query = !profile && rawQueryString ? "?" + rawQueryString : "";
    const result = await fetch(base + route + query, {
      method, body: method === "GET" ? undefined : body,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + session.slice(revision.length + 1),
      },
      redirect: "error", signal: AbortSignal.timeout(profile ? 9000 : 27000),
    });
    if (result.status === 403 && !profile) {
      // Some gateways return 403 on expiry. Recheck identity, never replay a write.
      const check = await fetch(process.env.AUTH_API + "/auth/users/me", {
        headers: { authorization: "Bearer " + session.slice(revision.length + 1) },
        redirect: "error", signal: AbortSignal.timeout(2000),
      });
      if (check.status === 401) return reply(401);
      if (!check.ok && check.status !== 403) return reply(503);
    }
    if (!result.ok || result.status === 204) return reply(result.status);
    const data = await result.json();
    if (profile) return reply(200, { username: data.username, email: data.email });
    return reply(result.status, data);
  } catch {
    return reply(502);
  }
}
