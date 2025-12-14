import { z } from "zod";

// Import Guard: Ensure this file is never bundled into client code
if (typeof window !== "undefined") {
  throw new Error("env.server.ts must not be imported in client code!");
}

const envSchema = z.object({
  API_KEY: z.string().min(1),
  SESSION_SECRET: z.string().min(1),
});

export const serverEnv = envSchema.parse({
  API_KEY: process.env.API_KEY,
  SESSION_SECRET: process.env.SESSION_SECRET,
});
