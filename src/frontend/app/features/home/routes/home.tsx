import { ArrowRight, ArrowUpRight, Github, Link2, Mail, MessageCircle, ScanLine } from "lucide-react";
import { useState } from "react";
import { Link, Navigate } from "react-router";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getToken } from "@/core/auth/token";

export function meta() {
  return [
    { title: "URL Shortener · Short links. Clear results." },
    { name: "description", content: "Build campaign links and compare clicks across channels." },
    { name: "referrer", content: "no-referrer" },
  ];
}

const channels = [
  { name: "Newsletter", icon: Mail, week: 768, month: 2064 },
  { name: "Social", icon: MessageCircle, week: 320, month: 1776 },
  { name: "Print", icon: ScanLine, week: 192, month: 960 },
];

function CampaignPreview() {
  const [range, setRange] = useState<"week" | "month">("week");
  const total = channels.reduce((sum, channel) => sum + channel[range], 0);
  const curve = range === "week"
    ? "M0 99 C35 99 40 70 70 70 S112 87 140 87 S179 36 210 36 S252 56 280 56 S322 30 350 30 S390 10 420 10"
    : "M0 104 Q20 72 34 84 T65 80 T96 69 T124 78 T167 59 T198 52 T225 36 T261 43 T299 38 T328 22 T367 28 T394 24 L420 10";

  return (
    <Card className="relative w-full max-w-[480px] justify-self-center rounded-2xl p-4 shadow-xl shadow-foreground/5 sm:p-7 lg:justify-self-end">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Sample<span className="hidden min-[370px]:inline"> campaign</span></h2>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {(["week", "month"] as const).map((period) => (
            <Button key={period} variant="ghost" aria-pressed={period === range}
              className="h-11 px-3 text-xs aria-pressed:bg-background aria-pressed:shadow-sm"
              onClick={() => setRange(period)}>
              {period === "week" ? "7 days" : "30 days"}
            </Button>
          ))}
        </div>
      </div>
      <p className="mt-4 flex items-baseline gap-2 text-muted-foreground" aria-live="polite">
        <strong className="text-4xl tracking-tight text-foreground">{total.toLocaleString("en-US")}</strong> clicks
      </p>
      <svg className="my-4 w-full text-chart-2" viewBox="0 0 432 120" aria-hidden="true">
        <defs>
          <linearGradient id="trend" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".28" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
          </linearGradient>
        </defs>
        <path d="M0 20H430 M0 65H430 M0 110H430" className="stroke-border" strokeDasharray="4 5" />
        <path d={curve + "V120H0Z"} fill="url(#trend)" />
        <path d={curve} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="420" cy="10" r="10" fill="currentColor" opacity=".16" />
        <circle cx="420" cy="10" r="5" fill="currentColor" />
      </svg>
      <ul className="space-y-4 border-t pt-5 text-sm">
        {channels.map(({ name, icon: Icon, ...counts }) => (
          <li key={name} className="flex items-center gap-2 sm:gap-4">
            <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="w-20">{name}</span>
            <div className="h-1.5 flex-1 rounded-full bg-muted">
              <div className="h-full rounded-full bg-chart-2 motion-safe:transition-[width]"
                style={{ width: counts[range] / total * 100 + "%" }} />
            </div>
            <span className="w-12 text-right font-medium tabular-nums">{counts[range].toLocaleString("en-US")}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function HomeRoute() {
  if (getToken()) return <Navigate to="/dashboard/links" replace />;

  return (
    <div className="relative isolate mx-auto flex min-h-svh max-w-7xl flex-col px-4 sm:px-8 lg:px-16">
      <header className="flex items-center justify-between gap-2 py-5">
        <span className="flex items-center gap-1 text-sm font-bold tracking-tight min-[370px]:gap-2 min-[370px]:text-base sm:text-lg">
          <Link2 className="size-7 -rotate-45 text-chart-2 sm:size-8" strokeWidth={3} aria-hidden="true" />
          URL Shortener
        </span>
        <div className="flex items-center gap-2 sm:gap-4">
          <ModeToggle />
          <Button asChild variant="outline" className="h-11 px-3 sm:px-4">
            <Link to="/login">Sign in <ArrowUpRight className="hidden min-[370px]:block" aria-hidden="true" /></Link>
          </Button>
        </div>
      </header>
      <main className="relative grid flex-1 grid-cols-1 items-center gap-12 py-12 md:py-20 lg:grid-cols-2">
        <div className="mx-auto max-w-lg lg:mx-0">
          <h1 className="text-[clamp(2.625rem,12vw,5rem)] font-bold leading-[1.06] tracking-[-0.03em] [word-spacing:0.05em] lg:text-[clamp(4rem,6.3vw,5.5rem)]">
            Short links.<br />
            <span className="text-chart-2">Clear results.</span>
          </h1>
          <p className="mt-6 max-w-sm text-base leading-relaxed text-muted-foreground sm:text-lg">
            Share one destination across channels. See which links bring people in.
          </p>
          <Button asChild size="lg" className="mt-8 h-12 gap-4 px-6">
            <Link to="/campaigns">Try Campaigns <ArrowRight aria-hidden="true" /></Link>
          </Button>
          <p className="mt-3 text-sm text-muted-foreground">Preview as a guest. Sign in to save links.</p>
        </div>
        <div className="relative isolate grid min-w-0">
          <svg aria-hidden="true" viewBox="0 0 620 600" preserveAspectRatio="none"
            className="absolute -inset-y-16 -left-[12%] -z-10 h-[calc(100%+8rem)] w-[112%] text-chart-2 lg:-left-[36%] lg:w-[146%]">
            <defs>
              <linearGradient id="ribbon">
                <stop stopColor="currentColor" stopOpacity="0" />
                <stop offset=".18" stopColor="currentColor" />
                <stop offset=".91" stopColor="currentColor" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {Array.from({ length: 33 }, (_, i) => (
              <path key={i} fill="none" stroke="url(#ribbon)" strokeOpacity=".32"
                d={`M0 ${340+i*7} C170 ${785-i*12} 315 ${-125+i*6} 620 ${62+i*8}`} />
            ))}
          </svg>
          <CampaignPreview />
        </div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t py-4 text-sm text-muted-foreground">
        <span>Open source · MIT</span>
        <Button asChild variant="ghost" className="h-11 px-2">
          <a href="https://github.com/aws-educate-tw/url-shortener">
            <Github aria-hidden="true" /> GitHub <ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
      </footer>
    </div>
  );
}
