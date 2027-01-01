import { useQuery } from "@tanstack/react-query";
import { DateRange } from "react-day-picker";
import { GripVertical } from "lucide-react";
import { eachDayOfInterval, format } from "date-fns";
import { toZonedTime, fromZonedTime } from "date-fns-tz";
import { DashboardWidget } from "../config/dashboard";
import { ScalarWidget } from "./scalar-widget";
import { TimeseriesWidget } from "./timeseries-widget";
import { TableWidget } from "./table-widget";
import { PieWidget } from "./pie-widget";
import { BarListWidget } from "./bar-list-widget";
import { apiClient } from "@/core/http/axios";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface ChartWidgetProps {
  config: DashboardWidget;
  filters?: Record<string, string>; // Global filters (e.g., short_code)
  dateRange?: DateRange;
  timezone?: string;
  className?: string;
}

interface AnalyticsResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
  meta: {
    metric: string;
    view: string;
    interval?: string;
    group_by?: string[];
    time_range?: {
      start: string;
      end: string;
    };
  };
}

const fetchAnalytics = async (
  config: DashboardWidget,
  filters?: Record<string, string>,
  dateRange?: DateRange,
  timezone: string = "UTC"
): Promise<AnalyticsResponse> => {
  // Convert local date selection to target timezone UTC start/end
  let start: string | undefined;
  let end: string | undefined;

  if (dateRange?.from) {
    // Treat the selected date as being in the target timezone
    // e.g. Selected "2023-12-01" (Local) -> "2023-12-01 00:00:00" in Target Timezone -> UTC
    const fromStr = format(dateRange.from, "yyyy-MM-dd HH:mm:ss");
    start = fromZonedTime(fromStr, timezone).toISOString();
  }

  if (dateRange?.to) {
    const toStr = format(dateRange.to, "yyyy-MM-dd HH:mm:ss");
    end = fromZonedTime(toStr, timezone).toISOString();
  }

  const activeFilters = { ...config.query.filters, ...filters };
  // Remove group_by fields that are already constrained by filters
  const groupBy = config.query.group_by?.filter(
    (field) => !activeFilters[field]
  );
  const isGroupByEmpty = !groupBy || groupBy.length === 0;

  // If we filtered out all group_by fields (e.g. filtering by short_code on Top Links),
  // we must switch to SCALAR view because TABLE view requires at least 1 dimension.
  const effectiveViewType =
    isGroupByEmpty && (config.type === "TABLE" || config.type === "PIE")
      ? "SCALAR"
      : config.type;

  const query = {
    time_range: {
      start,
      end,
    },
    queries: [
      {
        metric: config.query.metric,
        view: {
          type: effectiveViewType,
          interval: config.type === "TIMESERIES" ? "1d" : undefined,
        },
        filters: activeFilters,
        group_by: isGroupByEmpty ? undefined : groupBy,
      },
    ],
  };

  const response = await apiClient.post<AnalyticsResponse>(
    "/analytics/query",
    query
  );

  // If we switched to SCALAR, we need to inject the filtered values back into the response
  // so that the Table/Pie widgets can render correctly (they expect the dimension keys).
  if (effectiveViewType === "SCALAR" && config.type !== "SCALAR") {
    const enrichedData = (response.data.data || []).map(
      (item: Record<string, any>) => {
        const newItem = { ...item };
        config.query.group_by?.forEach((field) => {
          if (activeFilters[field]) {
            newItem[field] = activeFilters[field];
          }
        });
        return newItem;
      }
    );
    return { ...response.data, data: enrichedData };
  }

  return response.data;
};

