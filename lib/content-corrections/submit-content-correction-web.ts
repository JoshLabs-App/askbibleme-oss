"use client";

import type { ContentCorrectionSubmitContext, IllustCorrectionReason } from "@/lib/content-corrections/types";
import { endpointBase } from "@/lib/endpoints";

const MAX_MESSAGE_CHARS = 800;

type SubmitContentCorrectionWebResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

export async function submitContentCorrectionWeb(input: {
  context: ContentCorrectionSubmitContext;
  message: string;
  reason?: IllustCorrectionReason;
  email?: string;
  locale: string;
  /** 读经插图「不恰当」：只对我们生成的图，后台收到就全站暂时隐藏 */
  hide?: boolean;
  /** 这台设备的随机编号，服务端用来认「同一台设备对同一张图只算一次」 */
  device?: string;
}): Promise<SubmitContentCorrectionWebResult> {
  const message = input.message.trim();
  if (!message && !input.reason) return { ok: false, error: "empty" };
  if (message.length > MAX_MESSAGE_CHARS) return { ok: false, error: "too_long" };

  const { context } = input;
  try {
    const base = endpointBase("api").replace(/\/+$/, "");
    const res = await fetch(`${base}/v1/corrections`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        scope: context.scope,
        message,
        email: input.email?.trim() || null,
        locale: input.locale,
        article_slug: context.articleSlug ?? null,
        article_title: context.articleTitle ?? null,
        book_id: context.bookId ?? null,
        chapter: typeof context.chapter === "number" ? context.chapter : null,
        role_id: context.roleId ?? null,
        role_label: context.roleLabel ?? null,
        published_at: context.publishedAt ?? null,
        illust_id: context.illustId ?? null,
        illust_img: context.illustImg ?? null,
        illust_title: context.illustTitle ?? null,
        reason: input.reason ?? null,
        platform: "web",
        hide: input.hide === true ? true : undefined,
        device: input.device || undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string };
    if (!res.ok || !data.ok || !data.id) {
      return { ok: false, error: data.error || "submit_failed" };
    }
    return { ok: true, id: data.id };
  } catch {
    return { ok: false, error: "submit_failed" };
  }
}
