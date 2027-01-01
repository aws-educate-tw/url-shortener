import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Header } from "./header";
import { getToken } from "@/core/auth/token";
import { Button } from "@/components/ui/button";
import { Link, Outlet, useMatch } from "react-router-dom";

export default function DashboardLayout() {
  const dashboard = useMatch("/dashboard/:page");
  if (useMatch("/")) return <Outlet />;
  const needsSignIn = dashboard && !getToken();
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <Header showSignIn={!needsSignIn} />
        <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
          {needsSignIn ? (
            <div className="flex flex-col items-start gap-4 pt-4 md:p-8">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {dashboard.params.page === "analytics"
                    ? "Analytics"
                    : "Links"}
                </h2>
                <p className="text-muted-foreground">
                  Sign in to view your dashboard.
                </p>
              </div>
              <Button asChild className="h-11 md:h-10">
                <Link to="/login">Sign in</Link>
              </Button>
            </div>
          ) : (
            <Outlet />
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
