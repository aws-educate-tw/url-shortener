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
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { signOut, useAccount } from "@/features/auth/api/auth";

export function Header({ showSignIn }: { showSignIn: boolean }) {
  const { data: user, isLoading, isError } = useAccount();
  const logout = useMutation({
    mutationFn: signOut,
    networkMode: "always",
    retry: false,
    onError: () => toast.error("Could not sign out. Try again."),
  });

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b px-2 md:px-4">
      <SidebarTrigger className="h-11 w-11 md:hidden" />
      <div className="ml-auto flex items-center gap-2 md:gap-4">
        <ModeToggle />
        {(!user || isError) && !isLoading && showSignIn && (
          <Button asChild variant="outline" size="sm" className="h-11 md:h-9">
            <Link to="/login">Sign in</Link>
          </Button>
        )}
        {user && !isError && (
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
              <DropdownMenuItem disabled={logout.isPending} onClick={() => logout.mutate()}>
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
