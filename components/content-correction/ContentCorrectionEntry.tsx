"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useAskbibleUser } from "@/components/auth/AskbibleUserProvider";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  ILLUST_CORRECTION_REASONS,
  type ContentCorrectionSubmitContext,
  type IllustCorrectionReason,
} from "@/lib/content-corrections/types";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";
import { PARCHMENT_CONTROL_SURFACE_CLASS } from "@/lib/shell/parchment-control-surface";

const MAX_MESSAGE_CHARS = 800;
const fieldClassName = PARCHMENT_CONTROL_SURFACE_CLASS.field;

type Props = {
  context: ContentCorrectionSubmitContext;
  /** explore 文章区 / 读后讲解·发现版 / 读经插图图注 */
  tone?: "explore" | "edition" | "illustration";
};

type SubmitState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "error"; message: string }
  | { kind: "success"; id: string };

export function ContentCorrectionEntry({ context, tone = "explore" }: Props) {
  const { user } = useAskbibleUser();
  const { locale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const illust = context.scope === "read_illustration";
  const [reason, setReason] = useState<IllustCorrectionReason | null>(null);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(user?.email ?? "");
  const [state, setState] = useState<SubmitState>({ kind: "idle" });

  const remain = Math.max(0, MAX_MESSAGE_CHARS - message.length);

  const contextHint = useMemo(() => {
    if (context.scope === "explore_article") {
      return context.articleTitle || context.articleSlug || "";
    }
    if (context.scope === "read_illustration") {
      return "";
    }
    const edition =
      context.scope === "guide_edition"
        ? t("pages.read.postReadingEditionGuideTag")
        : t("pages.read.postReadingEditionInfoTag");
    const loc =
      context.bookId && context.chapter != null ? `${context.bookId} ${context.chapter}` : "";
    return [edition, loc].filter(Boolean).join(" · ");
  }, [context, t]);

  function closeSheet() {
    setOpen(false);
    if (state.kind === "success") {
      setMessage("");
      setReason(null);
      setEmail(user?.email ?? "");
      setState({ kind: "idle" });
    }
  }

  function openSheet() {
    setState({ kind: "idle" });
    setOpen(true);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state.kind === "submitting") return;
    if (!message.trim() && !reason) {
      setState({ kind: "error", message: t(illust ? "contentCorrection.errorIllustEmpty" : "contentCorrection.errorEmpty") });
      return;
    }
    setState({ kind: "submitting" });
    try {
      const { submitContentCorrectionWeb } = await import(
        "@/lib/content-corrections/submit-content-correction-web"
      );
      const result = await submitContentCorrectionWeb({
        context,
        message: message.trim(),
        reason: reason ?? undefined,
        email: illust ? undefined : email.trim() || undefined,
        locale,
      });
      if (!result.ok) {
        setState({
          kind: "error",
          message: result.error || t("contentCorrection.errorSubmit"),
        });
        return;
      }
      setState({ kind: "success", id: result.id });
    } catch {
      setState({ kind: "error", message: t("contentCorrection.errorNetwork") });
    }
  }

  const linkClassName =
    tone === "illustration"
      ? "read-illust-report"
      : tone === "edition"
        ? "read-chapter-content-correction-link"
        : "explore-content-correction-link";

  return (
    <>
      <button type="button" className={linkClassName} onClick={openSheet}>
        {t(illust ? "contentCorrection.illustLink" : "contentCorrection.link")}
      </button>

      {open ? createPortal(
        <div
          className={PARCHMENT_CONTROL_SURFACE_CLASS.modalBackdrop}
          role="presentation"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className={PARCHMENT_CONTROL_SURFACE_CLASS.modalDim}
            aria-label={t("contentCorrection.cancel")}
            onClick={state.kind === "submitting" ? undefined : closeSheet}
            disabled={state.kind === "submitting"}
          />
          <div
            className={`${PARCHMENT_CONTROL_SURFACE_CLASS.sheet} mx-auto w-full max-w-lg px-4 py-4 sm:max-w-md`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="content-correction-title"
          >
            <h2
              id="content-correction-title"
              className="text-center font-serif text-[17px] font-medium text-[var(--ab-c-bark-850)] dark:text-[var(--ab-c-cream-100)]"
            >
              {t(illust ? "contentCorrection.illustTitle" : "contentCorrection.sheetTitle")}
            </h2>
            <p className="mt-2 text-center text-[13px] leading-relaxed text-ab-bark-850/[0.72] dark:text-ab-cream-100/[0.72]">
              {t(illust ? "contentCorrection.illustIntro" : "contentCorrection.sheetIntro")}
            </p>
            {contextHint ? (
              <p className="mt-2 text-center text-[12px] text-ab-umber-700/[0.55] dark:text-ab-cream-100/[0.5]">
                {contextHint}
              </p>
            ) : null}

            {state.kind === "success" ? (
              <p className="mt-4 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-900 dark:text-emerald-100">
                {t("contentCorrection.success")}
              </p>
            ) : (
              <form className="mt-4 space-y-3" onSubmit={onSubmit}>
                {illust ? (
                  <div className="content-correction-reasons" role="group" aria-label={t("contentCorrection.illustTitle")}>
                    {ILLUST_CORRECTION_REASONS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={reason === r ? PARCHMENT_CONTROL_SURFACE_CLASS.btnPrimary : PARCHMENT_CONTROL_SURFACE_CLASS.btn}
                        aria-pressed={reason === r}
                        onClick={() => setReason(reason === r ? null : r)}
                        disabled={state.kind === "submitting"}
                      >
                        {t(`contentCorrection.illustReason.${r}`)}
                      </button>
                    ))}
                  </div>
                ) : null}
                <label className="block">
                  <span className={PARCHMENT_CONTROL_SURFACE_CLASS.label}>
                    {t(illust ? "contentCorrection.illustMessageLabel" : "contentCorrection.messageLabel")}
                  </span>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={MAX_MESSAGE_CHARS}
                    required={!illust}
                    rows={illust ? 3 : 5}
                    placeholder={t(illust ? "contentCorrection.illustPlaceholder" : "contentCorrection.messagePlaceholder")}
                    className={`${fieldClassName} resize-y leading-relaxed`}
                    disabled={state.kind === "submitting"}
                  />
                  <p className="mt-1 text-right text-[11px] text-ab-umber-700/[0.55]">
                    {t("contentCorrection.remainingChars", { count: String(remain) })}
                  </p>
                </label>

                {illust ? null : (
                  <label className="block">
                    <span className={PARCHMENT_CONTROL_SURFACE_CLASS.label}>
                      {t("contentCorrection.emailLabel")}
                    </span>
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t("contentCorrection.emailPlaceholder")}
                      className={fieldClassName}
                      disabled={state.kind === "submitting"}
                    />
                  </label>
                )}

                {state.kind === "error" ? (
                  <p className="rounded-lg border border-red-300/40 bg-red-500/10 px-3 py-2 text-[13px] text-red-900 dark:text-red-100">
                    {state.message}
                  </p>
                ) : null}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    className={`${PARCHMENT_CONTROL_SURFACE_CLASS.btn} flex-1`}
                    onClick={closeSheet}
                    disabled={state.kind === "submitting"}
                  >
                    {t("contentCorrection.cancel")}
                  </button>
                  <button
                    type="submit"
                    className={`${PARCHMENT_CONTROL_SURFACE_CLASS.btnPrimary} flex-1`}
                    disabled={state.kind === "submitting"}
                  >
                    {state.kind === "submitting"
                      ? t("contentCorrection.submitting")
                      : t("contentCorrection.submit")}
                  </button>
                </div>
              </form>
            )}

            {state.kind === "success" ? (
              <button
                type="button"
                className={`${PARCHMENT_CONTROL_SURFACE_CLASS.btnPrimary} mt-4 w-full`}
                onClick={closeSheet}
              >
                {t("contentCorrection.done")}
              </button>
            ) : null}
          </div>
        </div>,
        getAppShellPortalRoot(),
      ) : null}
    </>
  );
}
