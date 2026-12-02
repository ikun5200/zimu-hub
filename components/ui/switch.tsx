"use client";

import { cn } from "@/lib/cn";

export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "pressable relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border",
        "after:absolute after:-inset-2.5 after:content-['']",
        checked ? "border-accent bg-accent" : "border-border-strong bg-surface-2",
        disabled ? "cursor-not-allowed opacity-45" : ""
      )}
    >
      <span
        className={cn(
          "pointer-events-none ml-0.5 h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ease-out",
          checked ? "translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}
