/**
 * 博物馆「去地图看」的转交（D-526）：整页博物馆把要看的现场放这里，切到地图页后由 KandaoMapStage 发给「看到」，收到回执才清掉。
 * 现场内容由「看到」自己生成、自己解读，这里原样转交。
 */
export type KandaoMapFocus = { id: number; focus?: unknown; landmarkId?: string };

let pending: KandaoMapFocus | null = null;
let holdUntil = 0;
const listeners = new Set<() => void>();

export function requestKandaoMapFocus(target: Omit<KandaoMapFocus, "id">): void {
  pending = { ...target, id: Date.now() };
  listeners.forEach((fn) => fn());
}

export function pendingKandaoMapFocus(): KandaoMapFocus | null {
  return pending;
}

export function ackKandaoMapFocus(id: unknown): void {
  if (pending?.id !== id) return;
  pending = null;
  holdUntil = Date.now() + 1500;
}

/** 正在把现场交给地图（含刚交完的一小会儿）：这时不要再让地图跟着读经章跳走 */
export function isKandaoMapFocusHolding(): boolean {
  return pending !== null || Date.now() < holdUntil;
}

export function subscribeKandaoMapFocus(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
