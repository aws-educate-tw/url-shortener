import { z } from "zod";

const envSchema = z.object({
  VITE_SHORT_DOMAIN: z.string().regex(/^[a-z0-9.-]+$/i),
  VITE_API_URL: z.string().url(),
  VITE_AUTH_API_URL: z.string().url(),
});

export const env = envSchema.parse({
  VITE_SHORT_DOMAIN: import.meta.env.VITE_SHORT_DOMAIN,
  VITE_API_URL: import.meta.env.VITE_API_URL,
  VITE_AUTH_API_URL: import.meta.env.VITE_AUTH_API_URL,
});
