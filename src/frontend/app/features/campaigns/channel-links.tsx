import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { BarChart2, Check, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { CopyButton } from "@/components/common/copy-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getToken } from "@/core/auth/token";
import { env } from "@/core/config/env";
import { createShortUrl, getShortUrl } from "../links/api/links";
import { LinkQr } from "../links/link-qr";
import { trackingLink, type CampaignTags } from "./links";

type Preset = { name: string; source: string; medium: string };
type Channel = Preset & {
  code: string;
  status: "ready" | "created" | "failed" | "conflict" | "denied";
};

function newChannel(preset: Preset): Channel {
  const code = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  return { ...preset, code, status: "ready" };
}

const domain = env.VITE_SHORT_DOMAIN;
const shortOrigin = "https://" + domain;

async function createLink(channel: Channel, url: string, campaign: string) {
  const session = getToken();
  const { code, name } = channel;
  const note = `${campaign.trim()} · ${name}`;
  try {
    const saved = await createShortUrl({
      domain_name: domain, short_code: code, long_url: url, note,
    });
    return saved.short_code === code && saved.short_url === new URL(code, shortOrigin).href &&
      saved.long_url === url &&
      saved.is_active !== false && !saved.expire_at ? "created" : "failed";
  } catch (error) {
    if (getToken() !== session || !isAxiosError(error) || error.response?.status !== 409) throw error;
    if (channel.status !== "failed") return "conflict";
    // The previous POST may have succeeded even if its response was lost.
    const saved = await getShortUrl(code, domain);
    return saved.code === code && saved.long_url === url && saved.note === note &&
      saved.is_active !== false && !saved.expire_at ? "created" : "conflict";
  }
}

interface Props {
  presets: Preset[];
  destination: string;
  tags: CampaignTags;
  locked: boolean;
  setLocked: (locked: boolean) => void;
}

export function ChannelLinks({ presets, destination, tags, locked, setLocked }: Props) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [signedIn, setSignedIn] = useState(Boolean(getToken()));
  const queryClient = useQueryClient();
  const running = useRef(false);

  useEffect(() => {
    let session = getToken();
    function syncLogin() {
      if (getToken() === session) return;
      if (session) return window.location.reload();
      session = getToken();
      setSignedIn(Boolean(session));
    }
    window.addEventListener("storage", syncLogin);
    return () => {
      running.current = false;
      window.removeEventListener("storage", syncLogin);
    };
  }, []);

  function toggle(preset: Preset) {
    setChannels(channels.some((row) => row.name === preset.name)
      ? channels.filter((row) => row.name !== preset.name)
      : [...channels, newChannel(preset)]);
  }

  const rows = channels.map((channel) => ({
    channel,
    url: destination ? trackingLink(destination, { ...tags, ...channel }) : "",
  }));
  const ready = Boolean(destination && tags.campaign.trim());
  const remaining = rows.filter(({ channel }) => channel.status !== "created");
  const denied = channels.some((row) => row.status === "denied");

  const create = useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: async () => {
      const session = getToken();
      if (!session || running.current || !ready) return;
      running.current = true;
      setLocked(true);
      try {
        for (const { channel, url } of remaining) {
          if (!running.current || getToken() !== session) break;
          let status: Channel["status"];
          try {
            status = await createLink(channel, url, tags.campaign);
          } catch (error) {
            const http = isAxiosError(error) && error.response?.status;
            status = http === 401 || http === 403 ? "denied" : "failed";
          }
          if (!running.current || getToken() !== session) break;
          setChannels((current) => current.map((row) =>
            row.code === channel.code ? { ...row, status } : row
          ));
          if (status === "denied") break;
        }
      } finally {
        running.current = false;
        queryClient.invalidateQueries({ queryKey: ["links"] });
        queryClient.invalidateQueries({ queryKey: ["short-urls"] });
      }
    },
  });

  return (
    <Card className="min-w-0 lg:col-span-3">
      <CardHeader className="p-4 md:p-6">
        <CardTitle className="text-lg">Channel links</CardTitle>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {locked ? `${rows.length - remaining.length} of ${rows.length} created`
            : !rows.length ? "Choose channels to preview a link for each one."
            : !ready ? "Enter a valid destination and campaign name."
            : "Anyone with the link can see its tags."}
        </p>
      </CardHeader>
      <CardContent className="grid min-w-0 grid-cols-1 gap-4 px-4 pb-4 md:px-6 md:pb-6">
        {!locked && (
          <div className="grid grid-cols-2 gap-2">
            {presets.map((preset) => {
              const selected = channels.some((row) => row.name === preset.name);
              return (
                <Button key={preset.name} type="button" aria-pressed={selected}
                  className="h-auto min-h-11 min-w-0 justify-start whitespace-normal px-2 text-left leading-tight [overflow-wrap:anywhere]"
                  variant={selected ? "secondary" : "outline"} onClick={() => toggle(preset)}>
                  {selected ? <Check /> : <Plus />}
                  {preset.name}
                </Button>
              );
            })}
          </div>
        )}
        {rows.map(({ channel, url }) => {
          const { name, code, status } = channel;
          const created = status === "created";
          const value = created ? new URL(code, shortOrigin).href : url;
          return (
            <section key={code} aria-label={name} className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t pt-3">
              <h3 className="text-sm font-medium [overflow-wrap:anywhere]">{name}</h3>
              <div className="flex flex-wrap gap-2">
                <CopyButton key={value} type="button" textToCopy={value} disabled={!ready}
                  className="h-11 px-3 text-sm">{created ? "Copy link" : "Copy URL"}</CopyButton>
                {created && signedIn && <LinkQr domain={domain} code={code} />}
                {created && (
                  <Button asChild variant="outline" size="sm" className="h-11">
                    <Link to={`/dashboard/analytics?short_code=${code}`} target="_blank" rel="noopener noreferrer">
                      <BarChart2 />Analytics
                    </Link>
                  </Button>
                )}
                {status === "conflict" && (
                  <Button type="button" variant="outline" className="h-11" disabled={create.isPending}
                    onClick={() => setChannels(channels.map((row) => row === channel ? newChannel(row) : row))}>
                    New code
                  </Button>
                )}
              </div>
              <output className="max-h-32 w-full select-all overflow-y-auto rounded-md bg-muted p-3 text-sm [overflow-wrap:anywhere]">
                {value || "Enter a destination URL."}
              </output>
              {status === "failed" && <p className="text-sm text-destructive">Could not confirm this link.</p>}
              {status === "conflict" && <p className="text-sm text-destructive">Short code taken. Choose a new code before retrying.</p>}
            </section>
          );
        })}
        {denied ? (
          <p role="alert" className="text-sm text-destructive">Access denied. Check your account before creating links.</p>
        ) : !signedIn ? (
          <Button asChild className="h-11">
            <Link to="/login" target="_blank" rel="noopener noreferrer">Sign in to create links</Link>
          </Button>
        ) : remaining.length > 0 && (
          <Button type="button" className="h-11" disabled={!ready || create.isPending ||
              remaining.some(({ channel }) => channel.status === "conflict")}
            onClick={() => create.mutate()}>
            {create.isPending ? "Creating…" : locked ? "Retry remaining" :
              `Create ${rows.length} ${rows.length === 1 ? "link" : "links"}`}
          </Button>
        )}
        {locked && remaining.length === 0 && (
          <Button asChild className="h-11">
            <Link to={`/dashboard/analytics?view=campaigns&short_code=${channels[0].code}`} target="_blank" rel="noopener noreferrer">
              <BarChart2 />Compare channels
            </Link>
          </Button>
        )}
        {locked && (
          <Button type="button" variant="outline" className="h-11" disabled={create.isPending}
            onClick={() => { setChannels([]); setLocked(false); }}>
            Start over
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
