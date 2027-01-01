import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { isAxiosError } from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { CopyButton } from "@/components/common/copy-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getToken } from "@/core/auth/token";
import { env } from "@/core/config/env";
import { indexLinks } from "../analytics/campaigns";
import { createShortUrl, getShortUrl } from "../links/api/links";

const domain = env.VITE_SHORT_DOMAIN;
const schema = z.object({
  url: z.string().trim().refine((value) => {
    if (!/^https?:\/\//i.test(value) || !URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password;
  }, "Enter an HTTP or HTTPS URL without credentials."),
});

export function QuickLink() {
  const client = useQueryClient();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { url: "" } });
  const { isSubmitting, errors } = form.formState;
  const [result, setResult] = useState("");
  const pending = useRef<{ url: string; code: string } | null>(null);
  const running = useRef(false);

  const submit = form.handleSubmit(async ({ url }) => {
    const session = getToken();
    if (!session || running.current) return;
    const retry = pending.current?.url === url;
    const code = retry && pending.current ? pending.current.code : crypto.randomUUID().replaceAll("-", "").slice(0, 12);
    pending.current = { url, code };
    running.current = true;
    try {
      const saved = await createShortUrl({ long_url: url, short_code: code, domain_name: domain }).catch(async (error) => {
        if (getToken() !== session || !isAxiosError(error) || error.response?.status !== 409) throw error;
        if (!retry) { pending.current = null; throw error; }
        const existing = await getShortUrl(code, domain);
        if (existing.is_active === false || existing.expire_at) throw error;
        return { ...existing, short_code: existing.code, domain };
      });
      if (getToken() !== session) return;
      if (saved.short_code !== code || saved.long_url !== url) throw new Error("Unconfirmed link");
      pending.current = null;
      form.reset();
      setResult("https://" + domain + "/" + code);
      const key = ["links", "campaigns"];
      if (client.isFetching({ queryKey: key })) {
        await client.cancelQueries({ queryKey: key });
        if (!client.getQueryData(key)) client.refetchQueries({ queryKey: key });
      }
      client.setQueryData<ReturnType<typeof indexLinks>>(key, (data) =>
        data && indexLinks([saved, ...data.links.filter((item) => item.short_code !== code)]));
      client.invalidateQueries({ queryKey: ["links"], refetchType: "none" });
    } catch (error) {
      const denied = isAxiosError(error) && error.response?.status === 403;
      form.setError("url", { message: denied ? "Access denied." : "Could not confirm this link. Try again." });
    } finally {
      running.current = false;
    }
  });

  return (
    <Card className="space-y-2 p-4 md:p-6">
      <Label htmlFor="destination">Destination URL</Label>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <Input id="destination" className="h-11 min-w-0" inputMode="url" autoComplete="off" readOnly={isSubmitting}
          placeholder="https://example.org/page" aria-invalid={!!errors.url} aria-describedby="url-message"
          {...form.register("url", { onChange: () => setResult("") })} />
        <Button className="h-11" disabled={isSubmitting}><Link2 />{isSubmitting ? "Creating…" : "Shorten link"}</Button>
      </form>
      <div id="url-message" className="text-sm" aria-live="polite">
        {errors.url && <span className="text-destructive">{errors.url.message}</span>}
        {result && <div className="flex items-center justify-between gap-2 font-medium [overflow-wrap:anywhere]">
          {result}<CopyButton className="h-11" textToCopy={result} />
        </div>}
      </div>
    </Card>
  );
}
