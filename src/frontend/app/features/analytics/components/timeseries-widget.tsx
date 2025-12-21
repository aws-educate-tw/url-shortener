import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";

interface TimeseriesDataPoint {
  date: string;
  value: number;
}

interface TimeseriesWidgetProps {
  title: string;
  description?: string;
  data: TimeseriesDataPoint[];
  metricLabel: string;
  color?: string;
  className?: string;
}

export function TimeseriesWidget({
  title,
  description,
  data,
  metricLabel,
  color = "hsl(var(--chart-1))",
  className,
}: TimeseriesWidgetProps) {
  const chartConfig = {
    value: {
      label: metricLabel,
      color: color,
    },
  } satisfies ChartConfig;

  return (
    <Card className={`h-full flex flex-col ${className}`}>
      <CardHeader className="drag-handle cursor-move">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="pl-2 flex-1 min-h-0">
        <ChartContainer config={chartConfig} className="h-full w-full">
          <AreaChart
            accessibilityLayer
            data={data}
            margin={{
              left: 12,
              right: 12,
            }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tickFormatter={(value) => value.slice(5)}
            />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent indicator="line" />}
            />
            <Area
              dataKey="value"
              type="natural"
              fill={color}
              fillOpacity={0.4}
              stroke={color}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
