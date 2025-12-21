import { DashboardWidget } from "../config/dashboard";
import { ScalarWidget } from "./scalar-widget";
import { TimeseriesWidget } from "./timeseries-widget";
import { TableWidget } from "./table-widget";
import { PieWidget } from "./pie-widget";

// Mock API Responses (Aligned with src/url_service/API_SPEC.md)

const mockTimeseriesResponse = {
  data: [
    { timestamp: "2025-01-01T00:00:00Z", clicks: 120 },
    { timestamp: "2025-01-02T00:00:00Z", clicks: 150 },
    { timestamp: "2025-01-03T00:00:00Z", clicks: 180 },
    { timestamp: "2025-01-04T00:00:00Z", clicks: 200 },
    { timestamp: "2025-01-05T00:00:00Z", clicks: 160 },
    { timestamp: "2025-01-06T00:00:00Z", clicks: 220 },
    { timestamp: "2025-01-07T00:00:00Z", clicks: 250 },
  ],
  meta: {
    metrics: ["clicks"],
  },
};

const mockTableResponse = {
  data: [
    {
      short_code: "abc1234",
      long_url: "https://example.com/very/long/url/path",
      clicks: 1250,
    },
    {
      short_code: "xyz5678",
      long_url: "https://google.com",
      clicks: 980,
    },
    {
      short_code: "foo999",
      long_url: "https://github.com",
      clicks: 850,
    },
    {
      short_code: "bar888",
      long_url: "https://stackoverflow.com",
      clicks: 620,
    },
    {
      short_code: "baz777",
      long_url: "https://aws.amazon.com",
      clicks: 450,
    },
  ],
  meta: {
    dimensions: ["short_code", "long_url"],
    metrics: ["clicks"],
  },
};

const mockPieResponse = {
  data: [
    { device: "Desktop", clicks: 800 },
    { device: "Mobile", clicks: 400 },
    { device: "Tablet", clicks: 50 },
  ],
  meta: {
    dimensions: ["device"],
    metrics: ["clicks"],
  },
};

const mockScalarResponses: Record<
  string,
  {
    data: { metric: string; value: number | string }[];
    meta: { metrics: string[] };
  }
> = {
  "total-clicks": {
    data: [{ metric: "clicks", value: 12345 }],
    meta: { metrics: ["clicks"] },
  },
  "active-links": {
    data: [{ metric: "active_links", value: 345 }],
    meta: { metrics: ["active_links"] },
  },
  "avg-ctr": {
    data: [{ metric: "avg_ctr", value: 4.5 }], // In API this might be a number, frontend formats it
    meta: { metrics: ["avg_ctr"] },
  },
  "top-referrer": {
    data: [{ metric: "top_referrer", value: "Google" }],
    meta: { metrics: ["top_referrer"] },
  },
};

interface ChartWidgetProps {
  config: DashboardWidget;
  filters?: Record<string, string>; // Global filters (e.g., short_code)
  className?: string;
}

export function ChartWidget({ config, filters, className }: ChartWidgetProps) {
  // TODO: Replace with real API call using config.query
  // const query = {
  //   ...config.query,
  //   filters: { ...config.query.filters, ...filters },
  // };
  // const { data, isLoading } = useAnalyticsQuery(query);

  // For Mock Data, we just log the filters to show we received them
  if (filters && Object.keys(filters).length > 0) {
    console.log(`[ChartWidget:${config.id}] Applied Global Filters:`, filters);
  }

  if (config.type === "SCALAR") {
    // Simulate API Response
    const response = mockScalarResponses[config.id] || {
      data: [{ metric: "unknown", value: 0 }],
      meta: { metrics: ["unknown"] },
    };

    const rawValue = response.data[0].value;
    let formattedValue = String(rawValue);
    let subtext = "";

    // Frontend formatting logic (would usually be based on metric type metadata)
    if (config.id === "total-clicks") {
      formattedValue = Number(rawValue).toLocaleString();
      subtext = "+20.1% from last month";
    } else if (config.id === "active-links") {
      subtext = "+15 new links this week";
    } else if (config.id === "avg-ctr") {
      formattedValue = `${rawValue}%`;
      subtext = "+0.2% from last month";
    } else if (config.id === "top-referrer") {
      subtext = "45% of total traffic";
    }

    return (
      <ScalarWidget
        title={config.title}
        value={formattedValue}
        subtext={subtext}
        className={className}
      />
    );
  }

  if (config.type === "TIMESERIES") {
    // Transform API Response for Recharts
    // API returns { timestamp: ISOString, [metric]: number }
    // Recharts needs { date: string, value: number } (or we configure it to read specific keys)

    const metricKey = config.query.metric; // e.g., "clicks"
    const transformedData = mockTimeseriesResponse.data.map((item) => ({
      date: item.timestamp.split("T")[0], // Simple date formatting
      value: item[metricKey as keyof typeof item] as number,
    }));

    return (
      <TimeseriesWidget
        title={config.title}
        description="Showing total clicks for the selected period."
        data={transformedData}
        metricLabel={config.query.metric}
        color="hsl(var(--chart-1))"
        className={className}
      />
    );
  }

  if (config.type === "TABLE") {
    // Table widget can usually consume the API response data directly
    // providing the column keys match.

    return (
      <TableWidget
        title={config.title}
        description="Most clicked links in the selected period."
        data={mockTableResponse.data}
        columns={[
          {
            key: "short_code",
            label: "Short Code",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            render: (value: any, row: any) => (
              <div className="flex flex-col">
                <span>{value}</span>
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
        ]}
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

    const transformedData = mockPieResponse.data.map((item) => ({
      name: item[dimensionKey as keyof typeof item] as string,
      value: item[metricKey as keyof typeof item] as number,
    }));

    return (
      <PieWidget
        title={config.title}
        description="Distribution by device type."
        data={transformedData}
        className={className}
      />
    );
  }

  return <div>Unknown widget type: {config.type}</div>;
}
