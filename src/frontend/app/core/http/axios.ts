import axios from "axios";
import { env } from "../config/env";
import { getToken, removeToken } from "../auth/token";

export const apiClient = axios.create({
  baseURL: env.VITE_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Ignore late responses from an earlier session.
    const token = getToken();
    if (
      error.response?.status === 401 &&
      token &&
      error.config?.headers?.Authorization === "Bearer " + token
    ) {
      removeToken();
      // A fresh page discards private query results and open dialogs.
      window.location.replace("/login?expired=1");
    }
    return Promise.reject(error);
  }
);
