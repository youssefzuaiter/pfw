"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function getSnapshot(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The server cannot know, so it fails toward "reduced": nothing animates until the client says it may. */
function getServerSnapshot(): boolean {
  return true;
}

/**
 * Whether the person asked their system for less motion. `useSyncExternalStore`
 * (not an effect plus `setState`) so the first client render reuses the
 * server's safe answer and there is no hydration mismatch, then re-renders
 * with the real value, the same pattern `HeroCanvas` and `ThemeToggle` use
 * (AGENTS.md §3c, §3f).
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
