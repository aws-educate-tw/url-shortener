import { Search, LogOut } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ModeToggle } from "@/components/mode-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { useQuery } from "@tanstack/react-query";
import { getUserMe } from "@/features/auth/api/auth";

export function Header() {
  const navigate = useNavigate();
  const signedIn = Boolean(getToken());

  const { data: user } = useQuery({
    queryKey: ["user", "me"],
    queryFn: getUserMe,
    enabled: signedIn,
    retry: false,
  });

  const handleSignOut = () => {
    removeToken();
    navigate("/login");
  };

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b px-2 md:px-4">
      <SidebarTrigger className="h-11 w-11 md:hidden" />
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search..."
            className="w-full bg-background pl-8 md:w-[300px] lg:w-[300px]"
          />
        </div>
      </div>
      <div className="flex items-center gap-2 md:gap-4">
        <ModeToggle />
        {!signedIn || !user ? (
          <Button asChild variant="outline" size="sm">
            <Link to="/login">Sign in</Link>
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Avatar className="cursor-pointer">
                <AvatarImage
                  src={`https://ui-avatars.com/api/?name=${
                    user.username
                  }&background=random`}
                  alt={user.username}
                />
                <AvatarFallback>
                  {user.username.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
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
