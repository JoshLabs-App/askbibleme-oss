"use client";

import { useCallback, useEffect, useState } from "react";
import {
  authBodyClass,
  authInputClass,
  authLabelClass,
  authLinkClass,
  authSubmitClass,
  authTitleClass,
} from "@/components/auth/authFormSurface";
import { useAskbibleUser } from "@/components/auth/AskbibleUserProvider";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { callNativeBridgeMethod, isNativeAppShellRuntime } from "@/lib/auth/native-shell-auth";
import {
  beginPendingEmailLogin,
  clearPendingEmailLogin,
  readPendingEmailLogin,
  resumePendingEmailLogin,
  subscribePendingEmailLogin,
} from "@/components/auth/pending-email-login";

/**
 * 邮箱点击配对数字登录表单（单一来源）：整页登录 `LoginPage` 与探索页就地展开共用这一份（JOSHUA 2026-12-10
 * 「点登录也是简单展开一个输入邮箱的地方，不要全页」）。登录成功后调 onSuccess。
 */
export function EmailLoginForm({ onSuccess }: { onSuccess: () => void }) {
  const { locale, t } = useLocale();
  const { refresh } = useAskbibleUser();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  // 重载或重开窗口时接着上一次还没确认的登录
  const [resumed] = useState(() => (typeof window === "undefined" ? null : readPendingEmailLogin()));
  const [sentEmail, setSentEmail] = useState<string | null>(resumed?.email ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [link, setLink] = useState<{ pick: number } | null>(resumed);
  // 这次发信是否只走确认登录（有配对数字 = 邮件里没有验证码）；链接过期后也不露输入框
  const [linkOnly, setLinkOnly] = useState(Boolean(resumed));
  // 轮询因连不上服务器而停下（连续多次网络失败）：这时给「重试」，原生壳内还给「更新并重试」
  const [pollStalled, setPollStalled] = useState(false);
  const [updating, setUpdating] = useState(false);
  const validCode = /^\d{6}$/.test(code.trim());

  const onSendOtp = useCallback(
    async (targetEmail?: string) => {
      const address = (targetEmail ?? email).trim();
      if (!address) return;
      setError(null);
      setPending(true);
      try {
        const { signInAskbibleWebWithOtp } = await import("@/lib/askbible-web-auth-client");
        const result = await signInAskbibleWebWithOtp(address, locale);
        if (!result.ok) {
          if (result.status === 429) {
            setError(t("auth.errorOtpRateLimit"));
          } else if (result.error === "invalid_email") {
            setError(t("auth.errorInvalidEmail"));
          } else {
            setError(result.error || t("auth.errorNetwork"));
          }
          return;
        }
        setSentEmail(address);
        setCode("");
        const hasLink = Boolean(result.pendingId) && typeof result.pick === "number";
        setLinkOnly(hasLink);
        if (hasLink) beginPendingEmailLogin({ pendingId: result.pendingId!, pick: result.pick!, email: address });
        else clearPendingEmailLogin();
        setLink(hasLink ? { pick: result.pick! } : null);
      } catch {
        setError(t("auth.errorNetwork"));
      } finally {
        setPending(false);
      }
    },
    [email, locale, t],
  );

  // 等确认由页面级守望负责（components/auth/pending-email-login），这里只跟着结果变界面
  const waiting = Boolean(link);
  useEffect(() => {
    if (!waiting) return;
    return subscribePendingEmailLogin((event) => {
      if (event === "waiting") {
        setPollStalled(false);
        return;
      }
      setPollStalled(event === "stalled");
      if (event === "stalled") return;
      setLink(null);
      if (event === "expired") setError(t("auth.linkExpired"));
      else void refresh().then(onSuccess);
    });
  }, [waiting, refresh, onSuccess, t]);

  // 马上再问一次（同一个 pendingId，用户不用重新去邮件里点一次）
  const retryPolling = useCallback(() => {
    setPollStalled(false);
    resumePendingEmailLogin();
  }, []);

  /**
   * 原生壳内「更新并重试」：拉最新内容并换上，再重新加载页面。
   * App 内容太旧时登录会连不上服务器（安卓旧包曾因 CORS 请求发不出去），
   * 更新内容是唯一能解开卡住的办法，所以这里直接给一条路而不是让用户干等。
   */
  const updateAndRetry = useCallback(async () => {
    setUpdating(true);
    try {
      const res = await callNativeBridgeMethod<{
        hasUpdate?: boolean;
        readyToSwap?: boolean;
        pendingBundleId?: string | null;
        bundleId?: string;
      }>("pack.checkNow");
      const hasUpdate = Boolean(res?.hasUpdate || res?.readyToSwap || res?.pendingBundleId);
      if (!res || !hasUpdate) {
        // 没有可更新的内容（或不是原生壳）：回到继续等邮件确认
        retryPolling();
        return;
      }
      await callNativeBridgeMethod("pack.commitSwap");
      window.setTimeout(() => window.location.reload(), 300);
    } catch {
      retryPolling();
    } finally {
      setUpdating(false);
    }
  }, [retryPolling]);

  const onVerifyOtp = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!sentEmail || !validCode) return;
      setError(null);
      setPending(true);
      try {
        const { verifyAskbibleWebOtp } = await import("@/lib/askbible-web-auth-client");
        const result = await verifyAskbibleWebOtp({
          email: sentEmail,
          token: code.trim(),
          locale,
        });
        if (!result.ok) {
          if (result.status === 429) {
            setError(t("auth.errorVerifyRateLimit"));
          } else {
            setError(t("auth.errorOtpInvalid"));
          }
          return;
        }
        await refresh();
        onSuccess();
      } catch {
        setError(t("auth.errorNetwork"));
      } finally {
        setPending(false);
      }
    },
    [code, locale, onSuccess, refresh, sentEmail, t, validCode],
  );

  return sentEmail ? (
      <form className="flex flex-col gap-4" onSubmit={onVerifyOtp}>
        <div className="rounded-lg bg-ab-bark-850/[0.04] p-3 text-center dark:bg-stone-50/5">
          <p className="text-[13px] text-ab-bark-850/80 dark:text-stone-50/80">
            {t("auth.otpSent", { email: sentEmail })}
          </p>
          {link ? (
            <div className="mt-3" data-testid="email-link-pick">
              <p className={`${authTitleClass} !text-[44px] !font-bold leading-none`}>{link.pick}</p>
              <p className={`mt-2 ${authBodyClass} !text-[13px]`}>{t("auth.linkPick")}</p>
            </div>
          ) : null}
        </div>
        {/* 只走「确认登录」，不再有验证码（JOSHUA 2026-12-02 O-58）；服务端没给配对数字时（仅商店审核演示账号）才露输入框 */}
        {linkOnly ? null : (
        <label className="flex flex-col gap-1.5">
          <span className={authLabelClass}>{t("auth.otpInputLabel")}</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            className={authInputClass}
            disabled={pending}
            required
          />
        </label>
        )}
        {error || pollStalled ? (
          <p className="text-center text-[13px] text-red-700/90 dark:text-red-300/95" role="alert">
            {error || t("auth.pollUnreachable")}
          </p>
        ) : null}
        {pollStalled ? (
          <div className="flex items-center justify-center gap-3">
            {isNativeAppShellRuntime() ? (
              <button
                type="button"
                disabled={updating}
                onClick={() => void updateAndRetry()}
                className={authLinkClass}
              >
                {updating ? t("auth.updatingContent") : t("auth.updateAndRetry")}
              </button>
            ) : (
              <button type="button" onClick={retryPolling} className={authLinkClass}>
                {t("auth.retryPolling")}
              </button>
            )}
          </div>
        ) : null}
        {linkOnly ? null : (
          <button type="submit" disabled={pending || !validCode} className={authSubmitClass}>
            {pending ? t("auth.verifyingOtp") : t("auth.verifyAndLogin")}
          </button>
        )}
        <div className="flex items-center justify-center gap-4 text-[13px]">
          <button
            type="button"
            disabled={pending}
            onClick={() => void onSendOtp(sentEmail)}
            className={authLinkClass}
          >
            {t("auth.resendOtp")}
          </button>
          <span className="text-ab-bark-850/[0.25] dark:text-stone-50/25">·</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              clearPendingEmailLogin();
              setSentEmail(null);
              setLink(null);
              setCode("");
              setError(null);
            }}
            className={authLinkClass}
          >
            {t("auth.changeEmail")}
          </button>
        </div>
      </form>
    ) : (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void onSendOtp();
        }}
      >
        <p className={`${authBodyClass} !text-[13px]`}>{t("auth.linkIntro")}</p>
        <label className="flex flex-col gap-1.5">
          <span className={authLabelClass}>{t("auth.email")}</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={authInputClass}
            disabled={pending}
            required
          />
        </label>
        {error ? (
          <p className="text-center text-[13px] text-red-700/90 dark:text-red-300/95" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={pending || !email.trim()} className={authSubmitClass}>
          {pending ? t("auth.sendingOtp") : t("auth.sendOtp")}
        </button>
      </form>
    );
}
