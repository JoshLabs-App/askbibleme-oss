"use client";

import { ContentCorrectionEntry } from "@/components/content-correction/ContentCorrectionEntry";
import { IllustRating } from "@/components/content-correction/IllustRating";
import type { ReactNode } from "react";
import type { ContentCorrectionSubmitContext } from "@/lib/content-corrections/types";

type Text = (s: string) => string;

/**
 * 段间插图、路线图共用的图注（2026-12-25 改）：
 * - 我们自己生成的图（rateable）：一句「画的是什么」+「配图 恰当 不恰当」。点不恰当先收起、后台复核（见 IllustRating）。
 * - 路线图：一句简介 + 原来的「纠错」，不隐藏。
 * - 博物馆图、实拍、考古图、模型传 detail：详细图注 + 原来的「纠错」，不隐藏。
 */
export function ReadIllustrationCaption({
  zh,
  report,
  detail,
  brief,
  rateable = false,
}: {
  zh: Text;
  report: Omit<ContentCorrectionSubmitContext, "scope">;
  /** 函数形式：拿到「纠错」入口，自己决定放哪（连续图注把它放在出处同一行） */
  detail?: ReactNode | ((action: ReactNode) => ReactNode);
  brief?: string;
  rateable?: boolean;
}) {
  const context: ContentCorrectionSubmitContext = { scope: "read_illustration", ...report };
  if (detail) {
    const action = <ContentCorrectionEntry context={context} tone="illustration" />;
    return (
      <figcaption className="read-illust-cap read-illust-cap--detail">
        {typeof detail === "function" ? detail(action) : (
          <>
            {detail}
            {action}
          </>
        )}
      </figcaption>
    );
  }
  return (
    <figcaption className="read-illust-cap">
      {brief ? <span className="read-illust-brief">{zh(brief)}</span> : null}
      {rateable ? <IllustRating context={context} /> : <ContentCorrectionEntry context={context} tone="illustration" />}
    </figcaption>
  );
}
