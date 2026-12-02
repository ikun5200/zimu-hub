"use client";

import { Toaster } from "sonner";
import { useTheme } from "./theme-provider";

export function AppToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved}
      position="top-center"
      offset={76}
      mobileOffset={76}
      richColors
      closeButton
      toastOptions={{
        style: {
          borderRadius: "14px",
          border: "1px solid var(--border)",
          background: "var(--surface)",
          color: "var(--text)",
        },
      }}
    />
  );
}
