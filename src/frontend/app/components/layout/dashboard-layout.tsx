import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Header } from "./header";
import { getToken } from "@/core/auth/token";
import { Navigate, Outlet, useMatch } from "react-router-dom";
import { useEffect } from "react";

export default function DashboardLayout() {
  const dashboard = useMatch("/dashboard/:page");
  useEffect(() => {
    const session = getToken();
    function checkSession() {
      if (getToken() !== session) window.location.reload();
    }
    window.addEventListener("storage", checkSession);
    return () => window.removeEventListener("storage", checkSession);
  }, []);
  if (useMatch("/")) return <Outlet />;
  if (dashboard && !getToken()) {
    const view = dashboard.params.page;
    return <Navigate replace to={`/login?view=${view}`} />;
  }
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <Header showSignIn={dashboard?.params.page?.toLowerCase() !== "home"} />
        <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
