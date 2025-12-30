export interface DashboardWidget {
  id: string;
  title: string;
  description?: string;
  type: "SCALAR" | "TIMESERIES" | "TABLE" | "PIE";
  query: {
    metric: string;
    group_by?: string[];
    filters?: Record<string, string>;
  };
  layout: {
    w: number;
    h: number;
    x: number;
    y: number;
    minW?: number;
    minH?: number;
  };
  visualization?: {
    chartType?: "line" | "area" | "bar" | "pie";
    color?: string;
  };
}

export const DASHBOARD_CONFIG_VERSION = 10;

export const defaultDashboard: DashboardWidget[] = [
  {
    id: "total-clicks",
    title: "Total Clicks",
    description: "Total number of clicks",
    type: "SCALAR",
    query: { metric: "clicks" },
    layout: { x: 0, y: 0, w: 4, h: 2, minW: 2, minH: 2 },
  },
  {
    id: "avg-ctr",
    title: "Avg. CTR",
    description: "Average Click-Through Rate",
    type: "SCALAR",
    query: { metric: "ctr" },
    layout: { x: 4, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  },
  {
    id: "top-referrer",
    title: "Top Referrer",
    description: "Top traffic sources",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["referrer"] },
    layout: { x: 7, y: 0, w: 3, h: 6, minW: 2, minH: 2 },
  },
  {
    id: "clicks-chart",
    title: "Clicks Over Time",
    type: "TIMESERIES",
    query: { metric: "clicks" },
    layout: { x: 0, y: 2, w: 7, h: 4, minW: 4, minH: 3 },
    visualization: { chartType: "area" },
  },
  {
    id: "top-links",
    title: "Top Links",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["short_code"] },
    layout: { x: 7, y: 6, w: 3, h: 4, minW: 3, minH: 3 },
  },
  {
    id: "device-breakdown",
    title: "Device Breakdown",
    type: "PIE",
    query: { metric: "clicks", group_by: ["device"] },
    layout: { x: 0, y: 6, w: 3, h: 5, minW: 3, minH: 3 },
  },
  {
    id: "top-countries",
    title: "Top Countries",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["country"] },
    layout: { x: 3, y: 6, w: 4, h: 4, minW: 3, minH: 3 },
    visualization: { chartType: "bar" },
  },
  {
    id: "top-cities",
    title: "Top Cities",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["city"] },
    layout: { x: 3, y: 10, w: 4, h: 4, minW: 3, minH: 3 },
    visualization: { chartType: "bar" },
  },
];
