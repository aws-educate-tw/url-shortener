import { getToken } from "@/core/auth/token";
import { env } from "@/core/config/env";
import { listShortUrls, type ShortUrl } from "../links/api/links";

type Channel = { source: string; medium: string; codes: string[] };
type Campaign = { name: string; destination: string; firstCode: string; channels: Map<string, Channel> };

export async function loadCampaigns({ signal }: { signal: AbortSignal }) {
  const session = getToken();
  const links = new Map<string, ShortUrl>();
  const cursors = new Set<string>();
  let next: string | undefined;
  do {
    signal.throwIfAborted();
    if (!session || getToken() !== session) throw new Error("Account changed");
    const page = await listShortUrls(env.VITE_SHORT_DOMAIN, 100, next);
    for (const link of page.data) links.set(link.short_code, link);
    next = page.next_last_evaluated_key;
    if (next && cursors.has(next)) throw new Error("Repeated link page");
    if (next) cursors.add(next);
  } while (next);

  return indexLinks([...links.values()]);
}

export function indexLinks(links: ShortUrl[]) {
  const campaigns = new Map<string, Campaign>();
  const byCode = new Map<string, Campaign>();
  let skipped = 0;
  links.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  for (const link of links) {
    const code = link.short_code;
    const url = URL.canParse(link.long_url) ? new URL(link.long_url) : null;
    const name = url?.searchParams.get("utm_campaign")?.trim();
    if (!url || !name || !/^https?:$/.test(url.protocol) || url.username || url.password) {
      skipped++;
      continue;
    }
    const source = url.searchParams.get("utm_source")?.trim() || "";
    const medium = url.searchParams.get("utm_medium")?.trim() || "";
    for (const key of [...url.searchParams.keys()]) {
      if (key.toLowerCase().startsWith("utm_")) url.searchParams.delete(key);
    }
    const id = JSON.stringify([name, url.href]);
    let campaign = campaigns.get(id);
    if (!campaign) {
      campaign = { name, destination: url.host + url.pathname, firstCode: code, channels: new Map() };
      campaigns.set(id, campaign);
    }
    const key = JSON.stringify([source, medium]);
    const channel: Channel = campaign.channels.get(key) ?? { source, medium, codes: [] };
    channel.codes.push(code);
    campaign.channels.set(key, channel);
    byCode.set(code, campaign);
  }
  return { links, campaigns: [...campaigns.values()], byCode, skipped };
}

export function channelTotals(campaign: Campaign, clicks?: Map<string, number>) {
  const rows = [...campaign.channels.values()].map((channel) => ({
    ...channel,
    count: clicks && channel.codes.reduce((sum, code) => sum + (clicks.get(code) ?? 0), 0),
  }));
  rows.sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
  const total = clicks && rows.reduce((sum, row) => sum + (row.count ?? 0), 0);
  return { rows, total };
}
