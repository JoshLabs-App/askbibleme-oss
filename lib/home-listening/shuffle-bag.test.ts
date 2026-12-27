import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  markShuffleBagShown,
  openShuffleBag,
  shuffleBagSlice,
  shuffledRoundOrder,
} from "./shuffle-bag";

const POOL = Array.from({ length: 50 }, (_, i) => `GEN.1.${i + 1}`);

describe("home verse shuffle bag", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
    });
  });

  it("shows every verse once before any verse repeats", () => {
    const round = shuffleBagSlice(POOL, 12345, 0, POOL.length);
    expect(new Set(round).size).toBe(POOL.length);
    const next = shuffleBagSlice(POOL, 12345, POOL.length, POOL.length);
    expect(new Set(next).size).toBe(POOL.length);
  });

  it("does not follow the pool's canonical order", () => {
    const round = shuffleBagSlice(POOL, 12345, 0, POOL.length);
    expect(round).not.toEqual(POOL);
    expect(round.slice(0, 5)).not.toEqual(POOL.slice(0, 5));
  });

  it("reshuffles each round differently and never repeats across the seam", () => {
    for (let seed = 1; seed < 200; seed += 1) {
      const a = shuffledRoundOrder(POOL.length, seed, 0);
      const b = shuffledRoundOrder(POOL.length, seed, 1);
      expect(b[0]).not.toBe(a[a.length - 1]);
    }
    expect(shuffledRoundOrder(POOL.length, 7, 0)).not.toEqual(shuffledRoundOrder(POOL.length, 7, 1));
  });

  it("slices consistently whether read in one go or in pieces", () => {
    const whole = shuffleBagSlice(POOL, 99, 40, 30);
    const parts = [...shuffleBagSlice(POOL, 99, 40, 12), ...shuffleBagSlice(POOL, 99, 52, 18)];
    expect(parts).toEqual(whole);
  });

  it("remembers where it stopped on this device and only moves forward", () => {
    const first = openShuffleBag("pool-a");
    expect(first.pos).toBe(0);
    markShuffleBagShown("pool-a", 4);
    markShuffleBagShown("pool-a", 2);
    const again = openShuffleBag("pool-a");
    expect(again).toEqual({ seed: first.seed, pos: 5 });
  });

  it("starts a fresh bag when the pool changes", () => {
    openShuffleBag("pool-a");
    markShuffleBagShown("pool-a", 9);
    expect(openShuffleBag("pool-b").pos).toBe(0);
  });

  it("gives different devices different starting verses", () => {
    const starts = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) starts.add(shuffleBagSlice(POOL, seed * 7919 + 1, 0, 1)[0]!);
    expect(starts.size).toBeGreaterThan(15);
  });

  it("deals hot verses three times a round, always well apart", () => {
    const hot = new Set(POOL.slice(0, 5));
    const size = POOL.length + 10;
    for (let seed = 1; seed < 60; seed += 1) {
      const rounds = shuffleBagSlice(POOL, seed, 0, size * 3, hot);
      const first = rounds.slice(0, size);
      expect(new Set(first).size).toBe(POOL.length);
      for (const key of POOL) expect(first.filter((k) => k === key)).toHaveLength(hot.has(key) ? 3 : 1);
      for (const key of hot) {
        const at = rounds.flatMap((k, i) => (k === key ? [i] : []));
        for (let i = 1; i < at.length; i += 1) expect(at[i]! - at[i - 1]!).toBeGreaterThan(size / 3 - size / 15 - 2);
      }
    }
  });
});
