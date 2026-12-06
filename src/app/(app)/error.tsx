"use client";

import { app } from "@/lib/i18n/fr";

export default function ErrorBoundary({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
    >
      <p className="font-semibold">{app.errorTitle}</p>
      <p className="mt-1">{app.errorText}</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-3 rounded-md border border-line bg-white px-3 py-1.5 text-sm font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
      >
        {app.retry}
      </button>
    </div>
  );
}
