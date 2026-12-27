"use client";

import { lazy, Suspense } from "react";
import { useIsAdmin } from "@/components/auth/AskbibleUserProvider";

const DisputeFlagView = lazy(() => import("@/components/disputes/DisputeFlagView"));

/**
 * 管理员才看得到的红色「分歧」标，点开是话题、各家看法和依据经文（事项 242）。
 * 非管理员：什么都不渲染，界面文案、样式、标记数据都不下载。surface/key 对应 data/disputes.json 里的 marks。
 */
export function DisputeFlag({ surface, k }: { surface: string; k: string }) {
  const isAdmin = useIsAdmin();
  if (!isAdmin) return null;
  return (
    <Suspense fallback={null}>
      <DisputeFlagView surface={surface} k={k} />
    </Suspense>
  );
}
