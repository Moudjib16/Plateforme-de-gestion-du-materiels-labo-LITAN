"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      offset={20}
      toastOptions={{
        classNames: {
          toast:
            "rounded-lg border border-line bg-white text-navy shadow-lg text-sm font-medium",
          description: "text-grey",
          error: "border-orange text-navy",
          success: "border-navy text-navy",
        },
      }}
    />
  );
}
