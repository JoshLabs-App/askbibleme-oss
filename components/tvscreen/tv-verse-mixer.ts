/** 金句朗读走浏览器的混音通道（Web Audio），不占电视唯一的那一路媒体解码器。 */

type AudioContextCtor = new () => AudioContext;

export type VerseMixer = {
  /** 从头念这一节。被停掉 / 换节时安静返回；录音不存在报 `VerseMissingError`；其余失败说明这台机器混不了。 */
  play: (src: string) => Promise<void>;
  pause: () => void;
  resume: () => Promise<void>;
  stop: () => void;
  /** 正在念，或马上要念（下载 / 解码中） */
  active: () => boolean;
  /** 这一节已经念完（正停在两节之间） */
  finished: () => boolean;
  /** 每 2 秒巡检：该在出声、时钟却不走，说明混音通道没真的在工作，回 false；到点没报念完的，补报一次 */
  healthy: () => boolean;
};

/** 这一节没有录音（404），不是机器的问题：换下一节就好。 */
export class VerseMissingError extends Error {}

const START_TIMEOUT_MS = 2500;
const LOAD_TIMEOUT_MS = 12000;

export function audioContextCtor(): AudioContextCtor | null {
  const w = globalThis as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function within<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(what)), ms);
    work.then(
      (v) => { clearTimeout(id); resolve(v); },
      (e) => { clearTimeout(id); reject(e); },
    );
  });
}

export function createVerseMixer(Ctor: AudioContextCtor, onEnded: () => void): VerseMixer {
  let ctx: AudioContext | null = null;
  let node: AudioBufferSourceNode | null = null;
  let buffer: AudioBuffer | null = null;
  /** 停 / 换节就加一：还在路上的下载、解码、旧节的 ended 都作废 */
  let turn = 0;
  let loading = false;
  let paused = false;
  let offset = 0;
  let startedAt = 0;
  let lastClock = -1;

  const silence = () => {
    const n = node;
    node = null;
    if (!n) return;
    n.onended = null;
    try { n.stop(); } catch { /* 已经停了 */ }
    n.disconnect();
  };

  const finish = (n: AudioBufferSourceNode) => {
    if (node !== n) return;
    silence();
    buffer = null;
    onEnded();
  };

  const start = () => {
    if (!ctx || !buffer) return;
    const n = ctx.createBufferSource();
    n.buffer = buffer;
    n.connect(ctx.destination);
    n.onended = () => finish(n);
    node = n;
    startedAt = ctx.currentTime - offset;
    lastClock = -1;
    n.start(0, offset);
  };

  const wake = async (c: AudioContext) => {
    if (c.state === "running") return;
    await within(c.resume(), START_TIMEOUT_MS, "context-locked");
    if ((c.state as string) !== "running") throw new Error("context-locked");
  };

  const load = async (c: AudioContext, src: string) => {
    // 单独的地址：同一个文件先被 <audio> 取过的话，缓存里那份没有跨域许可头，fetch 会被拦
    const res = await fetch(`${src}${src.includes("?") ? "&" : "?"}mix=1`);
    if (res.status === 404) throw new VerseMissingError(src);
    if (!res.ok) throw new Error(`http-${res.status}`);
    const bytes = await res.arrayBuffer();
    // 老内核的 decodeAudioData 只有回调写法
    return new Promise<AudioBuffer>((resolve, reject) => {
      const p = c.decodeAudioData(bytes, resolve, (e) => reject(e ?? new Error("decode"))) as Promise<AudioBuffer> | undefined;
      p?.then(resolve, reject);
    });
  };

  const stop = () => {
    turn += 1;
    loading = false;
    paused = false;
    buffer = null;
    offset = 0;
    silence();
  };

  return {
    async play(src) {
      stop();
      const mine = turn;
      loading = true;
      try {
        // 第一次要在按键那一下里建好、唤醒，浏览器才放行出声，所以这两步不能排在下载后面
        ctx ??= new Ctor();
        const awake = wake(ctx);
        const [buf] = await Promise.all([within(load(ctx, src), LOAD_TIMEOUT_MS, "load-timeout"), awake]);
        if (mine !== turn) return;
        loading = false;
        buffer = buf;
        if (!paused) start();
      } catch (e) {
        if (mine !== turn) return;
        stop();
        throw e;
      }
    },
    pause() {
      if (paused) return;
      paused = true;
      if (node && ctx) offset = Math.max(0, ctx.currentTime - startedAt);
      silence();
    },
    async resume() {
      if (!paused) return;
      paused = false;
      const mine = turn;
      if (!ctx || !buffer) return; // 还在下载：到货自己会念
      await wake(ctx);
      if (mine === turn && !paused && !node) start();
    },
    stop,
    active: () => !paused && (loading || node !== null),
    finished: () => !loading && !buffer,
    healthy() {
      if (!node || !ctx || !buffer) return true;
      if (ctx.currentTime - startedAt > buffer.duration + 2) {
        finish(node); // 有的电视内核不报 ended
        return true;
      }
      const moving = ctx.currentTime !== lastClock;
      lastClock = ctx.currentTime;
      return moving;
    },
  };
}
