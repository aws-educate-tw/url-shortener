import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { startOfDay, subDays } from "date-fns";
import { ArrowUpRight, BarChart2, Link2, LogIn, Megaphone, RefreshCw, ShieldQuestion, Unplug } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router";
import { z } from "zod";
import { CopyButton } from "@/components/common/copy-button";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getToken, removeToken } from "@/core/auth/token";
import { env } from "@/core/config/env";
import { accountQuery } from "../../auth/api/auth";
import { loadCampaigns } from "../../analytics/campaigns";
import { fetchAnalytics } from "../../analytics/components/chart-widget";
import { QuickLink } from "../quick-link";

const domain = env.VITE_SHORT_DOMAIN;
const manual = { retry: false, retryOnMount: false, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 300_000 };
const counts = z.array(z.object({ short_code: z.string(), clicks: z.number().int().nonnegative() })).nullable();

async function loadClicks(zone: string) {
  const to = new Date();
  const response = await fetchAnalytics(
    { type: "PIE", query: { metric: "clicks", group_by: ["short_code"] } },
    { domain }, { from: startOfDay(subDays(to, 6)), to }, zone
  );
  const rows = counts.parse(response.data) ?? [];
  return { total: rows.reduce((sum, row) => sum + row.clicks, 0), clicks: new Map(rows.map(r => [r.short_code, r.clicks])) };
}

function channels(team: Awaited<ReturnType<typeof loadCampaigns>>, report: Awaited<ReturnType<typeof loadClicks>>) {
  const totals = new Map<string, { name: string; count: number }>();
  for (const campaign of team.campaigns) {
    for (const [key, { source, medium, codes }] of campaign.channels) {
      if (!source || !medium) continue;
      const row = totals.get(key) ?? { name: source + " / " + medium, count: 0 };
      for (const code of codes) row.count += report.clicks.get(code) ?? 0;
      if (row.count) totals.set(key, row);
    }
  }
  const top = [...totals.values()].sort((a, b) => b.count - a.count).slice(0, 3);
  const other = report.total - top.reduce((sum, row) => sum + row.count, 0);
  if (other) top.push({ name: "Other / untagged", count: other });
  return top;
}

