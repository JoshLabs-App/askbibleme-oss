import { useEffect } from "react";

/** 祷告页 / 收藏页打开时同步一次；同步代码按需下载，没登录什么也不做 */
export function usePrayerSyncOnOpen(): void {
  useEffect(() => {
    void import("./prayer-sync").then((m) => m.syncPrayerOnOpen()).catch(() => {});
  }, []);
}
