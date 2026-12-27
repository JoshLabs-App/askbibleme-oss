"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  decideIllustReview,
  loadIllustReviews,
  type IllustReviewItem,
  type IllustReviewVerdict,
} from "@/lib/content-corrections/illust-reviews-web";
import type { IllustCorrectionReason } from "@/lib/content-corrections/types";
import { PARCHMENT_CONTROL_SURFACE_CLASS } from "@/lib/shell/parchment-control-surface";

const VERDICT_LABEL: Record<IllustReviewVerdict, string> = { redraw: "重画", drop: "下架", keep: "放回" };

function statusText(item: IllustReviewItem): string {
  if (item.applied === "manual") return `已定「${VERDICT_LABEL[item.verdict!]}」，这张不在自动出图范围，等人工处理`;
  if (item.applied) return `已定「${VERDICT_LABEL[item.verdict!]}」，已排进出图流水线`;
  return `已定「${VERDICT_LABEL[item.verdict!]}」，等流水线接手`;
}

/** 读者报错的插图，管理员在这里定：重画 / 下架 / 保留。只有管理员账号会渲染，所以只写中文 */
export function IllustReviewPanel() {
  const { t } = useLocale();
  const [items, setItems] = useState<IllustReviewItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadIllustReviews().then((list) => {
      if (!alive) return;
      setFailed(list === null);
      setItems(list ?? []);
    });
    return () => {
      alive = false;
    };
  }, []);

  async function decide(item: IllustReviewItem, verdict: IllustReviewVerdict) {
    setBusy(item.key);
    const ok = await decideIllustReview(item.key, verdict);
    setBusy(null);
    setFailed(!ok);
    if (!ok) return;
    setItems((list) =>
      (list ?? []).flatMap((x) => (x.key !== item.key ? [x] : verdict === "keep" ? [] : [{ ...x, verdict, applied: null }])),
    );
  }

  if (!items) return null;
  const waiting = items.filter((x) => !x.verdict).length;
  return (
    <section className="illust-review" aria-label="插图纠错审核" data-testid="illust-review">
      <h2 className="illust-review-title">{`插图纠错审核 · ${waiting} 张待定`}</h2>
      {failed ? <p className="illust-review-line">没连上服务器，请稍后再试。</p> : null}
      {!failed && !items.length ? <p className="illust-review-line">目前没有读者报错的插图。</p> : null}
      {items.map((item) => (
        <article key={item.key} className="illust-review-card">
          {item.img ? <img src={item.img} alt={item.title} loading="lazy" /> : null}
          <h3 className="illust-review-name">{[item.title, item.bookId ? `${item.bookId} ${item.chapter ?? ""}` : ""].filter(Boolean).join(" · ")}</h3>
          <p className="illust-review-line">
            {`${item.hidden ? "已全站隐藏 · " : ""}${item.sources ?? item.count} 个来源、共 ${item.count} 次：${
              Object.entries(item.reasons)
                .map(([r, n]) => `${t(`contentCorrection.illustReason.${r as IllustCorrectionReason}`)} ${n}`)
                .join("、") || "只写了说明"
            }`}
          </p>
          {item.messages.map((m, i) => (
            <p key={i} className="illust-review-line">{`「${m}」`}</p>
          ))}
          {item.ai || !item.verdict ? (
            <p className="illust-review-line illust-review-ai">
              {item.ai ? `初审建议${VERDICT_LABEL[item.ai.suggest]}（仅供参考）：${item.ai.reason}` : "初审还没跑到，电脑开着时约半小时内会有"}
            </p>
          ) : null}
          {item.ai?.fix ? <p className="illust-review-line">{`重画时会改成：${item.ai.fix}`}</p> : null}
          {item.verdict ? (
            <p className="illust-review-line">{statusText(item)}</p>
          ) : (
            <div className="illust-review-actions">
              {(["redraw", "drop", "keep"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={item.ai?.suggest === v ? PARCHMENT_CONTROL_SURFACE_CLASS.btnPrimary : PARCHMENT_CONTROL_SURFACE_CLASS.btn}
                  disabled={busy === item.key}
                  onClick={() => void decide(item, v)}
                >
                  {VERDICT_LABEL[v]}
                </button>
              ))}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
