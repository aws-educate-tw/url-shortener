import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { getToken, setRevision, subscribeSession } from "@/core/auth/token";
import { apiClient } from "@/core/http/axios";

export const loginSchema = z.object({
  account: z.string().min(1, "Account is required"),
  password: z.string().min(1, "Password is required"),
});

export type LoginCredentials = z.infer<typeof loginSchema>;

const account = z.object({ username: z.string().trim().min(1), email: z.string().email() });

export async function login(credentials: LoginCredentials) {
  const { data } = await apiClient.post("/auth/login", credentials, { timeout: 12000 });
  return z.string().min(1).parse(data.revision);
}

export function useAccount() {
  const revision = useSyncExternalStore(subscribeSession, getToken, () => null);
  return useQuery({
    queryKey: ["user", revision],
    enabled: Boolean(revision),
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get("/auth/users/me", { signal, timeout: 12000 });
      return account.parse(data);
    },
    retry: false,
    networkMode: "always",
    refetchOnWindowFocus: false,
  });
}

export async function signOut() {
  await apiClient.post("/auth/logout", {}, { timeout: 12000 });
  setRevision(null);
  window.location.replace("/login");
}