export function ChartWidget({
  config,
  filters,
  dateRange,
  timezone = "UTC",
  className,
}: ChartWidgetProps) {
  const {
    data: response,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["analytics", config.id, filters, dateRange, timezone],
    queryFn: () => fetchAnalytics(config, filters, dateRange, timezone),
    enabled: !!dateRange?.from, // Only fetch if date range is selected
  });

  const renderContent = () => {
    if (isLoading) {
      return <Skeleton className="w-full h-full rounded-xl" />;
    }

    if (error) {
      return (
        <div
          className={cn(
            "flex flex-col items-center justify-center w-full h-full text-destructive bg-card rounded-xl border shadow-sm p-6",
            className
          )}
        >
          <span className="text-sm font-medium">{config.title}</span>
          <span className="text-xs mt-2">Error loading data</span>
        </div>
      );
    }

    if (!response) {
      return null;
    }

    const hasData = response.data && response.data.length > 0;

    if (config.type === "SCALAR") {
      const rawValue = (response.data || [])[0]?.value || 0;
      let formattedValue = String(rawValue);
      let subtext = "";

      // Frontend formatting logic (would usually be based on metric type metadata)
      if (config.id === "total-clicks") {
        formattedValue = Number(rawValue).toLocaleString();
        // subtext = "+20.1% from last month"; // TODO: Calculate comparison
      } else if (config.id === "active-links") {
        // subtext = "+15 new links this week";
      } else if (config.id === "avg-ctr") {
        formattedValue = `${rawValue}%`;
        // subtext = "+0.2% from last month";
      } else if (config.id === "top-referrer") {
        // subtext = "45% of total traffic";
      }

      return (
        <ScalarWidget
          title={config.title}
          description={config.description}
          value={formattedValue}
          subtext={subtext}
          className={className}
        />
      );
    }

    if (!hasData) {
      return (
        <div
          className={cn(
            "flex flex-col items-center justify-center w-full h-full text-muted-foreground bg-card rounded-xl border shadow-sm p-6",
            className
          )}
        >
          <span className="text-sm font-medium">{config.title}</span>
          <span className="text-xs mt-2">No data available</span>
        </div>
      );
    }

    if (config.type === "TIMESERIES") {
      // Transform API Response for Recharts
      // API returns { timestamp: ISOString, [metric]: number }
      // Recharts needs { date: string, value: number } (or we configure it to read specific keys)

      const metricKey = config.query.metric; // e.g., "clicks"

      // Fill in missing dates with 0
      let transformedData: { date: string; value: number }[] = [];

      if (dateRange?.from && dateRange?.to) {
        const interval = eachDayOfInterval({
          start: dateRange.from,
          end: dateRange.to,
        });

        // Create a map for quick lookup of existing data
        const dataMap = new Map();
        (response.data || []).forEach((item) => {
          if (item.timestamp) {
            // Convert UTC timestamp to target timezone
            const zonedDate = toZonedTime(item.timestamp, timezone);
            const dateStr = format(zonedDate, "yyyy-MM-dd");
            dataMap.set(dateStr, Number(item[metricKey]));
          }
        });

        transformedData = interval.map((date) => {
          const dateStr = format(date, "yyyy-MM-dd");
          return {
            date: dateStr,
            value: dataMap.get(dateStr) || 0,
          };
        });
      } else {
        // Fallback if no date range (shouldn't happen due to enabled check)
        transformedData = (response.data || []).map((item) => {
          let dateStr = "";
          if (item.timestamp) {
            const zonedDate = toZonedTime(item.timestamp, timezone);
            dateStr = format(zonedDate, "yyyy-MM-dd");
          }
          return {
            date: dateStr,
            value: Number(item[metricKey]),
          };
        });
      }

      return (
        <TimeseriesWidget
          title={config.title}
          description={
            config.description ||
            "Showing total clicks for the selected period."
          }
          data={transformedData}
          metricLabel={config.query.metric}
          color="hsl(var(--chart-1))"
          className={className}
        />
      );
    }

    if (config.type === "TABLE") {
      // Check if we should render as a Bar Chart instead
      if (config.visualization?.chartType === "bar") {
        const dimensionKey = config.query.group_by?.[0] || "unknown";
        const metricKey = config.query.metric;

        const transformedData = (response.data || []).map((item) => ({
          name: String(item[dimensionKey]) || "Unknown",
          value: Number(item[metricKey]),
        }));

        return (
          <BarListWidget
            title={config.title}
            description={
              config.description ||
              (config.id === "top-countries"
                ? "Top countries by clicks."
                : "Top cities by clicks.")
            }
            data={transformedData}
            metricLabel={metricKey}
            className={className}
          />
        );
      }

      // Table widget can usually consume the API response data directly
      // providing the column keys match.

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let columns: any[] = [];

      if (config.id === "top-referrer") {
        columns = [
          {
            key: "referrer",
            label: "Referrer",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            render: (value: any) => {
              const displayValue =
                !value || (typeof value === "string" && value.trim() === "")
                  ? "Direct / None"
                  : value;
              return (
                <span
                  className="truncate max-w-[150px] block"
                  title={displayValue}
                >
                  {displayValue}
                </span>
              );
            },
          },
          {
            key: "clicks",
            label: "Clicks",
            align: "right",
          },
        ];
      } else if (config.id === "top-countries") {
        columns = [
          {
            key: "country",
            label: "Country",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            render: (value: any) => {
              let displayValue = value || "Unknown";
              try {
                displayValue = decodeURIComponent(displayValue);
              } catch (e) {
                // Ignore decoding errors
              }
              return (
                <span
                  className="truncate max-w-[150px] block"
                  title={displayValue}
                >
                  {displayValue}
                </span>
              );
            },
          },
          {
            key: "clicks",
            label: "Clicks",
            align: "right",
          },
        ];
      } else if (config.id === "top-cities") {
        columns = [
          {
            key: "city",
            label: "City",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            render: (value: any) => {
              let displayValue = value || "Unknown";
              try {
                displayValue = decodeURIComponent(displayValue);
              } catch (e) {
                // Ignore decoding errors
              }
              return (
                <span
                  className="truncate max-w-[150px] block"
                  title={displayValue}
                >
                  {displayValue}
                </span>
              );
            },
          },
          {
            key: "clicks",
            label: "Clicks",
            align: "right",
          },
        ];
      } else {
        // Default to Top Links
        columns = [
          {
            key: "short_code",
            label: "Short Code",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            render: (value: any, row: any) => (
              <div className="flex flex-col">
                <span className="truncate" title={value}>{value}</span>
                <span className="text-xs text-muted-foreground truncate max-w-[150px]">
                  {row.long_url}
                </span>
              </div>
            ),
          },
          {
            key: "clicks",
            label: "Clicks",
            align: "right",
          },
        ];
      }

      return (
        <TableWidget
          title={config.title}
          description={
            config.description ||
            (config.id === "top-referrer"
              ? "Top traffic sources."
              : "Most clicked links in the selected period.")
          }
          data={response.data || []}
          columns={columns}
          className={className}
        />
      );
    }

    if (config.type === "PIE") {
      // Transform API Response for Recharts Pie
      // API returns { [dimension]: string, [metric]: number }
      // Recharts needs { name: string, value: number }

      const dimensionKey = config.query.group_by?.[0] || "unknown";
      const metricKey = config.query.metric;

      const transformedData = (response.data || []).map((item) => ({
        name: String(item[dimensionKey]),
        value: Number(item[metricKey]),
      }));

      return (
        <PieWidget
          title={config.title}
          description={config.description || "Distribution by device type."}
          data={transformedData}
          className={className}
        />
      );
    }

    return <div>Unknown widget type: {config.type}</div>;
  };

  return (
    <div className="relative group h-full w-full">
      <div className="absolute top-2 left-2 z-50 cursor-move chart-drag-handle p-1 rounded">
        <GripVertical className="h-4 w-4 text-muted-foreground/50" />
      </div>
      <div
        className="cancel-drag h-full w-full flex flex-col cursor-default select-text"
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        {renderContent()}
      </div>
    </div>
  );
}
