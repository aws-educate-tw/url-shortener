import { env } from "@/core/config/env";
import { useState, useMemo, useCallback, useEffect } from "react";
import { useSearchParams } from "react-router";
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
import { Responsive, useContainerWidth } from "react-grid-layout";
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
import { AnalyticsFilters } from "../components/analytics-filters";
import { ToastContent } from "@/components/common/toast-content";

const STORAGE_KEY = "analytics-dashboard-config";

export default function AnalyticsRoute() {
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [currentBreakpoint, setCurrentBreakpoint] = useState<string>("lg");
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

  const { width, containerRef, mounted } = useContainerWidth();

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
          const parsed = JSON.parse(saved);
          // Check version to force update if config structure changes
          if (
            parsed &&
            typeof parsed === "object" &&
            "version" in parsed &&
            parsed.version === DASHBOARD_CONFIG_VERSION
          ) {
            return parsed.widgets;
          }
        } catch (e) {
          console.error("Failed to parse dashboard config", e);
        }
      }
    }
    return defaultDashboard;
  });

  // Auto-save layout changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: DASHBOARD_CONFIG_VERSION,
          widgets: widgets,
        })
      );
    }
  }, [widgets]);

  // Generate layouts for RGL based on current widgets state
  const layouts = useMemo(
    () => ({
      lg: widgets.map((widget) => ({
        i: widget.id,
        x: widget.layout.x,
        y: widget.layout.y,
        w: widget.layout.w,
        h: widget.layout.h,
        minW: widget.layout.minW,
        minH: widget.layout.minH,
      })),
    }),
    [widgets]
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleLayoutChange = useCallback(
    (currentLayout: any[]) => {
      // Save layout changes regardless of breakpoint
      // This ensures user adjustments are always persisted

      setWidgets((prevWidgets) => {
        const newWidgets = prevWidgets.map((widget) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const layoutItem = currentLayout.find((l: any) => l.i === widget.id);
          if (layoutItem) {
            return {
              ...widget,
              layout: {
                ...widget.layout,
                x: layoutItem.x,
                y: layoutItem.y,
                w: layoutItem.w,
                h: layoutItem.h,
              },
            };
          }
          return widget;
        });
        return newWidgets;
      });
    },
    [currentBreakpoint]
  );

  const handleBreakpointChange = useCallback((newBreakpoint: string) => {
    setCurrentBreakpoint(newBreakpoint);
  }, []);

  const handleSaveLayout = () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: DASHBOARD_CONFIG_VERSION,
        widgets: widgets,
      })
    );
    toast.custom((t) => (
      <ToastContent
        t={t}
        title="Layout Saved"
        icon={<CheckCircle2 className="h-5 w-5 text-green-500" />}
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
        icon={<CheckCircle2 className="h-5 w-5 text-green-500" />}
      >
        Dashboard layout has been reset to default.
      </ToastContent>
    ));
  };

  const handleCopyConfig = () => {
    const config = {
      version: DASHBOARD_CONFIG_VERSION,
      widgets: widgets,
    };
    navigator.clipboard.writeText(JSON.stringify(config));
    toast.custom((t) => (
      <ToastContent
        t={t}
        title="Config Copied"
        icon={<CheckCircle2 className="h-5 w-5 text-green-500" />}
      >
        Dashboard configuration copied to clipboard.
      </ToastContent>
    ));
  };

  return (
    <div className="flex flex-col gap-4 p-4 md:p-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Analytics</h2>
          <p className="text-muted-foreground">
            Overview of your link performance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AnalyticsFilters
            domain={domainFilter}
            shortCode={shortCodeFilter || undefined}
            onFilterChange={handleFilterChange}
          />
          <div className="flex items-center gap-1 mr-2">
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
          <Select value={timezone} onValueChange={setTimezone}>
            <SelectTrigger className="w-[180px]">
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
                  "w-[300px] justify-start text-left font-normal",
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
            <PopoverContent className="w-auto p-0" align="end">
              <div className="p-3 border-b space-y-2">
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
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
                    className="flex-1"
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
                    className="flex-1"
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
                    className="flex-1"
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
                numberOfMonths={2}
              />
              <div className="p-3 border-t grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="start-time">Start Time</Label>
                  <Input
                    id="start-time"
                    type="time"
                    value={date?.from ? format(date.from, "HH:mm") : ""}
                    onChange={(e) => handleTimeChange("from", e.target.value)}
                    disabled={!date?.from}
                  />
                </div>
                <div className="grid gap-2">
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
        {mounted && (
          <Responsive
            className="layout"
            layouts={layouts}
            breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
            cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
            rowHeight={60}
            // @ts-expect-error - draggableHandle is missing in types but supported
            draggableHandle=".chart-drag-handle"
            draggableCancel=".cancel-drag"
            width={width}
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onLayoutChange={handleLayoutChange as any}
            onBreakpointChange={handleBreakpointChange}
          >
            {widgets.map((widget) => (
              <div key={widget.id}>
                <ChartWidget
                  config={widget}
                  filters={filters}
                  dateRange={date}
                  timezone={timezone}
                />
              </div>
            ))}
          </Responsive>
        )}
      </div>
    </div>
  );
}
