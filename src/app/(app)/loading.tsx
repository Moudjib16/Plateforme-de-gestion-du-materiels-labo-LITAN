import { app } from "@/lib/i18n/fr";

export default function Loading() {
  return (
    <div aria-busy="true" className="animate-pulse motion-reduce:animate-none">
      <p role="status" className="sr-only">
        {app.loading}
      </p>
      <div className="h-4 w-24 rounded bg-line" />
      <div className="mt-3 h-8 w-56 rounded bg-line" />
      <div className="mt-8 space-y-3 rounded-xl border border-line bg-white p-5">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="h-6 rounded bg-surface" />
        ))}
      </div>
    </div>
  );
}
