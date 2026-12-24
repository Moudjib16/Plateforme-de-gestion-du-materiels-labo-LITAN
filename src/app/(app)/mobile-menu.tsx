"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

/**
 * TECH-03 : navigation repliée sous 1280 px. `<details>` porte l'état ouvert et
 * l'accès clavier ; le script ne fait que refermer le panneau, qui recouvre la page.
 */
export function MobileMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  function close() {
    if (ref.current) ref.current.open = false;
  }

  // Le layout persiste entre les pages : logo et retour navigateur compris.
  useEffect(close, [pathname]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <details
      ref={ref}
      className="xl:hidden"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        close();
        ref.current?.querySelector("summary")?.focus();
      }}
      onBlur={(event) => {
        // relatedTarget nul : simple clic dans le panneau, on ne ferme pas.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <summary className="inline-flex h-11 cursor-pointer list-none items-center gap-2 rounded-md border border-line px-3 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy [&::-webkit-details-marker]:hidden">
        <Menu size={18} aria-hidden />
        {label}
      </summary>
      <div
        onClick={(event) => {
          if ((event.target as Element).closest("a")) close();
        }}
        className="absolute inset-x-0 top-full z-10 border-b border-line bg-white px-4 pb-4 pt-2"
      >
        {children}
      </div>
    </details>
  );
}
