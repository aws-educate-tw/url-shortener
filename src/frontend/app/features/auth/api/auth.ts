import axios from "axios";
import { env } from "../../../core/config/env";
import { z } from "zod";
import { getToken } from "../../../core/auth/token";

export const loginSchema = z.object({
  account: z.string().min(1, "Account is required"),
  password: z.string().min(1, "Password is required"),
});

export type LoginCredentials = z.infer<typeof loginSchema>;

export interface LoginResponse {
  message: string;
  access_token: string;
}

export interface User {
  email: string;
  user_id: string;
  username: string;
}

const authClient = axios.create({
  baseURL: env.VITE_AUTH_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

authClient.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export const login = async (
  credentials: LoginCredentials
): Promise<LoginResponse> => {
  const response = await authClient.post<LoginResponse>(
    "/auth/login",
    credentials
  );
  return response.data;
};

export const getUserMe = async (): Promise<User> => {
  const response = await authClient.get<User>("/auth/users/me");
  return response.data;
};
