import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, Copy, Link2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { trackingLink, type CampaignTags } from "../links";
import { ChannelLinks } from "../channel-links";

export function meta() {
  return [
    { title: "Campaigns · URL Shortener" },
    { name: "robots", content: "noindex" },
    { name: "referrer", content: "no-referrer" },
  ];
}

const presetsSchema = z.array(
  z.object({ name: z.string().min(1), source: z.string(), medium: z.string() })
);

async function loadPresets() {
  const response = await fetch("/campaigns/presets.json", {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Presets unavailable");
  return presetsSchema.parse(await response.json());
}

export default function CampaignsRoute() {
  const navigate = useNavigate();
  const [mode, setMode] = useState("Single channel");
  const multiple = mode === "Multiple channels";
  const [locked, setLocked] = useState(false);
  const {
    data: presets,
    isPending,
    isError,
  } = useQuery({
    queryKey: ["campaign-presets"],
    queryFn: loadPresets,
    retry: false,
    staleTime: 0,
  });
  const { register, watch, setValue, handleSubmit } = useForm<
    CampaignTags & { destination: string }
  >({
    defaultValues: {
      destination: "",
      source: "",
      medium: "",
      campaign: "",
      term: "",
      content: "",
    },
  });
  const { destination, ...tags } = watch();
  const preset = presets?.find(
    ({ source, medium }) => source === tags.source && medium === tags.medium
  );
  const enteredTags = Object.entries(tags).filter(([, value]) => value.trim());
  let preview = "";
  if (destination.trim()) {
    try {
      preview = trackingLink(destination, tags);
    } catch {
      // An incomplete destination is normal while typing.
    }
  }
  const invalid = Boolean(destination.trim() && !preview);
  const ready = Boolean(
    !multiple && preview && tags.source.trim() && tags.medium.trim() && tags.campaign.trim()
  );

  async function copy(openLinks: boolean) {
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(preview);
    } catch {
      toast.error("Select the preview and copy the link manually.");
      return;
    }
    if (openLinks) navigate("/dashboard/links");
    toast.success("Link copied");
  }

  return (
    <div className="flex flex-col gap-4 pt-4 md:p-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Campaigns</h2>
        <p className="text-muted-foreground">
          Add UTM parameters to track where clicks come from.
        </p>
      </div>

      <div role="group" aria-label="Channel mode" className="inline-grid w-full grid-cols-2 rounded-lg bg-muted p-1 sm:w-fit">
        {["Single channel", "Multiple channels"].map((label) => (
          <Button
            key={label}
            variant={mode === label ? "outline" : "ghost"}
            aria-pressed={mode === label}
            className="h-auto min-h-11 whitespace-normal px-2 leading-tight md:min-h-9 md:px-4"
            disabled={locked || (label === "Multiple channels" && !presets?.length)}
            onClick={() => setMode(label)}
          >
            {label}
          </Button>
        ))}
      </div>

      <form
        id="campaign-form"
        className="grid items-start gap-4 lg:grid-cols-5"
        method="dialog"
        autoComplete="off"
        onSubmit={multiple ? (event) => event.preventDefault() : handleSubmit(() => copy(true))}
      >
        <Card className={multiple ? "min-w-0 lg:col-span-2" : "min-w-0 lg:col-span-3"}>
          <CardHeader className="p-4 md:p-6">
            <CardTitle className="text-lg">Campaign details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 px-4 pb-4 md:gap-5 md:px-6 md:pb-6">
            <div className="grid gap-2">
              <Label htmlFor="destination">Destination URL</Label>
              <Input
                id="destination"
                disabled={locked}
                type="url"
                placeholder="https://example.org/events"
                required
                maxLength={2048}
                spellCheck={false}
                aria-invalid={invalid}
                aria-describedby={invalid ? "destination-error" : undefined}
                {...register("destination")}
              />
              {invalid && (
                <p id="destination-error" className="text-sm text-destructive">
                  Enter an HTTP or HTTPS URL without a username or password.
                </p>
              )}
            </div>
            <div className={multiple ? "hidden" : "grid min-w-0 gap-2"}>
              <Label htmlFor="preset">Channel preset</Label>
              {isPending ? (
                <Skeleton className="h-10 w-full" />
              ) : isError ? (
                <p className="text-sm text-muted-foreground">
                  Presets unavailable. Enter a source and medium below.
                </p>
              ) : (
                <Select
                  value={preset?.name ?? ""}
                  onValueChange={(name) => {
                    const choice = presets.find((item) => item.name === name);
                    if (!choice) return;
                    setValue("source", choice.source);
                    setValue("medium", choice.medium);
                  }}
                >
                  <SelectTrigger id="preset">
                    <SelectValue
                      placeholder={
                        tags.source || tags.medium
                          ? "Custom"
                          : "Choose a preset"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {presets.map(({ name }) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className={multiple ? "hidden" : "grid gap-4 sm:grid-cols-2"}>
              <div className="grid gap-2">
                <Label htmlFor="source">Source</Label>
                <Input
                  id="source"
                  disabled={multiple}
                  required
                  maxLength={120}
                  placeholder="newsletter"
                  {...register("source")}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="medium">Medium</Label>
                <Input
                  id="medium"
                  disabled={multiple}
                  required
                  maxLength={120}
                  placeholder="email"
                  {...register("medium")}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="campaign">Campaign name</Label>
              <Input
                id="campaign"
                disabled={locked}
                required
                maxLength={120}
                placeholder="spring_launch"
                {...register("campaign")}
              />
            </div>
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="group -ml-3 h-11 md:h-9"
                >
                  Optional tags
                  <ChevronDown className="group-data-[state=open]:rotate-180" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="grid gap-4 pt-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="term">Term</Label>
                  <Input
                    id="term"
                    disabled={locked}
                    maxLength={120}
                    placeholder="keyword"
                    {...register("term")}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="content">Content</Label>
                  <Input
                    id="content"
                    disabled={locked}
                    maxLength={120}
                    placeholder="hero_banner"
                    {...register("content")}
                  />
                </div>
              </CollapsibleContent>
            </Collapsible>
          </CardContent>
        </Card>

        {multiple && (
          <ChannelLinks
            presets={presets ?? []}
            destination={preview && destination}
            tags={tags}
            locked={locked}
            setLocked={setLocked}
          />
        )}
        <Card hidden={multiple} className="min-w-0 lg:col-span-2">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 md:px-6 md:pt-6">
            <CardTitle className="text-lg">Link preview</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 md:h-9"
              disabled={!ready}
              onClick={() => copy(false)}
            >
              <Copy />
              Copy URL
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 px-4 pb-4 md:px-6 md:pb-6">
            <div className="flex min-w-0 items-start gap-2 rounded-md bg-muted p-3 text-sm">
              <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <output className="max-h-40 select-all overflow-y-auto [overflow-wrap:anywhere]">
                {preview || "Your tagged link will appear here."}
              </output>
            </div>
            {preview && (
              <span className="text-sm text-muted-foreground">
                {preview.length} characters
              </span>
            )}
            {enteredTags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {enteredTags.map(([name, value]) => (
                  <Badge
                    key={name}
                    variant="secondary"
                    className="max-w-full rounded-md [overflow-wrap:anywhere]"
                  >
                    {name} · {value.trim()}
                  </Badge>
                ))}
              </div>
            )}
            <Separator />
            <Button type="submit" className="h-11 md:h-10" disabled={!ready}>
              Copy &amp; open Links
              <ArrowRight />
            </Button>
            <p className="text-sm text-muted-foreground">
              Paste the URL into <strong>Create Link</strong> to shorten it.
              Anyone with the link can see its tags.
            </p>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
