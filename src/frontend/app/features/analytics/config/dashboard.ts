export interface DashboardWidget {
  id: string;
  title: string;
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
  };
  visualization?: {
    chartType?: "line" | "area" | "bar" | "pie";
    color?: string;
  };
}

export const DASHBOARD_CONFIG_VERSION = 4;

export const defaultDashboard: DashboardWidget[] = [
  {
    id: "total-clicks",
    title: "Total Clicks",
    type: "SCALAR",
    query: { metric: "clicks" },
    layout: { x: 0, y: 0, w: 3, h: 2 },
  },
  {
    id: "active-links",
    title: "Active Links",
    type: "SCALAR",
    query: { metric: "active_links" },
    layout: { x: 3, y: 0, w: 3, h: 2 },
  },
  {
    id: "avg-ctr",
    title: "Avg. CTR",
    type: "SCALAR",
    query: { metric: "ctr" },
    layout: { x: 6, y: 0, w: 3, h: 2 },
  },
  {
    id: "top-referrer",
    title: "Top Referrer",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["referrer"] },
    layout: { x: 9, y: 0, w: 3, h: 2 },
  },
  {
    id: "clicks-chart",
    title: "Clicks Over Time",
    type: "TIMESERIES",
    query: { metric: "clicks" },
    layout: { x: 0, y: 2, w: 8, h: 4 },
    visualization: { chartType: "area" },
  },
  {
    id: "top-links",
    title: "Top Links",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["short_code"] },
    layout: { x: 8, y: 2, w: 4, h: 4 },
  },
  {
    id: "device-breakdown",
    title: "Device Breakdown",
    type: "PIE",
    query: { metric: "clicks", group_by: ["device"] },
    layout: { x: 0, y: 6, w: 4, h: 4 },
  },
  {
    id: "top-countries",
    title: "Top Countries",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["country"] },
    layout: { x: 4, y: 6, w: 4, h: 4 },
    visualization: { chartType: "bar" },
  },
  {
    id: "top-cities",
    title: "Top Cities",
    type: "TABLE",
    query: { metric: "clicks", group_by: ["city"] },
    layout: { x: 8, y: 6, w: 4, h: 4 },
    visualization: { chartType: "bar" },
  },
];
