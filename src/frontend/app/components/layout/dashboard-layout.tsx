import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Header } from "./header";
import { getToken } from "@/core/auth/token";
import { Navigate, Outlet, useMatch } from "react-router-dom";

export default function DashboardLayout() {
  const dashboard = useMatch("/dashboard/:page");
  if (useMatch("/")) return <Outlet />;
  if (dashboard && !getToken()) {
    const view = dashboard.params.page === "analytics" ? "analytics" : "links";
    return <Navigate replace to={`/login?view=${view}`} />;
  }
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <Header showSignIn />
        <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
