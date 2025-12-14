import { ModeToggle } from "@/components/mode-toggle";
import { LoginForm } from "../components/login-form";

export default function LoginRoute() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10 relative bg-background">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </div>
  );
}
