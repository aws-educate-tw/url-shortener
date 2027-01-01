import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PieChart, Pie, Cell } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn } from "@/lib/utils";

interface PieWidgetProps {
  title: string;
  description?: string;
  data: { name: string; value: number }[];
  className?: string;
}

export function PieWidget({
  title,
  description,
  data,
  className,
}: PieWidgetProps) {
  // Generate dynamic config for colors
  const chartConfig: ChartConfig = {
    value: {
      label: "Clicks",
    },
  };

  // Assign colors to items (cycling through chart colors)
  const coloredData = data.map((item, index) => {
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
          <PieChart>
            <Pie
              data={coloredData}
              dataKey="value"
              nameKey="name"
              innerRadius="60%"
              strokeWidth={5}
            >
              {coloredData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Pie>
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent hideLabel />}
            />
            <ChartLegend
              content={
                <ChartLegendContent
                  className="flex-wrap gap-2 [overflow-wrap:anywhere]"
                  nameKey="name"
                />
              }
            />
          </PieChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
