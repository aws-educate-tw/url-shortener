import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { ToastContent } from "@/components/common/toast-content";
import { Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function HomeRoute() {
  const [isLoading, setIsLoading] = useState(false);
  const [isPageLoading, setIsPageLoading] = useState(true);

  // Simulate initial page loading
  useEffect(() => {
    const timer = setTimeout(() => setIsPageLoading(false), 2000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid auto-rows-min gap-4 md:grid-cols-3">
        {isPageLoading ? (
          <>
            <Skeleton className="aspect-video rounded-xl" />
            <Skeleton className="aspect-video rounded-xl" />
            <Skeleton className="aspect-video rounded-xl" />
          </>
        ) : (
          <>
            <div className="aspect-video rounded-xl bg-muted/50 flex items-center justify-center text-muted-foreground">
              Content 1
            </div>
            <div className="aspect-video rounded-xl bg-muted/50 flex items-center justify-center text-muted-foreground">
              Content 2
            </div>
            <div className="aspect-video rounded-xl bg-muted/50 flex items-center justify-center text-muted-foreground">
              Content 3
            </div>
          </>
        )}
      </div>
      <div className="flex gap-4 flex-wrap">
        <Button
          onClick={() =>
            toast.custom(
              (t) => (
                <ToastContent
                  t={t}
                  title="Short URL Created"
                  icon={<CheckCircle2 className="h-5 w-5 text-green-500" />}
                  duration={5000}
                >
                  <div className="flex flex-col gap-2">
                    <p>Your short URL has been successfully created.</p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            "https://short.url/xyz"
                          );
                          toast.info("Copied to clipboard");
                        }}
                      >
                        <Copy className="mr-1 h-3 w-3" />
                        Copy Link
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => alert("View Details clicked")}
                      >
                        <ExternalLink className="mr-1 h-3 w-3" />
                        View Details
                      </Button>
                    </div>
                  </div>
                </ToastContent>
              ),
              { duration: 5000 }
            )
          }
        >
          Test Success Toast
        </Button>
        <Button
          variant="destructive"
          onClick={() =>
            toast.custom(
              (t) => (
                <ToastContent
                  t={t}
                  title="Creation Failed"
                  icon={<AlertCircle className="h-5 w-5 text-destructive" />}
                  duration={5000}
                >
                  <div className="flex flex-col gap-2">
                    <p>Failed to create short URL. Please try again.</p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => toast.info("Retrying...")}
                      >
                        <RefreshCw className="mr-1 h-3 w-3" />
                        Retry
                      </Button>
                    </div>
                  </div>
                </ToastContent>
              ),
              { duration: 5000 }
            )
          }
        >
          Test Error Toast
        </Button>
        <Button variant="outline" asChild>
          <Link to="/test-loading">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Test Loading Page (2s)
          </Link>
        </Button>
        <Button
          loading={isLoading}
          onClick={() => {
            setIsLoading(true);
            setTimeout(() => setIsLoading(false), 2000);
          }}
        >
          Test Button Loading (2s)
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setIsPageLoading(true);
            setTimeout(() => setIsPageLoading(false), 2000);
          }}
        >
          Test Skeleton (2s)
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Test Alert Dialog</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete your
                account and remove your data from our servers.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction>Continue</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
