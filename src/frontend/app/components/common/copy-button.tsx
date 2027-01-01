import { toast } from "sonner";
import { useState } from "react";
import { Button, ButtonProps } from "@/components/ui/button";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

interface CopyButtonProps extends ButtonProps {
  textToCopy: string;
  children?: React.ReactNode;
}

export function CopyButton({
  textToCopy,
  children,
  className,
  onClick,
  ...props
}: CopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      setIsCopied(false);
      toast.error("Could not copy the link.");
      return;
    }
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
    onClick?.(e);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      className={cn("h-7 px-2 text-xs", className)}
      onClick={handleCopy}
      {...props}
    >
      {isCopied ? (
        <Check className="mr-1 h-3 w-3" />
      ) : (
        <Copy className="mr-1 h-3 w-3" />
      )}
      {isCopied ? "Copied!" : children || "Copy"}
    </Button>
  );
}
