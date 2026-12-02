import { cn } from "@/lib/cn";

type Variant = "default" | "accent" | "success" | "warning" | "danger" | "muted" | "outline";

const variants: Record<Variant, string> = {
  default: "badge-default",
  accent: "badge-accent",
  success: "badge-success",
  warning: "badge-warning",
  danger: "badge-danger",
  muted: "badge-muted",
  outline: "badge-outline",
};

export function Badge({
  children,
  variant = "default",
  className,
}: {
  children: React.ReactNode;
  variant?: Variant;
  className?: string;
}) {
  return (
    <span className={cn("badge", variants[variant], className)}>{children}</span>
  );
}
