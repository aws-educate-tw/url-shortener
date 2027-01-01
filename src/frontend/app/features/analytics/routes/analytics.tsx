import { env } from "@/core/config/env";
import { useState, useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { format, startOfDay, endOfDay, subDays, subHours } from "date-fns";
import {
  Calendar as CalendarIcon,
  X,
  LayoutDashboard,
  Save,
  CheckCircle2,
  Copy,
} from "lucide-react";
import { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { type Layout, Responsive, useContainerWidth } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "@/styles/grid-layout.css";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  defaultDashboard,
  DashboardWidget,
  DASHBOARD_CONFIG_VERSION,
} from "../config/dashboard";
import { ChartWidget } from "../components/chart-widget";
import { CampaignReport } from "../components/campaign-report";
import { AnalyticsFilters } from "../components/analytics-filters";
import { ToastContent } from "@/components/common/toast-content";

const STORAGE_KEY = "analytics-dashboard-config";

export default function AnalyticsRoute() {
  const [searchParams, setSearchParams] = useSearchParams();
  const comparing = searchParams.get("view") === "campaigns";
  const switchView = new URLSearchParams(searchParams);
  if (comparing) {
    switchView.delete("view");
    switchView.delete("short_code");
  } else {
    switchView.set("view", "campaigns");
    switchView.delete("domain");
  }
  const shortCodeFilter = searchParams.get("short_code");
  const domainFilter = searchParams.get("domain") || env.VITE_SHORT_DOMAIN;

  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const [date, setDate] = useState<DateRange | undefined>(() => {
    if (fromParam && toParam) {
      const from = new Date(fromParam);
      const to = new Date(toParam);
      if (!isNaN(from.getTime()) && !isNaN(to.getTime())) {
        return { from, to };
      }
    }
    return {
      from: subDays(new Date(), 7),
      to: new Date(),
    };
  });

  const [timezone, setTimezone] = useState<string>(
    Intl.DateTimeFormat().resolvedOptions().timeZone
  );
  const [selectedPreset, setSelectedPreset] = useState<string | undefined>(
    () => {
      if (fromParam && toParam) return undefined;
      return "Last 7 Days";
    }
  );

  const handleDateSelect = (range: DateRange | undefined) => {
    setSelectedPreset(undefined);
    const adjustedRange = range
      ? {
          from: range.from,
          to: range.to ? endOfDay(range.to) : undefined,
        }
      : undefined;

    setDate(adjustedRange);

    const newParams = new URLSearchParams(searchParams);
    if (adjustedRange?.from) {
      newParams.set("from", adjustedRange.from.toISOString());
    } else {
      newParams.delete("from");
    }
    if (adjustedRange?.to) {
      newParams.set("to", adjustedRange.to.toISOString());
    } else {
      newParams.delete("to");
    }
    setSearchParams(newParams);
  };

  const handlePresetSelect = (range: DateRange, label: string) => {
    setDate(range);
    setSelectedPreset(label);
    const newParams = new URLSearchParams(searchParams);
    if (range.from) {
      newParams.set("from", range.from.toISOString());
    }
    if (range.to) {
      newParams.set("to", range.to.toISOString());
    }
    setSearchParams(newParams);
  };

  const handleTimeChange = (type: "from" | "to", timeStr: string) => {
    if (!date) return;
    const [hours, minutes] = timeStr.split(":").map(Number);
    if (isNaN(hours) || isNaN(minutes)) return;

    const newDate = { ...date };
    if (type === "from" && newDate.from) {
      const d = new Date(newDate.from);
      d.setHours(hours);
      d.setMinutes(minutes);
      newDate.from = d;
    } else if (type === "to" && newDate.to) {
      const d = new Date(newDate.to);
      d.setHours(hours);
      d.setMinutes(minutes);
      newDate.to = d;
    }

    setDate(newDate);
    setSelectedPreset(undefined); // Clear preset on manual time change

    const newParams = new URLSearchParams(searchParams);
    if (newDate.from) {
      newParams.set("from", newDate.from.toISOString());
    }
    if (newDate.to) {
      newParams.set("to", newDate.to.toISOString());
    }
    setSearchParams(newParams);
  };

  function refreshPreset() {
    if (!selectedPreset || !date?.from || !date.to) return;
    const to = new Date();
    const from = new Date(to.getTime() - (date.to.getTime() - date.from.getTime()));
    handlePresetSelect({ from, to }, selectedPreset);
  }

  const handleFilterChange = (filters: {
    domain: string;
    shortCode?: string;
  }) => {
    const newParams = new URLSearchParams(searchParams);
    if (filters.domain) {
      newParams.set("domain", filters.domain);
    } else {
      newParams.delete("domain");
    }
    if (filters.shortCode) {
      newParams.set("short_code", filters.shortCode);
    } else {
      newParams.delete("short_code");
    }
    setSearchParams(newParams);
  };

  const { width, containerRef, mounted } = useContainerWidth({
    initialWidth: 0,
  });
  const compact = width < 768;

  // Global Filters
  const filters = useMemo(() => {
    const f: Record<string, string> = {
      domain: domainFilter,
    };
    if (shortCodeFilter) {
      f.short_code = shortCodeFilter;
    }
    return f;
  }, [shortCodeFilter, domainFilter]);

  // Load config from localStorage or use default
  const [widgets, setWidgets] = useState<DashboardWidget[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          const parsed: { version: number; widgets: DashboardWidget[] } =
            JSON.parse(saved);
          if (
            parsed?.version === DASHBOARD_CONFIG_VERSION &&
            Array.isArray(parsed.widgets)
          ) {
            // Restore only positions. Saved queries may refer to retired metrics.
            return defaultDashboard.map((widget) => {
              const position = parsed.widgets.find(
                (item) => item.id === widget.id
              )?.layout;
              return position ? { ...widget, layout: position } : widget;
            });
          }
        } catch {
          return defaultDashboard;
        }
      }
    }
    return defaultDashboard;
  });

  const layouts = useMemo(
    () => ({ lg: widgets.map(({ id, layout }) => ({ i: id, ...layout })) }),
    [widgets]
  );

  const saveLayout = (next: DashboardWidget[]) => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: DASHBOARD_CONFIG_VERSION, widgets: next })
    );
  };

  // Resizing the window must never overwrite a user's desktop layout.
  const handleLayoutChange = (layout: Layout) => {
    const next = widgets.map((widget) => {
      const item = layout.find((entry) => entry.i === widget.id);
      if (!item) return widget;
      const { x, y, w, h } = item;
      return { ...widget, layout: { ...widget.layout, x, y, w, h } };
    });
    setWidgets(next);
    saveLayout(next);
  };

  const handleSaveLayout = () => {
    saveLayout(widgets);
    toast.custom((t) => (
      <ToastContent
        t={t}
        title="Layout Saved"
        icon={<CheckCircle2 className="h-5 w-5 text-success" />}
      >
        Your dashboard layout has been successfully saved.
      </ToastContent>
    ));
  };

  const handleResetLayout = () => {
    setWidgets(defaultDashboard);
    localStorage.removeItem(STORAGE_KEY);
    toast.custom((t) => (
      <ToastContent
        t={t}
        title="Layout Reset"
        icon={<CheckCircle2 className="h-5 w-5 text-success" />}
      >
        Dashboard layout has been reset to default.
      </ToastContent>
    ));
  };

  const handleCopyConfig = async () => {
    const config = {
      version: DASHBOARD_CONFIG_VERSION,
      widgets: widgets,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(config));
    } catch {
      toast.error("Could not copy the dashboard configuration.");
      return;
    }
    toast.custom((t) => (
      <ToastContent
        t={t}
        title="Config Copied"
        icon={<CheckCircle2 className="h-5 w-5 text-success" />}
      >
        Dashboard configuration copied to clipboard.
      </ToastContent>
    ));
  };

  const cards = widgets.map((widget) => (
    <div
      key={widget.id}
      className={cn(
        "min-w-0",
        compact &&
          (widget.type === "TIMESERIES" ||
            widget.type === "PIE" ||
            widget.visualization?.chartType === "bar") &&
          "h-80"
      )}
    >
      <ChartWidget
        config={widget}
        filters={filters}
        dateRange={date}
        timezone={timezone}
      />
    </div>
  ));

  return (
    <div className="flex flex-col gap-4 pt-4 md:p-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:flex-wrap xl:items-center xl:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Analytics</h2>
          <p className="text-muted-foreground">
            {comparing ? "Compare clicks across campaign channels." : "Overview of your link performance."}
          </p>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button asChild variant="outline" className={cn("h-11 md:h-10", !comparing && "col-span-2")}>
            <Link to={{ search: switchView.toString() }}>{comparing ? "Link overview" : "Compare channels"}</Link>
          </Button>
          {!comparing && <AnalyticsFilters
            className="h-11 px-3 md:h-10"
            domain={domainFilter}
            shortCode={shortCodeFilter || undefined}
            onFilterChange={handleFilterChange}
          />}
          {!comparing && !compact && (
            <div className="mr-2 flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                onClick={handleResetLayout}
                title="Reset Layout"
              >
                <LayoutDashboard className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={handleSaveLayout}
                title="Save Layout"
              >
                <Save className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={handleCopyConfig}
                title="Copy Config"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          )}
          <Select value={timezone} onValueChange={setTimezone}>
            <SelectTrigger
              aria-label="Time zone"
              className="h-11 min-w-0 sm:w-[180px] md:h-10"
            >
              <SelectValue placeholder="Select timezone" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="UTC">UTC</SelectItem>
              <SelectItem value="Asia/Taipei">Taipei (UTC+8)</SelectItem>
              <SelectItem value="America/New_York">New York (UTC-5)</SelectItem>
              <SelectItem value="Europe/London">London (UTC+0)</SelectItem>
              <SelectItem value="Europe/Paris">Paris (UTC+1)</SelectItem>
              <SelectItem value="Asia/Tokyo">Tokyo (UTC+9)</SelectItem>
            </SelectContent>
          </Select>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className={cn(
                  "col-span-2 h-11 w-full justify-start text-left font-normal sm:w-[280px] md:h-10",
                  !date && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {selectedPreset ? (
                  <span>{selectedPreset}</span>
                ) : date?.from ? (
                  date.to ? (
                    <>
                      {format(date.from, "LLL dd, y")} -{" "}
                      {format(date.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(date.from, "LLL dd, y")
                  )
                ) : (
                  <span>Pick a date</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="max-h-[var(--radix-popover-content-available-height)] w-auto max-w-[calc(100vw-1rem)] overflow-y-auto p-0"
              align="end"
              collisionPadding={8}
            >
              <div className="p-3 border-b space-y-2">
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 flex-1 md:h-9"
                    onClick={() =>
                      handlePresetSelect(
                        {
                          from: subHours(new Date(), 1),
                          to: new Date(),
                        },
                        "Last 1 Hour"
                      )
                    }
                  >
                    Last 1 Hour
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 flex-1 md:h-9"
                    onClick={() =>
                      handlePresetSelect(
                        {
                          from: subHours(new Date(), 24),
                          to: new Date(),
                        },
                        "Last 24 Hours"
                      )
                    }
                  >
                    Last 24 Hours
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 flex-1 md:h-9"
                    onClick={() =>
                      handlePresetSelect(
                        {
                          from: subDays(new Date(), 7),
                          to: new Date(),
                        },
                        "Last 7 Days"
                      )
                    }
                  >
                    Last 7 Days
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 flex-1 md:h-9"
                    onClick={() =>
                      handlePresetSelect(
                        {
                          from: subDays(new Date(), 30),
                          to: new Date(),
                        },
                        "Last 30 Days"
                      )
                    }
                  >
                    Last 30 Days
                  </Button>
                </div>
              </div>
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={date?.from}
                selected={date}
                onSelect={handleDateSelect}
                className="mx-auto"
                numberOfMonths={compact ? 1 : 2}
              />
              <div className="grid grid-cols-2 gap-2 border-t p-3 sm:gap-4">
                <div className="grid min-w-0 gap-2">
                  <Label htmlFor="start-time">Start Time</Label>
                  <Input
                    id="start-time"
                    type="time"
                    value={date?.from ? format(date.from, "HH:mm") : ""}
                    onChange={(e) => handleTimeChange("from", e.target.value)}
                    disabled={!date?.from}
                  />
                </div>
                <div className="grid min-w-0 gap-2">
                  <Label htmlFor="end-time">End Time</Label>
                  <Input
                    id="end-time"
                    type="time"
                    value={date?.to ? format(date.to, "HH:mm") : ""}
                    onChange={(e) => handleTimeChange("to", e.target.value)}
                    disabled={!date?.to}
                  />
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div ref={containerRef} className="w-full">
        {comparing ? (
          <CampaignReport
            dateRange={date}
            timezone={timezone}
            refreshPreset={selectedPreset ? refreshPreset : undefined}
          />
        ) : mounted &&
          (compact ? (
            <div className="grid grid-cols-1 gap-4 [&_.chart-drag-handle]:hidden">
              {cards}
            </div>
          ) : (
            <Responsive
              className="layout"
              layouts={layouts}
              breakpoints={{ lg: 1200, md: 0 }}
              cols={{ lg: 12, md: 10 }}
              rowHeight={60}
              dragConfig={{
                handle: ".chart-drag-handle",
                cancel: ".cancel-drag",
              }}
              width={width}
              onDragStop={handleLayoutChange}
              onResizeStop={handleLayoutChange}
            >
              {cards}
            </Responsive>
          ))}
      </div>
    </div>
  );
}
