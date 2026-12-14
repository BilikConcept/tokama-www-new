"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import styles from "./TokamaPageTransition.module.css";

/**
 * Page close / open animation (redesign 2026-11).
 * A click on an internal link closes the current page with a curtain; when the new route
 * arrives the curtain opens again. Navigation itself is never blocked or delayed.
 */
export function TokamaPageTransition() {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const [phase, setPhase] = useState<"idle" | "closing" | "opening">("idle");
  const safety = useRef<number | null>(null);
  const closedAt = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function onClick(event: MouseEvent) {
      if (reduce || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return;
      if (url.pathname.startsWith("/admin") || location.pathname.startsWith("/admin") || url.pathname.startsWith("/api")) return;
      closedAt.current = performance.now();
      setPhase("closing");
      if (safety.current) window.clearTimeout(safety.current);
      safety.current = window.setTimeout(() => setPhase("idle"), 2500);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (safety.current) window.clearTimeout(safety.current);
    const wait = Math.max(0, 420 - (performance.now() - closedAt.current));
    let idle = 0;
    const open = window.setTimeout(() => {
      setPhase((current) => (current === "closing" ? "opening" : current));
      idle = window.setTimeout(() => setPhase("idle"), 700);
    }, wait);
    return () => { window.clearTimeout(open); window.clearTimeout(idle); };
  }, [pathname]);

  return (
    <div className={styles.curtain} data-phase={phase} aria-hidden="true">
      <span className={styles.logo} />
    </div>
  );
}
