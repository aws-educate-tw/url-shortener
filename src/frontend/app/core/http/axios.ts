import axios from "axios";
import { currentSession, getToken, loginPath, setRevision } from "../auth/token";

export const apiClient = axios.create({ baseURL: "/api", timeout: 30000 });

apiClient.interceptors.request.use(async (config) => {
  const revision = getToken();
  const login = config.url === "/auth/login";
  if (!login && !revision) throw new Error("Sign in required");
  if (revision) config.headers.set("X-Session-Revision", revision);

  // CloudFront signs the Lambda URL request. Hash exactly the JSON we send.
  if (config.data !== undefined) {
    const json = JSON.stringify(config.data);
    const bytes = new TextEncoder().encode(json);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    config.headers.set("X-Amz-Content-Sha256", Array.from(digest, b => b.toString(16).padStart(2, "0")).join(""));
    config.headers.setContentType("application/json");
    config.data = json;
  }
  if (!currentSession(revision)) throw new Error("Account changed");
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    const revision = response.config.headers["X-Session-Revision"] ?? null;
    if (!currentSession(revision)) throw new Error("Account changed");
    return response;
  },
  (error) => {
    const revision = error.config?.headers?.["X-Session-Revision"];
    if (error.response?.status === 401 && revision && currentSession(revision)) {
      setRevision(null);
      window.location.replace(loginPath(true));
    }
    return Promise.reject(error);
  }
);
