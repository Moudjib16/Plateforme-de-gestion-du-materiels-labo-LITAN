"use client";

import { Printer } from "lucide-react";

/** Déclenche l'impression du navigateur ; le bouton est masqué par `@media print`. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-11 items-center gap-1.5 rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
    >
      <Printer size={16} aria-hidden />
      {label}
    </button>
  );
}
