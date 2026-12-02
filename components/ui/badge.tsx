import { cn } from "@/lib/cn";

type Variant = "default" | "accent" | "success" | "warning" | "muted" | "outline";

const variants: Record<Variant, string> = {
  default: "border-border bg-surface-2 text-text",
  accent: "border-transparent bg-accent/15 text-[color-mix(in_srgb,var(--accent)_85%,white)]",
  success: "border-transparent bg-emerald-500/15 text-emerald-400",
  warning: "border-transparent bg-amber-500/15 text-amber-400",
  muted: "border-transparent bg-surface-2 text-muted",
  outline: "border-border bg-transparent text-muted",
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
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5",
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
