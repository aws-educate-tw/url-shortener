import { isAxiosError } from "axios";
import { Link, Navigate, Outlet, useMatch } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { getToken, loginPath } from "@/core/auth/token";
import { Button } from "@/components/ui/button";
import { signOut, useAccount } from "../api/auth";

export function Session() {
  const profile = useAccount();
  const logout = useMutation({ mutationFn: signOut, retry: false, networkMode: "always" });
  const dashboard = useMatch("/dashboard/:page");
  const login = useMatch("/login");
  const home = useMatch("/");

  if (!getToken()) return dashboard ? <Navigate replace to={loginPath()} /> : <Outlet />;
  if (!dashboard && !login && !home) return <Outlet />;
  if (profile.isError) {
    const denied = isAxiosError(profile.error) && profile.error.response?.status === 403;
    return (
      <main className="grid min-h-svh place-content-center gap-4 px-4 text-center">
        <h1 role="alert" className="text-2xl font-bold tracking-tight">
          {denied ? "Access denied." : "Could not verify your account."}
        </h1>
        {!denied && <Button className="h-11" disabled={profile.isFetching} onClick={() => profile.refetch()}>Try again</Button>}
        <Button variant="outline" className="h-11" disabled={logout.isPending} onClick={() => logout.mutate()}>Use another account</Button>
        {logout.isError && <p role="alert">Could not sign out. Try again.</p>}
        <Button asChild variant="link" className="h-11"><Link to="/campaigns">Try Campaigns</Link></Button>
      </main>
    );
  }
  if (!profile.data) return <main role="status" className="grid min-h-svh place-items-center text-muted-foreground">Verifying your account…</main>;
  if (login || home) return <Navigate to="/dashboard/links" replace />;
  return <Outlet />;
}
