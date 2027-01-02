import { Download, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { env } from "@/core/config/env";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

async function prepareFile(svg: SVGSVGElement, name: string, format: "png" | "svg") {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  // A whole number of pixels per module keeps the print edges sharp.
  const modules = copy.viewBox.baseVal.width;
  const size = modules * Math.ceil(1024 / modules);
  copy.removeAttribute("class");
  copy.setAttribute("width", String(size));
  copy.setAttribute("height", String(size));
  const file = document.createElement("a");
  file.download = `qr-${name}.${format}`;
  file.href = "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(copy));
  if (format === "png") {
    const image = new Image();
    image.src = file.href;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0);
    file.href = canvas.toDataURL("image/png");
  }
  return file;
}

interface Props {
  // Callers supply a confirmed active link, never a destination or a draft.
  url: string;
  compact?: boolean;
  expires?: string | null;
}

export function LinkQr({ url, compact, expires }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [open, setOpen] = useState(false);
  const deadline = expires ? Date.parse(expires) : Infinity;

  useEffect(() => {
    if (!open || !Number.isFinite(deadline)) return;
    let timer: number;
    function checkExpiry() {
      const remaining = deadline - Date.now();
      if (remaining > 0) {
        // Long-lived links can exceed the browser's maximum timeout.
        timer = window.setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
      } else {
        setOpen(false);
        toast.error("This link has expired.");
      }
    }
    checkExpiry();
    return () => window.clearTimeout(timer);
  }, [open, deadline]);

  // A scan must reach the same single alias on the configured redirect host.
  const prefix = `https://${env.VITE_SHORT_DOMAIN}/`;
  if (!(deadline > Date.now()) || !url.startsWith(prefix)) return null;
  const code = url.slice(prefix.length);
  if (!code || code === "." || code === ".." || /[\s/?#%\\]/.test(code)) return null;
  const name = code.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  // A level M code holds at most 2,331 bytes in byte mode.
  if (new TextEncoder().encode(url).length > 2331) return null;

  async function save(format: "png" | "svg") {
    const preview = svg.current;
    if (!preview) return;
    try {
      const file = await prepareFile(preview, name, format);
      if (Date.now() >= deadline) return toast.error("This link has expired.");
      if (svg.current === preview) file.click();
    } catch {
      toast.error("Could not prepare the QR code.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" aria-label="QR code" title="QR code"
          variant={compact ? "ghost" : "outline"} size={compact ? "icon" : "sm"}
          className={compact ? "h-11 w-11 shrink-0 xl:h-8 xl:w-8" : "h-11"}>
          <QrCode className="h-4 w-4" />{!compact && "QR code"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm gap-3 overflow-y-auto rounded-lg p-4 sm:gap-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>QR code</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{url}</DialogDescription>
        </DialogHeader>
        <QRCodeSVG key={url} ref={svg} value={url} level="M" marginSize={4} size={1024}
          aria-label="Short link QR code" className="mx-auto h-auto w-full max-w-[min(14rem,38dvh)]" />
        <p className="text-sm text-muted-foreground">
          Scans count as clicks on this link. Use Printed poster in Campaigns to track print separately.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-11" onClick={() => save("png")}>
            <Download /><span className="sr-only sm:not-sr-only">Download</span> PNG
          </Button>
          <Button className="h-11" variant="outline" onClick={() => save("svg")}>
            <Download /><span className="sr-only sm:not-sr-only">Download</span> SVG
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
