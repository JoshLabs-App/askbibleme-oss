"use client";

import { readStoredAskbibleWebSession } from "@/lib/askbible-web-auth-client";
import type { IllustCorrectionReason } from "@/lib/content-corrections/types";
import { endpointBase } from "@/lib/endpoints";

export type IllustReviewVerdict = "keep" | "redraw" | "drop";

export type IllustReviewItem = {
  key: string;
  illustId: string;
  img: string;
  title: string;
  bookId: string | null;
  chapter: number | null;
  count: number;
  /** 不同设备/来源的点击数 */
  sources?: number;
  /** 读者点了「不恰当」，全站暂时撤下，等管理员放回或重画 */
  hidden?: boolean;
  reasons: Partial<Record<IllustCorrectionReason, number>>;
  messages: string[];
  ai: { suggest: IllustReviewVerdict; reason: string; fix?: string; at: number } | null;
  verdict: IllustReviewVerdict | null;
  applied: string | null;
};

async function call(path: string, body?: unknown): Promise<{ ok?: boolean; items?: IllustReviewItem[] }> {
  const token = readStoredAskbibleWebSession()?.sessionToken;
  if (!token) return { ok: false };
  try {
    const res = await fetch(`${endpointBase("api").replace(/\/+$/, "")}/v1/illust-reviews${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
    });
    return (await res.json()) as { ok?: boolean; items?: IllustReviewItem[] };
  } catch {
    return { ok: false };
  }
}

/** 取不到返回 null（没网或没权限） */
export async function loadIllustReviews(): Promise<IllustReviewItem[] | null> {
  const data = await call("");
  return data.ok ? (data.items ?? []) : null;
}

export async function decideIllustReview(key: string, verdict: IllustReviewVerdict): Promise<boolean> {
  return Boolean((await call("/decide", { key, verdict })).ok);
}
