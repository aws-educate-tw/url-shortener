import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import { login, loginSchema, type LoginCredentials } from "../api/auth";
import { setRevision } from "@/core/auth/token";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useState } from "react";

export function LoginForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [error, setError] = useState<string | null>(
    params.get("expired") === "1"
      ? "Your session has expired. Sign in again."
      : null
  );

  const form = useForm<LoginCredentials>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      account: "",
      password: "",
    },
  });

  const mutation = useMutation({
    mutationFn: login,
    retry: false,
    networkMode: "always",
    gcTime: 0,
    onSuccess: (revision) => {
      queryClient.clear();
      setRevision(revision);
      const view = params.get("view");
      const target = view === "campaigns" ? "/dashboard/analytics?view=campaigns"
        : view === "analytics" ? "/dashboard/analytics" : "/dashboard/links";
      navigate(target, { replace: true });
    },
    onError: (error) => {
      const status = isAxiosError(error) && error.response?.status;
      setError(status === 400 || status === 401 || status === 403
        ? "Login failed. Check your credentials and try again."
        : "Sign-in is temporarily unavailable. Try again.");
    },
  });

  const onSubmit = (data: LoginCredentials) => {
    setError(null);
    mutation.mutate(data);
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader>
        <CardTitle className="text-2xl text-center">Login</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="account"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Account</FormLabel>
                  <FormControl>
                    <Input autoComplete="username" autoCapitalize="none" className="h-11" placeholder="Enter your account" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      className="h-11"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {error && (
              <div
                role="alert"
                className="text-center text-sm text-destructive"
              >
                {error}
              </div>
            )}
            <Button
              type="submit"
              className="h-11 w-full md:h-10"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? "Logging in..." : "Login"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
