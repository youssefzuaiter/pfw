import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRollingNumber } from "./use-rolling-number";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useRollingNumber", () => {
  it("starts at the target, so the first paint matches the server's text", () => {
    const { result } = renderHook(() => useRollingNumber(128_400, false));
    expect(result.current).toBe(128_400);
  });

  it("rolls toward a new target through whole numbers in between, then lands exactly on it", () => {
    const { result, rerender } = renderHook(({ target }) => useRollingNumber(target, false), { initialProps: { target: 100_000 } });
    rerender({ target: 200_000 });
    act(() => void vi.advanceTimersByTime(300));
    expect(result.current).toBeGreaterThan(100_000);
    expect(result.current).toBeLessThan(200_000);
    expect(Number.isInteger(result.current)).toBe(true);
    act(() => void vi.advanceTimersByTime(600));
    expect(result.current).toBe(200_000);
  });

  it("rolls downward too, and through zero into the negatives", () => {
    const { result, rerender } = renderHook(({ target }) => useRollingNumber(target, false), { initialProps: { target: 50_000 } });
    rerender({ target: -50_000 });
    act(() => void vi.advanceTimersByTime(300));
    expect(result.current).toBeLessThan(50_000);
    act(() => void vi.advanceTimersByTime(600));
    expect(result.current).toBe(-50_000);
  });

  it("is the target immediately under reduced motion", () => {
    const { result, rerender } = renderHook(({ target }) => useRollingNumber(target, true), { initialProps: { target: 100_000 } });
    rerender({ target: 777_700 });
    expect(result.current).toBe(777_700);
  });

  it("follows a target that changes mid-roll without jumping past it", () => {
    const { result, rerender } = renderHook(({ target }) => useRollingNumber(target, false), { initialProps: { target: 0 } });
    rerender({ target: 100_000 });
    act(() => void vi.advanceTimersByTime(200));
    rerender({ target: 40_000 });
    act(() => void vi.advanceTimersByTime(1000));
    expect(result.current).toBe(40_000);
  });
});
