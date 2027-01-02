import { env } from "@/core/config/env";
import { isAxiosError } from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  MoreHorizontal,
  Copy,
  ExternalLink,
  Trash2,
  Pencil,
  CheckCircle,
  AlertCircle,
  BarChart2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastContent } from "@/components/common/toast-content";
import { CopyButton } from "@/components/common/copy-button";
import { LinkQr } from "../link-qr";

import {
  listShortUrls,
  createShortUrl,
  deleteShortUrl,
  updateShortUrl,
  ShortUrl,
} from "../api/links";

const destinationUrl = z
  .string()
  .trim()
  .refine((value) => {
    if (!/^https?:\/\//i.test(value) || !URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password;
  }, "Enter an HTTP or HTTPS URL without credentials.");

function linkStatus(link: ShortUrl) {
  if (link.is_active === false) return "Inactive";
  if (link.expire_at) {
    const expiry = Date.parse(link.expire_at);
    if (!Number.isFinite(expiry)) return "Unavailable";
    if (expiry <= Date.now()) return "Expired";
  }
  return "Active";
}

const createLinkSchema = z.object({
  long_url: destinationUrl,
  domain_name: z.string().min(1, "Domain is required"),
  short_code: z.string().optional(),
  note: z.string().optional(),
});

const editLinkSchema = z.object({
  long_url: destinationUrl,
  note: z.string().optional(),
});

type CreateLinkFormValues = z.infer<typeof createLinkSchema>;
type EditLinkFormValues = z.infer<typeof editLinkSchema>;

const DOMAINS = [
  { value: env.VITE_SHORT_DOMAIN, label: env.VITE_SHORT_DOMAIN },
];

export default function LinksRoute() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ShortUrl | null>(null);
  const [deletingLink, setDeletingLink] = useState<ShortUrl | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string>(
    env.VITE_SHORT_DOMAIN
  );
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const {
    data, isLoading, isError, error, refetch, fetchNextPage,
    hasNextPage, isFetching, isFetchNextPageError,
  } = useInfiniteQuery({
    queryKey: ["links", selectedDomain],
    refetchOnWindowFocus: false,
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      listShortUrls(selectedDomain, 20, pageParam, "DESC", signal),
    getNextPageParam: (page, _pages, _cursor, cursors) => {
      const next = page.next_last_evaluated_key;
      return next && !cursors.includes(next) ? next : undefined;
    },
    retry: false,
  });

  // Only an explicit search requests pages beyond the visible list.
  useEffect(() => {
    if (search && hasNextPage && !isFetching && !isError) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [search, hasNextPage, isFetching, isError, fetchNextPage]);

  const repeated = !hasNextPage && !!data?.pages.at(-1)?.next_last_evaluated_key;
  const unique = new Map<string, ShortUrl>();
  for (const page of data?.pages ?? []) {
    for (const link of page.data) {
      if (!unique.has(link.short_code)) unique.set(link.short_code, link);
    }
  }
  const links = [...unique.values()].filter((link) =>
    !search || [`https://${link.domain}/${link.short_code}`, link.long_url, link.note]
      .some((value) => value?.toLowerCase().includes(search))
  );

  // Keep the status badges in sync with expiring actions without fetching the list again.
  const [now, setNow] = useState(Date.now);
  let nextExpiry = Infinity;
  for (const link of links) {
    if (!link.expire_at || link.is_active === false) continue;
    const expiry = Date.parse(link.expire_at);
    if (expiry > now && expiry < nextExpiry) nextExpiry = expiry;
  }
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const delay = Math.min(nextExpiry - Date.now(), 2_147_483_647);
    const timer = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [nextExpiry, now]);

  const refreshLinks = () => {
    queryClient.invalidateQueries({ queryKey: ["links"] });
    queryClient.invalidateQueries({ queryKey: ["short-urls"] });
  };

  const createMutation = useMutation({
    mutationFn: createShortUrl,
    onSuccess: (data, variables) => {
      setDraft("");
      setSearch("");
      refreshLinks();
      setIsCreateOpen(false);
      const shortUrl =
        data.short_url ||
        `https://${data.domain || variables.domain_name}/${data.short_code}`;
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Success"
          icon={<CheckCircle className="h-5 w-5 text-success" />}
        >
          <div className="flex flex-col gap-2">
            <p>Link created successfully</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton className="h-11 md:h-7" textToCopy={shortUrl}>
                Copy Link
              </CopyButton>
              <Button
                variant="outline"
                size="sm"
                className="h-11 px-2 text-xs md:h-7"
                onClick={() => window.open(shortUrl, "_blank")}
              >
                <ExternalLink className="mr-1 h-3 w-3" />
                Visit Link
              </Button>
            </div>
          </div>
        </ToastContent>
      ));
    },
    onError: () => {
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Error"
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
        >
          Failed to create link
        </ToastContent>
      ));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      code,
      data,
      domain,
    }: {
      code: string;
      data: EditLinkFormValues;
      domain?: string;
    }) => updateShortUrl(code, data, domain),
    onSuccess: () => {
      refreshLinks();
      setIsEditOpen(false);
      setEditingLink(null);
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Success"
          icon={<CheckCircle className="h-5 w-5 text-success" />}
        >
          Link updated successfully
        </ToastContent>
      ));
    },
    onError: () => {
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Error"
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
        >
          Failed to update link
        </ToastContent>
      ));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ code, domain }: { code: string; domain?: string }) =>
      deleteShortUrl(code, domain),
    onSuccess: () => {
      refreshLinks();
      setIsDeleteOpen(false);
      setDeletingLink(null);
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Success"
          icon={<CheckCircle className="h-5 w-5 text-success" />}
        >
          Link deleted successfully
        </ToastContent>
      ));
    },
    onError: () => {
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Error"
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
        >
          Failed to delete link
        </ToastContent>
      ));
    },
  });

  const form = useForm<CreateLinkFormValues>({
    resolver: zodResolver(createLinkSchema),
    defaultValues: {
      long_url: "",
      domain_name: env.VITE_SHORT_DOMAIN,
      short_code: "",
      note: "",
    },
  });

  const editForm = useForm<EditLinkFormValues>({
    resolver: zodResolver(editLinkSchema),
    defaultValues: {
      long_url: "",
      note: "",
    },
  });

  const onSubmit = (values: CreateLinkFormValues) => {
    createMutation.mutate(values);
  };

  const onEditSubmit = (values: EditLinkFormValues) => {
    if (editingLink) {
      updateMutation.mutate({
        code: editingLink.short_code,
        data: values,
        domain: editingLink.domain,
      });
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error(
        "Could not copy the link. Copy it from the link text instead."
      );
      return;
    }
    toast.custom((t) => (
      <ToastContent
        t={t}
        title="Success"
        icon={<CheckCircle className="h-5 w-5 text-success" />}
      >
        Copied to clipboard
      </ToastContent>
    ));
  };

  if (isAxiosError(error) && error.response?.status === 403) {
    return (
      <div className="flex flex-col gap-4 pt-4 md:p-8">
        <h2 className="text-2xl font-bold tracking-tight">Links</h2>
        <p role="alert" className="text-muted-foreground">
          Access denied. Check your account or ask a maintainer for access to
          links.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pt-4 md:p-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Links</h2>
          <p className="text-muted-foreground">
            Manage your short URLs and view their analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={selectedDomain} onValueChange={setSelectedDomain}>
            <SelectTrigger
              aria-label="Domain"
              className="h-11 min-w-0 flex-1 md:h-10 lg:w-[180px] lg:flex-none"
            >
              <SelectValue placeholder="Select domain" />
            </SelectTrigger>
            <SelectContent>
              {DOMAINS.map((domain) => (
                <SelectItem key={domain.value} value={domain.value}>
                  {domain.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button className="h-11 shrink-0 md:h-10">
                <Plus className="h-4 w-4" />
                Create Link
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-lg p-4 sm:max-w-[425px] sm:p-6">
              <DialogHeader>
                <DialogTitle>Create Link</DialogTitle>
                <DialogDescription>
                  Create a new short URL for your long URL.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="grid gap-4 py-4"
              >
                <div className="grid gap-2">
                  <Label htmlFor="long_url">Destination URL</Label>
                  <Input
                    id="long_url"
                    aria-invalid={Boolean(form.formState.errors.long_url)}
                    aria-describedby={
                      form.formState.errors.long_url
                        ? "long_url-error"
                        : undefined
                    }
                    inputMode="url"
                    autoCapitalize="none"
                    placeholder="https://example.com/long-url"
                    {...form.register("long_url")}
                  />
                  {form.formState.errors.long_url && (
                    <p id="long_url-error" className="text-sm text-destructive">
                      {form.formState.errors.long_url.message}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="domain_name">Domain</Label>
                  <Controller
                    control={form.control}
                    name="domain_name"
                    render={({ field }) => (
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <SelectTrigger id="domain_name">
                          <SelectValue placeholder="Select domain" />
                        </SelectTrigger>
                        <SelectContent>
                          {DOMAINS.map((domain) => (
                            <SelectItem key={domain.value} value={domain.value}>
                              {domain.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.formState.errors.domain_name && (
                    <p className="text-sm text-destructive">
                      {form.formState.errors.domain_name.message}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="short_code">Custom Alias (Optional)</Label>
                  <Input
                    id="short_code"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="my-link"
                    {...form.register("short_code")}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="note">Note (Optional)</Label>
                  <Textarea
                    id="note"
                    placeholder="Marketing campaign 2024"
                    {...form.register("note")}
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="submit"
                    className="h-11 md:h-10"
                    loading={createMutation.isPending}
                  >
                    Create
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-lg p-4 sm:max-w-[425px] sm:p-6">
              <DialogHeader>
                <DialogTitle>Edit Link</DialogTitle>
                <DialogDescription>
                  Update the details of your short URL.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={editForm.handleSubmit(onEditSubmit)}
                className="grid gap-4 py-4"
              >
                <div className="grid gap-2">
                  <Label htmlFor="edit_long_url">Destination URL</Label>
                  <Input
                    id="edit_long_url"
                    aria-invalid={Boolean(editForm.formState.errors.long_url)}
                    aria-describedby={
                      editForm.formState.errors.long_url
                        ? "edit_long_url-error"
                        : undefined
                    }
                    inputMode="url"
                    autoCapitalize="none"
                    placeholder="https://example.com/long-url"
                    {...editForm.register("long_url")}
                  />
                  {editForm.formState.errors.long_url && (
                    <p
                      id="edit_long_url-error"
                      className="text-sm text-destructive"
                    >
                      {editForm.formState.errors.long_url.message}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit_note">Note (Optional)</Label>
                  <Textarea
                    id="edit_note"
                    placeholder="Marketing campaign 2024"
                    {...editForm.register("note")}
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="submit"
                    className="h-11 md:h-10"
                    loading={updateMutation.isPending}
                  >
                    Update
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
            <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-lg">
              <AlertDialogHeader>
                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. This will permanently delete the
                  short URL{" "}
                  <span className="font-medium text-foreground [overflow-wrap:anywhere]">
                    {deletingLink?.short_code}
                  </span>{" "}
                  and remove it from our servers.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => {
                    if (deletingLink) {
                      deleteMutation.mutate({
                        code: deletingLink.short_code,
                        domain: deletingLink.domain,
                      });
                    }
                  }}
                >
                  {deleteMutation.isPending ? "Deleting..." : "Delete"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <form
        role="search"
        className="flex gap-2 sm:max-w-lg"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim().toLowerCase());
        }}
      >
        <Input
          type="search"
          aria-label="Search links, destinations and notes"
          placeholder="Find links or notes"
          className="h-11 min-w-0 md:h-10"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setSearch("");
          }}
        />
        {search ? (
          <Button type="button" variant="outline" className="h-11 md:h-10"
            aria-label="Clear search" onClick={() => { setDraft(""); setSearch(""); }}>
            Clear
          </Button>
        ) : (
          <Button type="submit" variant="outline" className="h-11 md:h-10">
            Search
          </Button>
        )}
      </form>

      <div className="rounded-md border">
        <Table className="table-fixed">
          <TableHeader className="hidden xl:table-header-group">
            <TableRow>
              <TableHead>Short Link</TableHead>
              <TableHead>Destination</TableHead>
              <TableHead>Note</TableHead>
              <TableHead className="w-24">Clicks</TableHead>
              <TableHead className="w-28">Status</TableHead>
              <TableHead className="w-32">Created</TableHead>
              <TableHead className="w-24">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isError && !data ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center">
                  <p role="alert" className="mb-2 text-muted-foreground">
                    Could not load links.
                  </p>
                  <Button
                    variant="outline"
                    className="h-11 md:h-10"
                    onClick={() => refetch()}
                  >
                    Try again
                  </Button>
                </TableCell>
              </TableRow>
            ) : isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-10 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : !links.length && !isFetching && !isError && !hasNextPage && !repeated ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center">
                  {search ? "No links match your search." : "No links found. Create one to get started."}
                </TableCell>
              </TableRow>
            ) : (
              links.map((link) => {
                const status = linkStatus(link);
                const shortUrl = `https://${link.domain}/${link.short_code}`;
                return (
                  <TableRow
                    key={link.short_code}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 p-3 xl:table-row xl:p-0"
                  >
                    <TableCell className="col-span-2 min-w-0 p-0 font-medium xl:p-4">
                      <div className="flex items-center gap-2">
                        <a
                          href={shortUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="min-w-0 flex-1 hover:underline [overflow-wrap:anywhere] xl:truncate"
                          title={link.short_code}
                        >
                          {link.short_code}
                        </a>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Copy short link"
                          className="h-11 w-11 shrink-0 xl:h-8 xl:w-8"
                          onClick={() => copyToClipboard(shortUrl)}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        <span className="xl:hidden">{link.domain}</span>
                        <span className="hidden xl:inline">{shortUrl}</span>
                      </div>
                    </TableCell>
                    <TableCell className="col-span-3 min-w-0 p-0 xl:p-4">
                      <div
                        className="line-clamp-2 [overflow-wrap:anywhere] xl:block xl:truncate"
                        title={link.long_url}
                      >
                        {link.long_url}
                      </div>
                    </TableCell>
                    <TableCell className="col-span-3 min-w-0 p-0 xl:p-4">
                      {link.note ? (
                        <div
                          className="truncate text-muted-foreground"
                          title={link.note}
                        >
                          {link.note}
                        </div>
                      ) : (
                        <span className="hidden xl:inline">-</span>
                      )}
                    </TableCell>
                    <TableCell className="p-0 xl:p-4">
                      {link.click_count ?? (
                        <span aria-label="Click count unavailable">—</span>
                      )}
                      <span className="xl:hidden"> clicks</span>
                    </TableCell>
                    <TableCell className="p-0 xl:p-4">
                      <Badge
                        variant={status === "Active" ? "default" : "secondary"}
                      >
                        {status}
                      </Badge>
                    </TableCell>
                    <TableCell className="p-0 text-xs text-muted-foreground xl:p-4 xl:text-sm xl:text-foreground">
                      {new Date(link.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="col-start-3 row-start-1 self-start justify-self-end p-0 xl:p-4">
                      {status === "Active" && link.domain?.toLowerCase() === selectedDomain.toLowerCase() && (
                        <LinkQr domain={link.domain} code={link.short_code} compact expires={link.expire_at} />
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            className="h-11 w-11 p-0 xl:h-8 xl:w-8"
                          >
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="[&_[role=menuitem]]:min-h-11 md:[&_[role=menuitem]]:min-h-0"
                        >
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem
                            onClick={() => copyToClipboard(shortUrl)}
                          >
                            <Copy className="mr-2 h-4 w-4" />
                            Copy Short Link
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => window.open(shortUrl, "_blank")}
                          >
                            <ExternalLink className="mr-2 h-4 w-4" />
                            Visit Link
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              navigate(
                                `/dashboard/analytics?short_code=${encodeURIComponent(link.short_code)}`
                              )
                            }
                          >
                            <BarChart2 className="mr-2 h-4 w-4" />
                            View Analytics
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => {
                              setEditingLink(link);
                              editForm.reset({
                                long_url: link.long_url,
                                note: link.note || "",
                              });
                              setIsEditOpen(true);
                            }}
                          >
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => {
                              setDeletingLink(link);
                              setIsDeleteOpen(true);
                            }}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      {data && (
        <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
          {isError || repeated ? (
            <>
              <p role="alert">
                {repeated ? "The service repeated a page. Results may be incomplete."
                  : "Could not load all links. Results may be incomplete."}
              </p>
              <Button variant="outline" className="h-11 md:h-10" disabled={isFetching}
                onClick={() => isFetchNextPageError ? fetchNextPage() : refetch()}>
                Try again
              </Button>
            </>
          ) : search ? (
            <p role="status">{hasNextPage || isFetching ? "Searching all links…" : `Matches: ${links.length}`}</p>
          ) : hasNextPage && (
            <Button variant="outline" className="h-11 md:h-10" disabled={isFetching}
              onClick={() => fetchNextPage()}>
              {isFetching ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
