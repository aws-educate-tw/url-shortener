import { X } from "lucide-react";
import { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface ToastContentProps {
  t: string | number;
  title: string;
  children: ReactNode;
  icon?: ReactNode;
  duration?: number;
}

export function ToastContent({
  t,
  title,
  children,
  icon,
  duration = 4000,
}: ToastContentProps) {
  return (
    <div className="group relative w-full overflow-hidden rounded-lg border bg-background shadow-lg">
      <div className="flex items-start gap-4 p-4">
        {icon && <div className="mt-0.5">{icon}</div>}
        <div className="flex-1">
          <h3 className="font-medium">{title}</h3>
          <div className="mt-2 text-sm text-muted-foreground">{children}</div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Dismiss notification"
          onClick={() => toast.dismiss(t)}
          className="absolute right-2 top-2 h-6 w-6 text-foreground/50 hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      {/* Progress Bar */}
      <div className="absolute bottom-0 left-0 h-1 w-full bg-muted">
        <div
          className="h-full w-full bg-primary animate-toast-progress group-hover:[animation-play-state:paused]"
          style={{ animationDuration: `${duration}ms` }}
        />
      </div>
    </div>
  );
}
