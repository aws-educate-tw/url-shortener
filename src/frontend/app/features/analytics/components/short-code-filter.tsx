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
      <SelectTrigger className={className}>
        <SelectValue placeholder="Filter by Short Code" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All Links</SelectItem>
        {data?.data.map((url) => (
          <SelectItem key={url.short_code} value={url.short_code}>
            <span className="font-medium">{url.short_code}</span>
            <span className="ml-2 text-muted-foreground text-xs truncate max-w-[200px] inline-block align-bottom">
              {url.note || url.long_url}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
