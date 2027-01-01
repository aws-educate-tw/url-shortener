import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type AnalyticsRow = Record<string, string | number | null>;

export interface TableWidgetProps {
  title: string;
  description?: string;
  data: AnalyticsRow[];
  columns: {
    key: string;
    label: string;
    render?: (
      value: AnalyticsRow[string],
      row: AnalyticsRow
    ) => React.ReactNode;
    align?: "left" | "center" | "right";
  }[];
  className?: string;
}

export function TableWidget({
  title,
  description,
  data,
  columns,
  className,
}: TableWidgetProps) {
  return (
    <Card className={`h-full flex flex-col ${className}`}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex-1 overflow-auto">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              {columns.map((col) => (
                <TableHead
                  key={col.key}
                  className={
                    col.align === "right" ? "w-20 px-2 text-right" : "px-2"
                  }
                >
                  {col.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row, i) => (
              <TableRow key={i}>
                {columns.map((col) => (
                  <TableCell
                    key={col.key}
                    className={
                      col.align === "right" ? "w-20 px-2 text-right" : "px-2"
                    }
                  >
                    {col.render ? col.render(row[col.key], row) : row[col.key]}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
