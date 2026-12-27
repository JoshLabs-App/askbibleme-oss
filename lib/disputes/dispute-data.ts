/**
 * 事项 242：内容里「有分歧」处的标记，只给管理员看。
 * 数据在 data/disputes.json，用动态 import 单独成块，只有管理员打开页面时才下载；
 * 普通用户的页面、首屏脚本里都不含任何标记文字。清单见 docs/theology-disputes.md。
 */
export type DisputeTopic = { id: string; name: string; views: string[]; scripture: string[] };
export type DisputeMark = { id: string; surface: string; key: string; topics: string[]; note: string; excerpt: string };
export type DisputeData = { topics: DisputeTopic[]; marks: DisputeMark[] };

let pending: Promise<DisputeData> | null = null;

export function loadDisputeData(): Promise<DisputeData> {
  pending ??= import("@/data/disputes.json").then((m) => (m.default ?? m) as unknown as DisputeData);
  return pending;
}

export type DisputeHit = { mark: DisputeMark; topics: DisputeTopic[] };

export function marksFor(data: DisputeData | null, surface: string, key: string): DisputeHit | null {
  if (!data) return null;
  const mark = data.marks.find((m) => m.surface === surface && m.key === key);
  if (!mark) return null;
  const topics = mark.topics.map((id) => data.topics.find((t) => t.id === id)).filter((t): t is DisputeTopic => Boolean(t));
  return topics.length ? { mark, topics } : null;
}
