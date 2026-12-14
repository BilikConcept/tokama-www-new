"use client";
import { useEffect, useState } from "react";

/**
 * Keeps a conditionally rendered element mounted for `ms` after `open` turns false,
 * so it can play its own closing animation (redesign 2026-11). Reduced motion closes at once.
 */
export function usePresence(open: boolean, ms = 300) {
  const [mounted, setMounted] = useState(open);
  const [previousOpen, setPreviousOpen] = useState(open);

  if (open !== previousOpen) {
    setPreviousOpen(open);
    if (open) setMounted(true);
  }

  useEffect(() => {
    if (open || !mounted) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const id = window.setTimeout(() => setMounted(false), reduce ? 0 : ms);
    return () => window.clearTimeout(id);
  }, [open, mounted, ms]);

  return { mounted: mounted || open, closing: mounted && !open };
}
