import { ModeToggle } from "@/components/mode-toggle";
import { Link2 } from "lucide-react";
import { Link } from "react-router";
import { LoginForm } from "../components/login-form";

export default function LoginRoute() {
  return (
    <div className="relative flex min-h-svh w-full items-center justify-center bg-background px-5 pb-8 pt-24">
      <Link to="/" className="absolute left-5 top-4 flex h-11 items-center gap-2 font-bold tracking-tight">
        <Link2 className="size-7 -rotate-45 text-chart-2" strokeWidth={3} aria-hidden="true" /> URL Shortener
      </Link>
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </div>
  );
}
