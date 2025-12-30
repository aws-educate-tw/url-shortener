import { useState } from "react";
import { useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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

import {
  listShortUrls,
  createShortUrl,
  deleteShortUrl,
  updateShortUrl,
  ShortUrl,
} from "../api/links";

const createLinkSchema = z.object({
  long_url: z.string().url("Invalid URL"),
  domain_name: z.string().min(1, "Domain is required"),
  short_code: z.string().optional(),
  note: z.string().optional(),
});

const editLinkSchema = z.object({
  long_url: z.string().url("Invalid URL"),
  note: z.string().optional(),
  is_active: z.boolean().optional(),
});

type CreateLinkFormValues = z.infer<typeof createLinkSchema>;
type EditLinkFormValues = z.infer<typeof editLinkSchema>;

const DOMAINS = [
  { value: "awsedu.tw", label: "awsedu.tw" },
  { value: "local-dev.awsedu.tw", label: "local-dev.awsedu.tw" },
];

export default function LinksRoute() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ShortUrl | null>(null);
  const [deletingLink, setDeletingLink] = useState<ShortUrl | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string>(
    "local-dev.awsedu.tw"
  );
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["links", selectedDomain],
    queryFn: () => listShortUrls(selectedDomain),
  });

  const createMutation = useMutation({
    mutationFn: createShortUrl,
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
      setIsCreateOpen(false);
      const shortUrl =
        data.short_url ||
        `https://${data.domain || variables.domain_name}/${data.short_code}`;
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Success"
          icon={<CheckCircle className="h-5 w-5 text-green-500" />}
        >
          <div className="flex flex-col gap-2">
            <p>Link created successfully</p>
            <div className="flex gap-2">
              <CopyButton textToCopy={shortUrl}>Copy Link</CopyButton>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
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
    onError: (error) => {
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Error"
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
        >
          Failed to create link
        </ToastContent>
      ));
      console.error(error);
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
      queryClient.invalidateQueries({ queryKey: ["links"] });
      setIsEditOpen(false);
      setEditingLink(null);
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Success"
          icon={<CheckCircle className="h-5 w-5 text-green-500" />}
        >
          Link updated successfully
        </ToastContent>
      ));
    },
    onError: (error) => {
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Error"
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
        >
          Failed to update link
        </ToastContent>
      ));
      console.error(error);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ code, domain }: { code: string; domain?: string }) =>
      deleteShortUrl(code, domain),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
      setIsDeleteOpen(false);
      setDeletingLink(null);
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Success"
          icon={<CheckCircle className="h-5 w-5 text-green-500" />}
        >
          Link deleted successfully
        </ToastContent>
      ));
    },
    onError: (error) => {
      toast.custom((t) => (
        <ToastContent
          t={t}
          title="Error"
          icon={<AlertCircle className="h-5 w-5 text-destructive" />}
        >
          Failed to delete link
        </ToastContent>
      ));
      console.error(error);
    },
  });

  const form = useForm<CreateLinkFormValues>({
    resolver: zodResolver(createLinkSchema),
    defaultValues: {
      long_url: "",
      domain_name: "local-dev.awsedu.tw",
      short_code: "",
      note: "",
    },
  });

  const editForm = useForm<EditLinkFormValues>({
    resolver: zodResolver(editLinkSchema),
    defaultValues: {
      long_url: "",
      note: "",
      is_active: true,
    },
  });

  // Reset edit form when editingLink changes
  if (editingLink && !isEditOpen) {
    // This logic is flawed because it will run on every render if editingLink is set but dialog is closed (which shouldn't happen ideally but...)
    // Better to use useEffect or reset in the onClick handler
  }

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

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.custom((t) => (
      <ToastContent
        t={t}
        title="Success"
        icon={<CheckCircle className="h-5 w-5 text-green-500" />}
      >
        Copied to clipboard
      </ToastContent>
    ));
  };

  if (isError) {
    return <div>Error loading links</div>;
  }

  return (
    <div className="flex flex-col gap-4 p-4 md:p-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Links</h2>
          <p className="text-muted-foreground">
            Manage your short URLs and view their analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={selectedDomain} onValueChange={setSelectedDomain}>
            <SelectTrigger className="w-[180px]">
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
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Create Link
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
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
                    placeholder="https://example.com/long-url"
                    {...form.register("long_url")}
                  />
                  {form.formState.errors.long_url && (
                    <p className="text-sm text-destructive">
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
                        <SelectTrigger>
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
                  <Button type="submit" loading={createMutation.isPending}>
                    Create
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
            <DialogContent className="sm:max-w-[425px]">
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
                    placeholder="https://example.com/long-url"
                    {...editForm.register("long_url")}
                  />
                  {editForm.formState.errors.long_url && (
                    <p className="text-sm text-destructive">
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
                  <Button type="submit" loading={updateMutation.isPending}>
                    Update
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. This will permanently delete the
                  short URL{" "}
                  <span className="font-medium text-foreground">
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

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Short Link</TableHead>
              <TableHead>Destination</TableHead>
              <TableHead>Note</TableHead>
              <TableHead>Clicks</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Skeleton className="h-4 w-[150px]" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-[200px]" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-[100px]" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-[50px]" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-[80px]" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-[100px]" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-8 w-8 rounded-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : data?.data?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center">
                  No links found. Create one to get started.
                </TableCell>
              </TableRow>
            ) : (
              data?.data?.map((link) => {
                const shortUrl = `https://${link.domain}/${link.short_code}`;
                return (
                  <TableRow key={link.short_code}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <a
                          href={shortUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                        >
                          {link.short_code}
                        </a>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => copyToClipboard(shortUrl)}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                        {shortUrl}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div
                        className="truncate max-w-[300px]"
                        title={link.long_url}
                      >
                        {link.long_url}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div
                        className="truncate max-w-[200px] text-muted-foreground"
                        title={link.note}
                      >
                        {link.note || "-"}
                      </div>
                    </TableCell>
                    <TableCell>{link.click_count || 0}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          link.is_active !== false ? "default" : "secondary"
                        }
                      >
                        {link.is_active !== false ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {new Date(link.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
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
                                `/dashboard/analytics?short_code=${link.short_code}`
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
                                is_active: link.is_active !== false,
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
    </div>
  );
}
