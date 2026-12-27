import { useCallback, useEffect, useRef, useState } from "react";
import type { MusicShellSleepTimerMinutes } from "@/lib/music/shell-playback-types";
import { currentShellPlayIntent, shellPlayIntentChanged } from "@/lib/music/shell-play-intent";

export function useMusicShellSleepAndPlayHooks({
  pausePlayback,
  setPlaying,
}: {
  pausePlayback: () => void;
  setPlaying: (playing: boolean) => void;
}) {
  const [sleepTimerMinutes, setSleepTimerMinutesState] = useState<MusicShellSleepTimerMinutes>(0);
  const [sleepTimerDeadlineAt, setSleepTimerDeadlineAt] = useState<number | null>(null);
  const sleepTimerDeadlineRef = useRef<number | null>(null);
  const sleepPauseHandlersRef = useRef(new Set<() => void>());
  const beforeShellPlayHandlersRef = useRef(new Set<() => void | Promise<void>>());
  const afterShellPlayHandlersRef = useRef(new Set<() => void | Promise<void>>());

  const setSleepTimerMinutes = useCallback((minutes: MusicShellSleepTimerMinutes) => {
    setSleepTimerMinutesState(minutes);
    if (typeof window !== "undefined") {
      const bridge = (window as unknown as { AskBibleBridge?: { call?: (m: string, p?: Record<string, unknown>) => Promise<unknown> } }).AskBibleBridge;
      if (bridge?.call && (document.documentElement.dataset.nativeShell === "1" || document.documentElement.dataset.pureWebShell === "1")) {
        void bridge.call("audio.intent", {
          stream: "music",
          action: "setsleeptimer",
          payload: { minutes },
        }).catch(() => {});
      }
    }
    if (minutes === 0) {
      sleepTimerDeadlineRef.current = null;
      setSleepTimerDeadlineAt(null);
      return;
    }
    const until = Date.now() + minutes * 60 * 1000;
    sleepTimerDeadlineRef.current = until;
    setSleepTimerDeadlineAt(until);
  }, []);

  const registerSleepPauseHandler = useCallback((handler: () => void) => {
    sleepPauseHandlersRef.current.add(handler);
    return () => {
      sleepPauseHandlersRef.current.delete(handler);
    };
  }, []);

  const pauseCompanionAudio = useCallback(() => {
    sleepPauseHandlersRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        /* ignore */
      }
    });
  }, []);

  const registerBeforeShellPlayHandler = useCallback((handler: () => void | Promise<void>) => {
    beforeShellPlayHandlersRef.current.add(handler);
    return () => {
      beforeShellPlayHandlersRef.current.delete(handler);
    };
  }, []);

  const registerAfterShellPlayHandler = useCallback((handler: () => void | Promise<void>) => {
    afterShellPlayHandlersRef.current.add(handler);
    return () => {
      afterShellPlayHandlersRef.current.delete(handler);
    };
  }, []);

  const runBeforeShellPlayHandlers = useCallback(async () => {
    for (const fn of beforeShellPlayHandlersRef.current) {
      try {
        await fn();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const runAfterShellPlayHandlers = useCallback(async () => {
    for (const fn of afterShellPlayHandlersRef.current) {
      try {
        await fn();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const attemptShellPlay = useCallback(
    (a: HTMLAudioElement) => {
      const since = currentShellPlayIntent();
      const playNow = () => {
        // 播前钩子还在等时用户按了暂停：不再出声
        if (shellPlayIntentChanged(since)) {
          setPlaying(false);
          return;
        }
        let playPromise: Promise<void> | undefined;
        // 断过网的音源不重新加载就再也放不出来：按播放没反应、只能换章。先重载，再回到刚才那一秒
        if (a.error) {
          const at = a.currentTime;
          a.load();
          if (at > 1) {
            a.addEventListener(
              "loadedmetadata",
              () => {
                a.currentTime = at;
              },
              { once: true },
            );
          }
        }
        try {
          playPromise = a.play();
        } catch {
          setPlaying(false);
          void runAfterShellPlayHandlers();
          return;
        }
        void Promise.resolve(playPromise)
          .then(() => {
            setPlaying(true);
          })
          .catch(() => {
            // 被下一次换源顶掉的旧起播也会走到这里，按播放器真实状态显示
            setPlaying(!a.paused && !a.error);
          })
          .finally(() => {
            void runAfterShellPlayHandlers();
          });
      };

      if (beforeShellPlayHandlersRef.current.size > 0) {
        void runBeforeShellPlayHandlers().then(playNow, playNow);
        return;
      }
      playNow();
    },
    [runBeforeShellPlayHandlers, runAfterShellPlayHandlers, setPlaying],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = sleepTimerDeadlineRef.current;
      if (d == null || Date.now() < d) return;
      sleepTimerDeadlineRef.current = null;
      setSleepTimerMinutesState(0);
      setSleepTimerDeadlineAt(null);
      pausePlayback();
      pauseCompanionAudio();
    }, 1000);
    return () => window.clearInterval(id);
  }, [pauseCompanionAudio, pausePlayback]);

  return {
    sleepTimerMinutes,
    sleepTimerDeadlineAt,
    setSleepTimerMinutes,
    registerSleepPauseHandler,
    pauseCompanionAudio,
    registerBeforeShellPlayHandler,
    registerAfterShellPlayHandler,
    attemptShellPlay,
  };
}
