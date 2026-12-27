"use client";

import { useEffect, useSyncExternalStore } from "react";
import { endpointBase } from "@/lib/endpoints";

/**
 * 读经插图「配图恰当 / 不恰当」的本机记录与全站隐藏清单（2026-12-25）。
 * - 只对我们自己生成的插图（gen:true）用；实拍、博物馆、考古图、路线图不走这里，仍是原来的「纠错」。
 * - 键 = 图编号|图片地址：图重画后地址变了就是一张新图，旧的票和隐藏都不带过来。
 * - 本机票：{ [键]: "ok" | "bad" }，同一设备同一张图只记一次；不进库。
 * - 全站隐藏清单：同步服务 GET /v1/illust-hidden，读者点「不恰当」后后台放回之前所有人都看不到。
 */
export type IllustVote = "ok" | "bad";

const VOTE_KEY = "askbible-illust-vote-v1";
const DEVICE_KEY = "askbible-illust-device-v1";
const HIDDEN_TTL_MS = 5 * 60 * 1000;

export const illustFeedbackKey = (illustId: string, img: string) => `${illustId}|${img}`;

/** 只有我们自己生成的图能点「不恰当」隐藏；其余一律走原来的纠错。组件和测试都用这一条判断 */
export function canRateIllustration(item: { gen?: boolean } | null | undefined): boolean {
  return item?.gen === true;
}

function readVotes(): Record<string, IllustVote> {
  if (typeof window === "undefined") return {};
  try {
    const v = JSON.parse(window.localStorage.getItem(VOTE_KEY) ?? "null") as unknown;
    return v && typeof v === "object" ? (v as Record<string, IllustVote>) : {};
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();
let version = 0;
function emit() {
  version += 1;
  listeners.forEach((l) => l());
}
/** 版本号 + 本机票原文：隐藏清单更新时版本号变，组件才会重画 */
function getSnapshot(): string {
  return `${version}:${typeof window === "undefined" ? "{}" : (window.localStorage.getItem(VOTE_KEY) ?? "{}")}`;
}
function parseSnapshot(raw: string): Record<string, IllustVote> {
  try {
    const v = JSON.parse(raw.slice(raw.indexOf(":") + 1)) as unknown;
    return v && typeof v === "object" ? (v as Record<string, IllustVote>) : {};
  } catch {
    return {};
  }
}

export function setIllustVote(key: string, vote: IllustVote | null) {
  try {
    const votes = readVotes();
    if (vote) votes[key] = vote;
    else delete votes[key];
    window.localStorage.setItem(VOTE_KEY, JSON.stringify(votes));
  } catch {
    /* 本机存不了：最多是刷新后又显示出来 */
  }
  emit();
}

export function getIllustVote(key: string): IllustVote | null {
  return readVotes()[key] ?? null;
}

/** 这台设备的随机编号：同步服务靠它认「同一台设备对同一张图只算一次」，不含任何个人信息 */
export function illustDeviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`).replace(/[^\w-]/g, "").slice(0, 40);
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

let hiddenCache: { at: number; keys: Set<string>; loading: Promise<void> | null } = { at: 0, keys: new Set(), loading: null };

function loadHidden(): Promise<void> {
  if (hiddenCache.loading) return hiddenCache.loading;
  if (Date.now() - hiddenCache.at < HIDDEN_TTL_MS) return Promise.resolve();
  const p = (async () => {
    try {
      const res = await fetch(`${endpointBase("api").replace(/\/+$/, "")}/v1/illust-hidden`, { headers: { Accept: "application/json" } });
      const data = (await res.json()) as { ok?: boolean; hidden?: unknown };
      if (data.ok && Array.isArray(data.hidden)) {
        hiddenCache = { ...hiddenCache, at: Date.now(), keys: new Set(data.hidden.filter((x): x is string => typeof x === "string")) };
        emit();
      }
    } catch {
      /* 取不到就当没有：不影响读经 */
    } finally {
      hiddenCache = { ...hiddenCache, loading: null };
    }
  })();
  hiddenCache = { ...hiddenCache, loading: p };
  return p;
}

/**
 * 这张生成图现在要不要收起：本机点过「不恰当」（own），或后台清单里有它（remote）。
 * 不是生成图（rateable=false）永远不收起。
 */
export function useIllustHidden(key: string, rateable: boolean): { hidden: boolean; own: boolean } {
  useEffect(() => {
    if (rateable) void loadHidden();
  }, [rateable]);
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getSnapshot,
    () => "0:{}",
  );
  if (!rateable) return { hidden: false, own: false };
  const votes = parseSnapshot(raw);
  const own = votes[key] === "bad";
  return { hidden: own || hiddenCache.keys.has(key), own };
}

export function useIllustVote(key: string): IllustVote | null {
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getSnapshot,
    () => "0:{}",
  );
  return parseSnapshot(raw)[key] ?? null;
}

const SENT_KEY = "askbible-illust-sent-v1";
export function illustReportSent(key: string): boolean {
  try {
    return Boolean((JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "{}") as Record<string, number>)[key]);
  } catch {
    return false;
  }
}
export function markIllustReportSent(key: string) {
  try {
    const sent = JSON.parse(window.localStorage.getItem(SENT_KEY) ?? "{}") as Record<string, number>;
    sent[key] = Date.now();
    window.localStorage.setItem(SENT_KEY, JSON.stringify(sent));
  } catch {
    /* 记不下来最多是下次再发一次，服务端同一设备同一张图只算一次 */
  }
}
