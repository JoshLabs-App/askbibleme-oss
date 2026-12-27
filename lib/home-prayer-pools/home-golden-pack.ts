/**
 * 首页金句的取数（D-515）：
 * 1. 最热门的几十条随程序一起到（`home-golden-starter.json`），首次打开、没网都有第一句；
 * 2. 其余整包一次下完（每种语言压缩后约 208KB），存进本机 IndexedDB，之后打开直接读本机；
 * 3. 经文没改（指纹不变）就不重下，发新版也不重下；改了才换新包，没网时先用旧包。
 */
import type { AppLocale } from "@/lib/i18n/config";
import starter from "@/lib/generated/home-golden-starter.json";
import { HOME_GOLDEN_POOL_SCOPE_ID, HOME_PRAYER_POOL_PUBLIC_BASE } from "@/lib/home-prayer-pools/constants";

/** [经文键, 引用次数, 出处, 正文（换行分隔）] */
export type HomeGoldenPackVerse = [key: string, weight: number, ref: string, text: string];
type StoredPack = { hash: string; verses: HomeGoldenPackVerse[] };

const DB_NAME = "askbible-home-golden-v1";
const STORE = "packs";

export function homeGoldenStarterVerses(locale: AppLocale): HomeGoldenPackVerse[] {
  return starter.packs[locale] as HomeGoldenPackVerse[];
}

function homeGoldenPackUrl(locale: AppLocale): string {
  return `${HOME_PRAYER_POOL_PUBLIC_BASE}/${HOME_GOLDEN_POOL_SCOPE_ID}/pack-${locale}.json?v=${starter.hash}`;
}

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.transaction!.oncomplete = () => db.close();
    };
  });
}

/** 本机存储不可用（隐私模式等）只是少了缓存，不影响显示。 */
async function readStored(locale: AppLocale): Promise<StoredPack | null> {
  try {
    const row = await withStore<StoredPack | undefined>("readonly", (s) => s.get(locale));
    return row?.verses?.length ? row : null;
  } catch {
    return null;
  }
}

async function download(locale: AppLocale): Promise<HomeGoldenPackVerse[]> {
  const res = await fetch(homeGoldenPackUrl(locale));
  if (!res.ok) throw new Error(`home golden pack ${res.status}`);
  const { verses } = (await res.json()) as { verses: HomeGoldenPackVerse[] };
  void withStore("readwrite", (s) => s.put({ hash: starter.hash, verses }, locale)).catch(() => undefined);
  return verses;
}

const inFlight = new Map<AppLocale, Promise<HomeGoldenPackVerse[] | null>>();

/** 正在下载（本机没有现成的）的语言：后来的调用者也要知道得等网络。 */
const downloading = new Set<AppLocale>();

/** 一种语言的整包金句；本机没有、网络也取不到时返回 null，下次调用会重试。 */
export function loadHomeGoldenPack(locale: AppLocale, onNeedDownload?: () => void): Promise<HomeGoldenPackVerse[] | null> {
  let task = inFlight.get(locale);
  if (task && downloading.has(locale)) onNeedDownload?.();
  if (!task) {
    task = (async () => {
      const stored = await readStored(locale);
      if (stored?.hash === starter.hash) return stored.verses;
      downloading.add(locale);
      onNeedDownload?.();
      return download(locale)
        .catch(() => stored?.verses ?? null)
        .finally(() => downloading.delete(locale));
    })();
    inFlight.set(locale, task);
    void task.then((verses) => {
      if (!verses) inFlight.delete(locale);
    });
  }
  return task;
}
