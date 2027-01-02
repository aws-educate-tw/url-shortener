import { LogOut } from "lucide-react";
import { ModeToggle } from "@/components/mode-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Link, useNavigate } from "react-router-dom";
import { getToken, removeToken } from "@/core/auth/token";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { accountQuery } from "@/features/auth/api/auth";

export function Header({ showSignIn }: { showSignIn: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signedIn = Boolean(getToken());

  const account = useQuery({ ...accountQuery, enabled: signedIn });
  const user = signedIn && account.isSuccess ? account.data : undefined;

  const handleSignOut = () => {
    removeToken();
    queryClient.clear();
    navigate("/login", { replace: true });
  };

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b px-2 md:px-4">
      <SidebarTrigger className="h-11 w-11 md:hidden" />
      <div className="ml-auto flex items-center gap-2 md:gap-4">
        <ModeToggle />
        {!signedIn && showSignIn && (
          <Button asChild variant="outline" size="sm" className="h-11 md:h-9">
            <Link to="/login">Sign in</Link>
          </Button>
        )}
        {signedIn && account.isError && (showSignIn || account.isRefetchError) && (
          <Button variant="outline" size="sm" className="h-11 md:h-9" onClick={handleSignOut}>
            <LogOut /> Sign out
          </Button>
        )}
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11 rounded-full"
                aria-label="Account menu"
              >
                <Avatar>
                  <AvatarFallback>
                    {user.username.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">
                    {user.username}
                  </p>
                  <p className="text-xs leading-none text-muted-foreground">
                    {user.email}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut}>
                <LogOut className="mr-2 h-4 w-4" />
                <span>Sign out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
