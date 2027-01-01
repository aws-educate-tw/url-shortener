import { Bar, BarChart, XAxis, YAxis, Cell } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn } from "@/lib/utils";

interface BarListWidgetProps {
  title: string;
  description?: string;
  data: { name: string; value: number }[];
  metricLabel: string;
  className?: string;
}

export function BarListWidget({
  title,
  description,
  data,
  metricLabel,
  className,
}: BarListWidgetProps) {
  // Sort data descending and take top 10
  const sortedData = [...data].sort((a, b) => b.value - a.value).slice(0, 10);

  // Generate dynamic config for colors
  const chartConfig: ChartConfig = {
    [metricLabel]: {
      label: metricLabel,
    },
  };

  // Assign colors to items (cycling through chart colors)
  const coloredData = sortedData.map((item, index) => {
    const colorVar = `hsl(var(--chart-${(index % 5) + 1}))`;
    return {
      ...item,
      fill: colorVar,
    };
  });

  // Add labels to config
  coloredData.forEach((item) => {
    chartConfig[item.name] = {
      label: item.name,
      color: item.fill,
    };
  });

  return (
    <Card className={cn("flex flex-col h-full", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex-1 min-h-0">
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-full w-full"
        >
          <BarChart
            accessibilityLayer
            data={coloredData}
            layout="vertical"
            margin={{
              left: 0,
              right: 0,
              top: 5,
              bottom: 5,
            }}
            barCategoryGap="20%"
          >
            <YAxis
              dataKey="name"
              type="category"
              tickLine={false}
              tickMargin={10}
              axisLine={false}
              width={100} // Fixed width for labels
              interval={0} // Force all labels to show
              tickFormatter={(value) => {
                let label = value;
                try {
                  label = decodeURIComponent(value);
                } catch {
                  // Keep the original label when it is not URL encoded.
                }
                return label.length > 10 ? label.slice(0, 9) + "…" : label;
              }}
            />
            <XAxis dataKey="value" type="number" hide />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent hideLabel />}
            />
            <Bar dataKey="value" layout="vertical" radius={5}>
              {coloredData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
