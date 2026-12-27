const CONTENT_CORRECTION_SCOPES = [
  "explore_article",
  "info_edition",
  "guide_edition",
  "read_illustration",
] as const;

/** 插图纠错一点即选的原因（和同步服务 illust-reviews.js 的 ILLUST_REASONS 一致） */
export const ILLUST_CORRECTION_REASONS = ["scripture", "drawing", "era", "other"] as const;
export type IllustCorrectionReason = (typeof ILLUST_CORRECTION_REASONS)[number];

type ContentCorrectionScope = (typeof CONTENT_CORRECTION_SCOPES)[number];

/** 用户端提报时附带的定位信息（Web / App 共用） */
export type ContentCorrectionSubmitContext = {
  scope: ContentCorrectionScope;
  articleSlug?: string;
  articleTitle?: string;
  bookId?: string;
  chapter?: number;
  roleId?: string | null;
  roleLabel?: string | null;
  publishedAt?: string | null;
  /** 读经插图：图的编号、当时看到的那张图、图名 */
  illustId?: string;
  illustImg?: string;
  illustTitle?: string;
};
