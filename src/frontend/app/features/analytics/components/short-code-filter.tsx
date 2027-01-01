import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { listShortUrls } from "../../links/api/links";

interface ShortCodeFilterProps {
  value?: string;
  domain?: string;
  onChange: (value: string | undefined) => void;
  className?: string;
}

export function ShortCodeFilter({
  value,
  domain,
  onChange,
  className,
}: ShortCodeFilterProps) {
  const { data, isLoading } = useQuery({
    queryKey: ["short-urls", domain],
    queryFn: () => listShortUrls(domain, 100),
  });

  if (isLoading) {
    return <Skeleton className="h-10 w-[200px]" />;
  }

  return (
    <Select
      value={value || "all"}
      onValueChange={(val) => onChange(val === "all" ? undefined : val)}
    >
      <SelectTrigger id="short_code" className={className}>
        <SelectValue>{value || "All Links"}</SelectValue>
      </SelectTrigger>
      <SelectContent className="w-[var(--radix-select-trigger-width)]">
        <SelectItem value="all">All Links</SelectItem>
        {data?.data.map((url) => (
          <SelectItem
            key={url.short_code}
            value={url.short_code}
            className="[&>span]:min-w-0"
          >
            <span className="block font-medium [overflow-wrap:anywhere]">
              {url.short_code}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {url.note || url.long_url}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
