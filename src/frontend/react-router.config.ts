import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Config } from "@react-router/dev/config";

export default {
  ssr: false,
  // Keep the existing static entry point and its production health check.
  prerender: ["/campaigns"],
  async buildEnd({ reactRouterConfig, viteConfig }) {
    // Allow only the generated inline bootstrap scripts on the public entry.
    const file = join(
      reactRouterConfig.buildDirectory,
      "client/campaigns/index.html"
    );
    const html = await readFile(file, "utf8");
    const hashes = Array.from(
      html.matchAll(/<script\b[^>]*>(.*?)<\/script>/gs),
      ([, script]) =>
        `'sha256-${createHash("sha256").update(script).digest("base64")}'`
    );
    const { VITE_API_URL, VITE_AUTH_API_URL } = viteConfig.env;
    const policy = [
      "default-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      `script-src 'self' ${hashes.join(" ")}`,
      `connect-src 'self' ${new URL(VITE_API_URL).origin} ${new URL(VITE_AUTH_API_URL).origin}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: https://ui-avatars.com",
    ].join("; ");
    const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}"/>`;
    await writeFile(file, html.replace("<head>", "<head>" + meta));
  },
} satisfies Config;
