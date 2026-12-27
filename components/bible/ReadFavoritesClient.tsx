"use client";

import { AchievementLevelCard } from "@/components/achievements/AchievementLevelCard";
import { ReadRecentChapters } from "@/components/bible/ReadRecentChapters";
import { UnifiedNotesSection } from "@/components/bible/UnifiedNotesSection";
import { PrayerFavoritesSection } from "@/components/prayer/PrayerFavoritesSection";

/** 收藏页：读经统计 → 最近阅读 → 祷告收藏（本机）→ 摘录与印记。前两块原在探索页顶部（D-531） */
export function ReadFavoritesClient() {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-28 pt-5 sm:px-6">
      <AchievementLevelCard />
      <ReadRecentChapters />
      <PrayerFavoritesSection />
      <UnifiedNotesSection />
    </div>
  );
}
