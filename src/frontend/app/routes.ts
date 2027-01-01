import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  layout("components/layout/dashboard-layout.tsx", [
    index("features/home/routes/home.tsx"),
    route("dashboard/home", "features/home/routes/overview.tsx"),
    route("dashboard/links", "features/links/routes/links.tsx"),
    route("dashboard/analytics", "features/analytics/routes/analytics.tsx"),
    route("campaigns/index.html?", "features/campaigns/routes/campaigns.tsx"),
  ]),
  route("login", "features/auth/routes/login.tsx"),
] satisfies RouteConfig;
