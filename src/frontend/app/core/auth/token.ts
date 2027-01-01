// The only browser-readable token is a public change marker. The credential
// stays in the HTTP-only cookie. Pin the marker during work in this tab.
const key = "login_revision";
let revision: string | null = null;
if (typeof window !== "undefined") {
  localStorage.removeItem("access_token");
  revision = localStorage.getItem(key);
}

export const getToken = () => revision;

export function setRevision(value: string | null) {
  if (value) localStorage.setItem(key, value);
  else localStorage.removeItem(key);
  revision = value;
}

export function currentSession(value: string | null) {
  return value === revision && revision === localStorage.getItem(key);
}

export function subscribeSession(notify: () => void) {
  function sync() {
    if (currentSession(revision)) return notify();
    // Account changes discard the old UI and all in-flight queries. A guest
    // signing in elsewhere can keep their unsubmitted campaign draft.
    if (revision) return window.location.reload();
    revision = localStorage.getItem(key);
    notify();
  }
  window.addEventListener("storage", sync);
  window.addEventListener("pageshow", sync);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener("pageshow", sync);
  };
}

export function loginPath(expired = false) {
  const { pathname, search } = window.location;
  const analytics = pathname.toLowerCase().replace(/\/$/, "") === "/dashboard/analytics";
  const compare = new URLSearchParams(search).get("view") === "campaigns";
  const params = new URLSearchParams({ view: analytics ? (compare ? "campaigns" : "analytics") : "links" });
  if (expired) params.set("expired", "1");
  return "/login?" + params;
}
