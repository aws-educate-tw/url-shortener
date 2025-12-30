import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";

interface ScalarWidgetProps {
  title: string;
  description?: string;
  value: string | number;
  subtext?: string;
  className?: string;
}

export function ScalarWidget({
  title,
  description,
  value,
  subtext,
  className,
}: ScalarWidgetProps) {
  return (
    <Card className={`h-full flex flex-col ${className}`}>
      <CardHeader className="flex flex-col space-y-1.5 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {subtext && <p className="text-xs text-muted-foreground">{subtext}</p>}
      </CardContent>
    </Card>
  );
}
