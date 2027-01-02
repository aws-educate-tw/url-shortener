import { Download, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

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
  // Pass the selected domain and alias of a confirmed active link.
  domain: string;
  code: string;
  compact?: boolean;
  expires?: string | null;
}

export function LinkQr({ domain, code, compact, expires }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [now, setNow] = useState(Date.now);
  const deadline = expires ? Date.parse(expires) : Infinity;

  // The action must disappear at expiry even when the preview is closed.
  useEffect(() => {
    if (!Number.isFinite(deadline) || deadline <= now) return;
    const delay = Math.min(deadline - Date.now(), 2_147_483_647);
    const timer = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [deadline, now]);

  if (!(deadline > now) || !/^[a-z0-9.-]+$/i.test(domain)) return null;
  if (!code || code === "." || code === ".." || /[\s/?#%\\]/.test(code)) return null;
  const url = `https://${domain}/${code}`;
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
    <Dialog>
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
