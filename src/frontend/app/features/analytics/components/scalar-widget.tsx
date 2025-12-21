import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ScalarWidgetProps {
  title: string;
  value: string | number;
  subtext?: string;
  className?: string;
}

export function ScalarWidget({
  title,
  value,
  subtext,
  className,
}: ScalarWidgetProps) {
  return (
    <Card className={`h-full flex flex-col ${className}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 drag-handle cursor-move">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {subtext && <p className="text-xs text-muted-foreground">{subtext}</p>}
      </CardContent>
    </Card>
  );
}
