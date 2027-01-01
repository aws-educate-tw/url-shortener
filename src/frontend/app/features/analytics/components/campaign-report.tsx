import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { ChevronDown, RefreshCw } from "lucide-react";
import { DateRange } from "react-day-picker";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getToken } from "@/core/auth/token";
import { env } from "@/core/config/env";
import { channelTotals, loadCampaigns } from "../campaigns";
import { fetchAnalytics } from "./chart-widget";

const manual = { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, gcTime: 0, networkMode: "always" } as const;
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const counts = z.array(z.object({ short_code: z.string(), clicks: z.number().int().nonnegative() })).nullable();

interface Props {
  dateRange?: DateRange;
  timezone: string;
  refreshPreset?: () => void;
}

export function CampaignReport({ dateRange, timezone, refreshPreset }: Props) {
  const [params, setParams] = useSearchParams();
  const code = params.get("short_code");
  const links = useQuery({ ...manual, queryKey: ["links", "campaigns"], queryFn: loadCampaigns });
  const selected = links.data?.byCode.get(code ?? "");
  const valid = dateRange?.from && dateRange.to && dateRange.from <= dateRange.to;

  useEffect(() => {
    const session = getToken();
    function checkAccount() {
      if (session !== getToken()) window.location.reload();
    }
    window.addEventListener("storage", checkAccount);
    return () => window.removeEventListener("storage", checkAccount);
  }, []);

  const clicks = useQuery({
    ...manual,
    queryKey: ["analytics", "campaigns", dateRange, timezone],
    enabled: Boolean(selected && valid && !links.isError),
    queryFn: async () => {
      // The table view only returns the top 100. PIE returns every short code.
      const response = await fetchAnalytics(
        { type: "PIE", query: { metric: "clicks", group_by: ["short_code"] } },
        { domain: env.VITE_SHORT_DOMAIN }, dateRange, timezone
      );
      return new Map(counts.parse(response.data)?.map((row) => [row.short_code, row.clicks]));
    },
  });

  const error = links.error || (selected && clicks.error);
  const denied = isAxiosError(error) && error.response?.status === 403;
  const loading = links.isFetching || clicks.isFetching;
  const report = selected && !links.isError && channelTotals(selected, error || !valid || loading ? undefined : clicks.data);

  function refresh() {
    links.refetch();
    if (selected && valid && !links.isError) {
      if (refreshPreset) refreshPreset();
      else clicks.refetch();
    }
  }

  function select(value: string) {
    const next = new URLSearchParams(params);
    next.set("short_code", value);
    setParams(next, { replace: true });
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="campaign-select">Campaign</Label>
          <Select value={selected?.firstCode ?? ""} onValueChange={select} disabled={links.isError || !links.data?.campaigns.length}>
            <SelectTrigger id="campaign-select" className="h-11 min-w-0 [&>span]:truncate">
              <SelectValue placeholder="Select a campaign">{selected?.name}</SelectValue>
            </SelectTrigger>
            <SelectContent className="w-[var(--radix-select-trigger-width)]">
              {links.data?.campaigns.map((item) => (
                <SelectItem value={item.firstCode} key={item.firstCode} className="min-h-11 [&>span]:min-w-0">
                  <span className="block font-medium [overflow-wrap:anywhere]">{item.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.firstCode} · {item.destination}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button className="h-11 min-w-11 px-3" variant="outline" disabled={loading} onClick={refresh} aria-label="Refresh">
          <RefreshCw /><span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {denied ? "Access denied." : links.isError ? "Could not load all links. Refresh to retry." :
            "Clicks unavailable. Refresh to retry."}
        </p>
      )}
      {loading && <Skeleton className="h-24 w-full" />}
      {!error && !loading && !selected && (
        <p className="text-sm text-muted-foreground">
          {!links.data?.campaigns.length ? "No saved links with a campaign tag." :
            code ? "This link is unavailable. Choose another campaign." : "Choose a campaign to compare channels."}
        </p>
      )}
      {selected && report && !loading && (
        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 md:p-6">
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <CardTitle className="text-lg">{selected.name}</CardTitle>
              <p className="text-sm text-muted-foreground">{selected.destination}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Total clicks</p>
              <p className="text-2xl font-bold tabular-nums">{report.total?.toLocaleString() ?? "—"}</p>
            </div>
            {!valid && <p role="alert">Choose a valid start and end date.</p>}
          </CardHeader>
          <CardContent className="grid min-w-0 grid-cols-1 gap-4 p-4 pt-0 md:p-6 md:pt-0">
            {report.rows.map(({ codes, source, medium, count }) => {
              const share = report.total ? (count ?? 0) / report.total : undefined;
              return (
                <details key={codes[0]} className="group min-w-0 border-t pt-2">
                  <summary className="grid min-h-11 cursor-pointer gap-2 rounded-sm py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-medium [overflow-wrap:anywhere]">{source || "Not set"} / {medium || "Not set"}</span>
                      <span className="flex items-center gap-1 text-muted-foreground">
                        {codes.length} {codes.length === 1 ? "link" : "links"}<ChevronDown className="size-4 group-open:rotate-180" />
                      </span>
                    </span>
                    <span className="flex items-center gap-3 tabular-nums">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-primary" style={{ width: `${(share ?? 0) * 100}%` }} />
                      </span>
                      <span>{count?.toLocaleString() ?? "—"} {count === 1 ? "click" : "clicks"}</span>
                      <span className="w-14 text-right text-muted-foreground">{share == null ? "—" : percent.format(share)}</span>
                    </span>
                  </summary>
                  {codes.map((value) => {
                    const next = new URLSearchParams(params);
                    next.delete("view");
                    next.delete("domain");
                    next.set("short_code", value);
                    return (
                      <Button key={value} variant="link" className="h-auto min-h-11 max-w-full whitespace-normal px-2" asChild>
                        <Link to={{ search: next.toString() }} className="[overflow-wrap:anywhere]">{value}</Link>
                      </Button>
                    );
                  })}
                </details>
              );
            })}
          </CardContent>
        </Card>
      )}
      <p className="text-sm text-muted-foreground">
        Click share uses the current source and medium of saved links. New clicks can take a few minutes to appear.
        {links.data && !links.isError && links.data.skipped > 0 && ` Untagged or invalid links excluded: ${links.data.skipped}.`}
      </p>
    </div>
  );
}