export default function Overview() {
  const user = useQuery(accountQuery);
  const enabled = user.isSuccess;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const links = useQuery({ ...manual, enabled, queryKey: ["links", "campaigns"], queryFn: loadCampaigns });
  const clicks = useQuery({
    ...manual, enabled, queryKey: ["analytics", "home", zone, startOfDay(new Date())], queryFn: () => loadClicks(zone),
  });
  const error = user.error;
  const expired = isAxiosError(error) && error.response?.status === 401;
  useEffect(() => {
    if (!expired) return;
    const token = getToken();
    if (token && error.config?.headers?.Authorization !== "Bearer " + token) {
      window.location.reload();
      return;
    }
    removeToken();
    window.location.replace("/login?expired=1");
  }, [expired, error]);

  if (expired || (user.isPending && !user.isFetched)) return <Skeleton className="mt-4 h-32" />;
  const denied = [user, links, clicks].some(q => isAxiosError(q.error) && q.error.response?.status === 403);
  if (!user.isSuccess || denied) {
    const Icon = denied ? ShieldQuestion : Unplug;
    return (
      <div className="m-auto flex w-full max-w-sm flex-col items-center py-8 text-center">
        <div className="mb-6 rounded-2xl bg-chart-2/10 p-4 text-chart-2 ring-8 ring-chart-2/5">
          <Icon className="size-8" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <div role="alert">
          <h2 className="text-balance text-2xl font-bold tracking-tight">
            {denied ? "We couldn’t verify access" : "We couldn’t load your account"}
          </h2>
          <p className="mt-2 text-pretty text-sm leading-6 text-muted-foreground">
            {denied ? "Your session may have expired. Sign in again or use a different account."
              : "Check your connection and try again."}
          </p>
        </div>
        <div className="mt-6 flex w-full flex-col justify-center gap-2 min-[420px]:flex-row">
          {!denied && (
            <Button className="h-11" aria-disabled={user.isFetching}
              onClick={() => user.refetch({ cancelRefetch: false })}>
              <RefreshCw className={user.isFetching ? "motion-safe:animate-spin" : ""} />
              {user.isFetching ? "Checking…" : "Try again"}
            </Button>
          )}
          <Button className="h-11" variant={denied ? "default" : "outline"}
            onClick={() => { removeToken(); window.location.replace("/login"); }}>
            {denied && <LogIn />} Sign in again
          </Button>
        </div>
      </div>
    );
  }

  const team = links.data;
  const report = clicks.data;
  const metrics = [
    { name: "Links", value: team?.links.length, icon: Link2, to: "/dashboard/links", loading: links.isPending },
    { name: "Campaigns", value: team?.campaigns.length, icon: Megaphone, to: "/campaigns", loading: links.isPending },
    { name: "Clicks · 7d", value: report?.total, icon: BarChart2, to: "/dashboard/analytics", loading: clicks.isPending },
  ];
  const waiting = <Skeleton className="h-16" />;
  const empty = links.isPending ? waiting : !team ? "Links unavailable." : null;
  return (
    <div className="flex flex-col gap-4 pt-4 md:p-8">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight">Home</h2>
          <p className="truncate text-muted-foreground">Welcome back, {user.data.username}</p>
        </div>
        <Button variant="outline" className="h-11 min-w-11 px-3" aria-label="Refresh" disabled={links.isFetching || clicks.isFetching}
          onClick={() => { links.refetch(); clicks.refetch(); }}><RefreshCw /><span className="hidden sm:inline">Refresh</span></Button>
      </div>
      <QuickLink />
      {[links, clicks].map((q, i) => q.isError && <p key={i} role="alert" className="text-sm text-destructive">
        {i ? "Clicks" : "Links"} · {q.data ? "Refresh failed. Last updated " + new Date(q.dataUpdatedAt).toLocaleTimeString() : "Unavailable. Refresh to retry."}
      </p>)}
      <Card className="grid grid-cols-3 divide-x text-sm">
        {metrics.map(({ name, icon: Icon, to, value, loading }) => (
          <Link key={name} to={to} className="min-w-0 p-2 hover:bg-muted sm:p-5">
            <span className="flex items-center gap-2 text-xs text-muted-foreground sm:text-sm"><Icon className="hidden size-4 sm:block" />{name}</span>
            {loading ? waiting : <strong className="block text-xl tracking-tight [overflow-wrap:anywhere] sm:text-3xl">{value?.toLocaleString() ?? "—"}</strong>}
          </Link>
        ))}
      </Card>
      <div className="grid grid-cols-1 items-start gap-4 text-sm xl:grid-cols-2">
        <Card className="grid grid-cols-1 gap-3 p-4 md:p-6">
          <CardTitle className="text-lg">Top channels · Last 7 days</CardTitle>
          {clicks.isPending ? waiting : !report ? "Clicks unavailable." : !report.total ? "No clicks recorded in the last 7 days." :
            !team ? empty : channels(team, report).map(({ name, count }, i) => (
              <div key={i}>
                <div className="flex justify-between gap-2 tabular-nums"><span className="truncate" title={name}>{name}</span>
                  <span className="shrink-0">{count.toLocaleString()} · {Math.round(count / report.total * 100)}%</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-chart-2" style={{ width: count / report.total * 100 + "%" }} />
                </div>
              </div>
            ))}
          <p className="text-xs text-muted-foreground">New clicks may take a few minutes to appear.</p>
          <h3 className="border-t pt-4 font-semibold">Recent campaigns</h3>
          {empty ?? (team?.campaigns.length ? team.campaigns.slice(0, 3).map(({ firstCode, name, destination }) => (
            <Link key={firstCode} className="flex min-h-11 items-center justify-between gap-2 hover:underline"
              to={"/dashboard/analytics?view=campaigns&short_code=" + encodeURIComponent(firstCode)}>
              <span className="truncate" title={name}>{name}<span className="block truncate text-xs text-muted-foreground">{destination}</span></span>
              <ArrowUpRight className="size-4 shrink-0" />
            </Link>
          )) : "No campaigns yet.")}
        </Card>
        <Card className="grid grid-cols-1 gap-2 p-4 md:p-6">
          <CardTitle className="text-lg">Recently created by the team</CardTitle>
          <p className="text-muted-foreground">Latest links</p>
          {empty ?? (team?.links.length ? team.links.slice(0, 5).map(({ short_code: code, created_at }) => (
            <div key={code} className="flex items-center justify-between gap-2 border-t py-2">
              <Link className="flex min-h-11 min-w-0 flex-col justify-center hover:underline" to={"/dashboard/analytics?short_code=" + encodeURIComponent(code)}>
                <span className="truncate font-medium" title={code}>{code}</span>
                <span className="truncate text-xs text-muted-foreground">{new Date(created_at).toLocaleDateString()}</span>
              </Link>
              <CopyButton className="h-11" textToCopy={"https://" + domain + "/" + code} aria-label={"Copy " + code} />
            </div>
          )) : "No links found.")}
        </Card>
      </div>
    </div>
  );
}
