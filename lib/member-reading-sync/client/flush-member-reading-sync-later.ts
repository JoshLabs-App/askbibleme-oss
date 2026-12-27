/**
 * 通知读经同步「有改动」。同步代码约 70KB，只在真有改动时才下载，
 * 读经计划这类全站都引用的小模块不要静态引用它（会把它拖进首页首包）。
 */
export function flushMemberReadingSyncWebLater(reason: string): void {
  void import("@/lib/member-reading-sync/client/run-member-reading-sync-web")
    .then((m) => m.flushMemberReadingSyncWebNow(reason))
    .catch(() => {});
}
