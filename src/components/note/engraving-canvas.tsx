"use client";

import { useEffect, useRef } from "react";
import { ENGRAVING_LAYERS, parseHexColor, rosettePoints, type EngravingLayer } from "../../lib/engraving";
import { usePrefersReducedMotion } from "../../lib/hooks/use-prefers-reduced-motion";

type Props = {
  /** 0..1: how much of the cash is free. A freer month swings the pattern wider. */
  share: number;
  /** 0..1: how far through the month the slider is. Turns the pattern. */
  phase: number;
};

/** The two token colours the canvas needs, resolved once. A canvas cannot read a CSS variable, so this reads the computed value of the token. */
function readTones(): Record<EngravingLayer["tone"], [number, number, number]> {
  const root = getComputedStyle(document.documentElement);
  const fallback: [number, number, number] = [255, 255, 255];
  return {
    engrave: parseHexColor(root.getPropertyValue("--pfw-engrave")) ?? fallback,
    accent: parseHexColor(root.getPropertyValue("--pfw-accent")) ?? fallback,
  };
}

/**
 * The engraved rosette behind the Safe-to-Spend figure. Decorative
 * (`aria-hidden`): every fact it hints at is also written out in text.
 *
 * It draws itself in when the page loads, turns slowly, and breathes with
 * the data: `share` sets how wide the pattern swings and `phase` how far it
 * has turned. It paints at most 30 times a second, stops while the tab is
 * hidden or the note is off screen, and with reduced motion it is drawn once
 * and redrawn only when the data changes. The colours come from the
 * `--pfw-engrave` and `--pfw-accent` tokens, never from a literal.
 */
export function EngravingCanvas({ share, phase }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const target = useRef({ share, phase });
  const redraw = useRef<(() => void) | null>(null);

  useEffect(() => {
    target.current = { share, phase };
    if (reduced) redraw.current?.();
  }, [share, phase, reduced]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;

    const tones = readTones();
    let width = 0;
    let height = 0;
    let dpr = 1;
    const eased = { share: target.current.share, phase: target.current.phase };
    let reveal = reduced ? 1 : 0;
    let onScreen = true;
    let frame = 0;
    let lastPaint = 0;
    const started = performance.now();

    function trace(cx: number, cy: number, scale: number, layer: EngravingLayer, rotation: number, progress: number, amp: number) {
      if (!ctx) return;
      const [r, g, b] = tones[layer.tone];
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      ctx.beginPath();
      rosettePoints(layer, progress, amp).forEach(([x, y], i) => {
        const px = cx + scale * (x * cos - y * sin);
        const py = cy + scale * (x * sin + y * cos);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = `rgba(${r},${g},${b},${layer.alpha})`;
      ctx.lineWidth = layer.lineWidth;
      ctx.stroke();
    }

    function paint(progress: number, seconds: number) {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const amp = 0.5 + 0.5 * eased.share;
      const turn = seconds * 0.045 + eased.phase * 1.4;
      const big = Math.min(width * 0.62, height * 0.75);
      ENGRAVING_LAYERS.forEach((layer, i) => trace(width / 2, height * 0.46, big, layer, turn * (i % 2 ? -1 : 1) + i, progress, amp));
      const small = Math.min(86, width * 0.14);
      [0, 1].forEach((side) => {
        const cx = side ? width - small * 0.95 : small * 0.95;
        ENGRAVING_LAYERS.slice(0, 3).forEach((layer, i) => trace(cx, small * 0.95, small, layer, (seconds * 0.07 + eased.phase) * (side ? -1 : 1) + i, progress, amp));
      });
    }

    function resize() {
      if (!host || !canvas) return;
      const box = host.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      paint(Math.min(1, 1 - Math.pow(1 - reveal, 3)), (performance.now() - started) / 1000);
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (document.hidden || !onScreen || now - lastPaint < 33) return;
      lastPaint = now;
      eased.share += (target.current.share - eased.share) * 0.1;
      eased.phase += (target.current.phase - eased.phase) * 0.1;
      reveal = Math.min(1, reveal + 0.02);
      paint(1 - Math.pow(1 - reveal, 3), (now - started) / 1000);
    }

    redraw.current = () => {
      eased.share = target.current.share;
      eased.phase = target.current.phase;
      paint(1, 0);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
    });
    visibility.observe(host);
    if (!reduced) frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      redraw.current = null;
    };
  }, [reduced]);

  return <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}
