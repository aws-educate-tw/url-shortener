import { env } from "@/core/config/env";
import { useState, useEffect } from "react";
import { Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ShortCodeFilter } from "./short-code-filter";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

interface AnalyticsFiltersProps {
  domain: string;
  shortCode?: string;
  onFilterChange: (filters: { domain: string; shortCode?: string }) => void;
  className?: string;
}

export function AnalyticsFilters({
  domain,
  shortCode,
  onFilterChange,
  className,
}: AnalyticsFiltersProps) {
  const [open, setOpen] = useState(false);
  const [localDomain, setLocalDomain] = useState(domain);
  const [localShortCode, setLocalShortCode] = useState(shortCode);

  // Sync local state when props change
  useEffect(() => {
    setLocalDomain(domain);
    setLocalShortCode(shortCode);
  }, [domain, shortCode, open]);

  const handleApply = () => {
    onFilterChange({
      domain: localDomain,
      shortCode: localShortCode,
    });
    setOpen(false);
  };

  const handleClear = () => {
    setLocalDomain(env.VITE_SHORT_DOMAIN); // Reset to default
    setLocalShortCode(undefined);
    onFilterChange({
      domain: env.VITE_SHORT_DOMAIN,
      shortCode: undefined,
    });
    setOpen(false);
  };

  const activeFilterCount = shortCode ? 1 : 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className={className}>
          <Filter className="mr-2 h-4 w-4" />
          Filters
          {activeFilterCount > 0 && (
            <Badge
              variant="secondary"
              className="ml-2 px-1 h-5 min-w-5 justify-center"
            >
              {activeFilterCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto"
        align="start"
        collisionPadding={8}
      >
        <div className="grid grid-cols-1 gap-4">
          <div className="space-y-2">
            <h4 className="font-medium leading-none">Analytics Filters</h4>
            <p className="text-sm text-muted-foreground">
              Filter data by domain and short link.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2">
            <div className="grid grid-cols-1 gap-1">
              <Label htmlFor="domain">Domain</Label>
              <Select
                value={localDomain}
                onValueChange={(val) => {
                  setLocalDomain(val);
                  setLocalShortCode(undefined); // Reset short code when domain changes
                }}
              >
                <SelectTrigger id="domain">
                  <SelectValue placeholder="Select domain" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={env.VITE_SHORT_DOMAIN}>
                    {env.VITE_SHORT_DOMAIN}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 gap-1">
              <Label htmlFor="short_code">Short Code</Label>
              <ShortCodeFilter
                value={localShortCode}
                domain={localDomain}
                onChange={setLocalShortCode}
              />
            </div>
          </div>
          <Separator />
          <div className="flex justify-between">
            <Button
              variant="ghost"
              size="sm"
              className="h-11 md:h-9"
              onClick={handleClear}
            >
              Clear
            </Button>
            <Button size="sm" className="h-11 md:h-9" onClick={handleApply}>
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
