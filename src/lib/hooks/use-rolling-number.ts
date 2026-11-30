"use client";

import { useEffect, useRef, useState } from "react";

const DURATION_MS = 650;

/**
 * A whole number that rolls toward `target` instead of jumping, so a figure
 * that changes under your finger reads as one thing moving, not two
 * different numbers. Always returns a whole number (money is integer agorot;
 * an in-between frame is still a whole agorah). With `reduced`, it is simply
 * `target`.
 *
 * The first render returns `target` as-is: the server's text and the first
 * client paint must agree, and a load-time count-up from zero would flash a
 * wrong figure before the right one.
 */
export function useRollingNumber(target: number, reduced: boolean): number {
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    if (reduced) {
      current.current = target;
      return;
    }
    if (current.current === target) {
      const frame = requestAnimationFrame(() => setShown(target));
      return () => cancelAnimationFrame(frame);
    }
    const from = current.current;
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - started) / DURATION_MS);
      const eased = 1 - Math.pow(1 - k, 3);
      current.current = Math.round(from + (target - from) * eased);
      setShown(current.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return reduced ? target : shown;
}
