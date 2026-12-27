"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  illustDeviceId,
  illustFeedbackKey,
  illustReportSent,
  markIllustReportSent,
  setIllustVote,
  useIllustVote,
} from "@/lib/read/illust-feedback";
import type { ContentCorrectionSubmitContext } from "@/lib/content-corrections/types";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";
import { PARCHMENT_CONTROL_SURFACE_CLASS } from "@/lib/shell/parchment-control-surface";

const MAX_MESSAGE_CHARS = 800;
/** 正在发的：同一张图同一时刻只发一次（开发模式下副作用会跑两遍） */
const sending = new Set<string>();

async function sendNotFitting(context: ContentCorrectionSubmitContext, locale: string, message: string): Promise<boolean> {
  const { submitContentCorrectionWeb } = await import("@/lib/content-corrections/submit-content-correction-web");
  /* 不恰当不再强迫选原因：统一记成「其他」；hide 让后台收到就先全站收起这张生成图 */
  const result = await submitContentCorrectionWeb({
    context,
    message,
    reason: "other",
    locale,
    hide: true,
    device: illustDeviceId(),
  });
  return result.ok;
}

/** 生成图图下「配图 恰当 不恰当」。只给我们生成的图用；其余图仍用原来的「纠错」（ContentCorrectionEntry） */
export function IllustRating({ context }: { context: ContentCorrectionSubmitContext }) {
  const { t } = useLocale();
  const key = illustFeedbackKey(context.illustId ?? "", context.illustImg ?? "");
  const vote = useIllustVote(key);
  return (
    <span className="read-illust-rate">
      <span>{t("contentCorrection.illustRate")}</span>
      {vote === "ok" ? (
        <span className="read-illust-rate-done" role="status">{t("contentCorrection.illustRecorded")}</span>
      ) : (
        <>
          {/* 恰当：只在本机记一票，不弹窗 */}
          <button type="button" className="read-illust-report" onClick={() => setIllustVote(key, "ok")}>
            {t("contentCorrection.illustOk")}
          </button>
          {/* 不恰当：马上收起，同步发后台（IllustHiddenNote 挂上后负责发） */}
          <button type="button" className="read-illust-report" onClick={() => setIllustVote(key, "bad")}>
            {t("contentCorrection.illustBad")}
          </button>
        </>
      )}
    </span>
  );
}

/**
 * 收起后原位显示的一行。own = 这位读者自己点的：自动把「不恰当」发给后台（没发出去下次打开再发），
 * 可补一句说明、可撤回；不是自己点的（后台已全站收起）只显示提示。
 */
export function IllustHiddenNote({ context, own }: { context: ContentCorrectionSubmitContext; own: boolean }) {
  const { locale, t } = useLocale();
  const key = illustFeedbackKey(context.illustId ?? "", context.illustImg ?? "");
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  useEffect(() => {
    if (!own || illustReportSent(key) || sending.has(key)) return;
    sending.add(key);
    void sendNotFitting(context, locale, "").then((ok) => {
      sending.delete(key);
      if (ok) markIllustReportSent(key);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 同一张图只在挂上时发一次
  }, [own, key]);

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    const ok = await sendNotFitting(context, locale, message.trim());
    if (ok) markIllustReportSent(key);
    setState(ok ? "sent" : "error");
  }

  return (
    <>
      <figcaption className="read-illust-cap">
        <span>{t(own ? "contentCorrection.illustHidden" : "contentCorrection.illustHiddenRemote")}</span>
        {own ? (
          <span className="read-illust-rate">
            <button type="button" className="read-illust-report" onClick={() => { setState("idle"); setOpen(true); }}>
              {t("contentCorrection.illustAddNote")}
            </button>
            <button type="button" className="read-illust-report" onClick={() => setIllustVote(key, null)}>
              {t("contentCorrection.illustUndo")}
            </button>
          </span>
        ) : null}
      </figcaption>
      {open
        ? createPortal(
            <div className={PARCHMENT_CONTROL_SURFACE_CLASS.modalBackdrop} role="presentation" onClick={(e) => e.stopPropagation()}>
              <button type="button" className={PARCHMENT_CONTROL_SURFACE_CLASS.modalDim} aria-label={t("contentCorrection.cancel")} onClick={() => setOpen(false)} />
              <div className={`${PARCHMENT_CONTROL_SURFACE_CLASS.sheet} mx-auto w-full max-w-lg px-4 py-4 sm:max-w-md`} role="dialog" aria-modal="true">
                <h2 className="text-center font-serif text-[17px] font-medium text-[var(--ab-c-bark-850)] dark:text-[var(--ab-c-cream-100)]">
                  {t("contentCorrection.illustTitle")}
                </h2>
                <p className="mt-2 text-center text-[13px] leading-relaxed text-ab-bark-850/[0.72] dark:text-ab-cream-100/[0.72]">
                  {t("contentCorrection.illustNoteIntro")}
                </p>
                {state === "sent" ? (
                  <>
                    <p className="mt-4 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-900 dark:text-emerald-100">
                      {t("contentCorrection.success")}
                    </p>
                    <button type="button" className={`${PARCHMENT_CONTROL_SURFACE_CLASS.btnPrimary} mt-4 w-full`} onClick={() => setOpen(false)}>
                      {t("contentCorrection.done")}
                    </button>
                  </>
                ) : (
                  <form className="mt-4 space-y-3" onSubmit={submitNote}>
                    <label className="block">
                      <span className={PARCHMENT_CONTROL_SURFACE_CLASS.label}>{t("contentCorrection.illustMessageLabel")}</span>
                      <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        maxLength={MAX_MESSAGE_CHARS}
                        rows={3}
                        placeholder={t("contentCorrection.illustPlaceholder")}
                        className={`${PARCHMENT_CONTROL_SURFACE_CLASS.field} resize-y leading-relaxed`}
                        disabled={state === "sending"}
                      />
                    </label>
                    {state === "error" ? (
                      <p className="rounded-lg border border-red-300/40 bg-red-500/10 px-3 py-2 text-[13px] text-red-900 dark:text-red-100">
                        {t("contentCorrection.errorNetwork")}
                      </p>
                    ) : null}
                    <div className="flex gap-2 pt-1">
                      <button type="button" className={`${PARCHMENT_CONTROL_SURFACE_CLASS.btn} flex-1`} onClick={() => setOpen(false)} disabled={state === "sending"}>
                        {t("contentCorrection.cancel")}
                      </button>
                      <button type="submit" className={`${PARCHMENT_CONTROL_SURFACE_CLASS.btnPrimary} flex-1`} disabled={state === "sending"}>
                        {state === "sending" ? t("contentCorrection.submitting") : t("contentCorrection.submit")}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>,
            getAppShellPortalRoot(),
          )
        : null}
    </>
  );
}
