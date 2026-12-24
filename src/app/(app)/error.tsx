"use client";

import { useMessages } from "@/lib/i18n/client";

export default function ErrorBoundary({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { app } = useMessages();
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
        className="mt-3 inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
      >
        {app.retry}
      </button>
    </div>
  );
}
