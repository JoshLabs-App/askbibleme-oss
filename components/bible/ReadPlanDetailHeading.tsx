"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";

const BACK_LINK_CLASS =
  "inline-flex min-h-[40px] items-center gap-1 rounded-full pr-2 text-[15px] font-semibold text-[var(--ab-accent-ink)] no-underline";

/**
 * 读经计划详情页顶部：返回链接 + 标题 / 副标题 / 简介（各计划详情页同一份，准则 A+）。
 * `children` 放在标题区内、简介之后（启用按钮、说明等）。
 */
export function ReadPlanDetailHeading({
  title,
  subtitle,
  blurb,
  children,
}: {
  title: string;
  subtitle?: string;
  blurb?: string;
  children?: ReactNode;
}) {
  const { t, locale } = useLocale();
  const subLang = locale === "en" ? "zh-CN" : "en";
  return (
    <>
      <nav className="flex items-center gap-1">
        <Link href="/read/plans" className={BACK_LINK_CLASS}>
          <span aria-hidden className="text-[22px] leading-none">‹</span>
          {t("pages.read.planDetailBackPlans")}
        </Link>
      </nav>

      <header className="mt-1">
        <h1 className="ab-page-title">{title}</h1>
        {subtitle ? (
          <p className="mt-1 text-pretty text-[14px] text-[var(--ab-ink-tertiary)]" lang={subLang}>
            {subtitle}
          </p>
        ) : null}
        {blurb ? (
          <p className="mt-3 text-pretty text-[15px] leading-relaxed text-[var(--ab-ink-secondary)]">{blurb}</p>
        ) : null}
        {children}
      </header>
    </>
  );
}
