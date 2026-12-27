"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { readIllustrationUrl, type ReadIllustrationData } from "@/lib/read/read-illustrations";
import { ReadIllustrationCaption } from "@/components/bible/ReadIllustrationCaption";
import { SourcedCaptionBody } from "@/components/bible/ReadIllustrationCaptionBody";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";

type Text = (s: string) => string;

/** 快滚到了才取图。自己看位置，比浏览器自带的延迟加载多一道保险；观察器一直没回音（页面在后台）就直接取 */
export function useNearViewport<T extends HTMLElement>() {
  const [near, setNear] = useState(false);
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    let heard = false;
    const io = new IntersectionObserver(
      (entries) => {
        heard = true;
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "500px 0px" },
    );
    io.observe(el);
    const fallback = window.setTimeout(() => {
      if (!heard) setNear(true);
    }, 1500);
    return () => {
      window.clearTimeout(fallback);
      io.disconnect();
    };
  }, [near]);
  return { ref, near };
}

/** 横向吸附滑动的一排图。只给当前和相邻一张取图，其余等滑到附近再取（不加首包） */
function Track({
  data,
  ids,
  index,
  onIndex,
  zh,
  active,
  fit,
  onPick,
  label,
}: {
  data: ReadIllustrationData;
  ids: string[];
  index: number;
  onIndex: (i: number) => void;
  zh: Text;
  /** 整块还没滚到附近时不取任何图 */
  active: boolean;
  fit: "plate" | "full";
  onPick?: () => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const raf = useRef(0);
  const lastIdx = useRef(index);
  /** 正在由程序滚到的目标（按键、箭头、小圆点）：滚动途中不把中间位置当成用户的选择，免得和目标打架 */
  const aiming = useRef<{ to: number; timer: number } | null>(null);
  const seen = useRef<Set<string>>(new Set());
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const sync = useCallback(
    (behavior: ScrollBehavior) => {
      const el = ref.current;
      if (!el || !el.clientWidth) return;
      if (Math.round(el.scrollLeft / el.clientWidth) === index) return;
      if (aiming.current) window.clearTimeout(aiming.current.timer);
      if (behavior === "smooth") {
        aiming.current = { to: index, timer: window.setTimeout(() => (aiming.current = null), 900) };
      } else aiming.current = null;
      el.scrollTo({ left: index * el.clientWidth, behavior });
    },
    [index],
  );
  useLayoutEffect(() => {
    lastIdx.current = index;
    sync("instant" as ScrollBehavior);
    // 只在挂上时对一次位
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (lastIdx.current !== index) {
      lastIdx.current = index;
      sync("smooth");
    }
  }, [index, sync]);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el?.clientWidth) return;
      const i = Math.max(0, Math.min(ids.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
      if (aiming.current) {
        if (i !== aiming.current.to) return;
        window.clearTimeout(aiming.current.timer);
        aiming.current = null;
      }
      if (i !== lastIdx.current) {
        lastIdx.current = i;
        onIndex(i);
      }
    });
  };
  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    if (aiming.current) window.clearTimeout(aiming.current.timer);
  }, []);
  return (
    <div
      ref={ref}
      className={`read-illust-car-track read-illust-car-track--${fit}`}
      onScroll={onScroll}
      tabIndex={0}
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && index > 0) {
          e.preventDefault();
          e.stopPropagation();
          onIndex(index - 1);
        } else if (e.key === "ArrowRight" && index < ids.length - 1) {
          e.preventDefault();
          e.stopPropagation();
          onIndex(index + 1);
        }
      }}
    >
      {ids.map((id, i) => {
        const item = data.items[id]!;
        if (active && Math.abs(i - index) <= 1) seen.current.add(id);
        const load = active && seen.current.has(id) && !failed.has(id);
        return (
          <div key={id} className="read-illust-car-slide" role="group" aria-roledescription="slide" aria-label={`${i + 1} / ${ids.length}`}>
            {onPick ? (
              <button type="button" className="read-illust-car-pick" onClick={onPick} aria-label={zh(item.title)}>
                {load ? <img src={readIllustrationUrl(data, item.img)} alt={zh(item.caption)} decoding="async" draggable={false} onError={() => setFailed((s) => new Set(s).add(id))} /> : null}
              </button>
            ) : load ? (
              <img src={readIllustrationUrl(data, item.img)} alt={zh(item.caption)} decoding="async" draggable={false} onError={() => setFailed((s) => new Set(s).add(id))} />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function Dots({ count, index, onIndex, zh }: { count: number; index: number; onIndex: (i: number) => void; zh: Text }) {
  return (
    <div className="read-illust-car-dots" role="tablist" aria-label={zh("图片")}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === index}
          aria-label={`${i + 1} / ${count}`}
          className={`read-illust-car-dot${i === index ? " read-illust-car-dot--on" : ""}`}
          onClick={() => onIndex(i)}
        />
      ))}
    </div>
  );
}

function Arrows({ count, index, onIndex, zh }: { count: number; index: number; onIndex: (i: number) => void; zh: Text }) {
  return (
    <>
      {index > 0 ? (
        <button type="button" className="read-illust-car-arrow read-illust-car-arrow--prev" onClick={() => onIndex(index - 1)} aria-label={zh("上一张")}>
          <ShellMaterialIcon name="chevron-left" size={22} color="currentColor" />
        </button>
      ) : null}
      {index < count - 1 ? (
        <button type="button" className="read-illust-car-arrow read-illust-car-arrow--next" onClick={() => onIndex(index + 1)} aria-label={zh("下一张")}>
          <ShellMaterialIcon name="chevron-right" size={22} color="currentColor" />
        </button>
      ) : null}
    </>
  );
}

/** 点大图放大：全屏看图，还能左右切换；Esc 或点「关闭」退出 */
function Lightbox({ data, ids, index, onIndex, zh, onClose }: { data: ReadIllustrationData; ids: string[]; index: number; onIndex: (i: number) => void; zh: Text; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
      else if (e.key === "ArrowRight" && index < ids.length - 1) onIndex(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, ids.length, onIndex, onClose]);
  const item = data.items[ids[index]!]!;
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="read-illust-lightbox" role="dialog" aria-modal="true" aria-label={zh(item.title)} onClick={onClose}>
      <header className="read-illust-lightbox-bar" onClick={(e) => e.stopPropagation()}>
        <span className="read-illust-lightbox-count">{`${index + 1} / ${ids.length}`}</span>
        <button type="button" className="read-illust-lightbox-close" onClick={onClose}>
          {zh("关闭")}
        </button>
      </header>
      <div className="read-illust-lightbox-stage" onClick={(e) => e.stopPropagation()}>
        <Track data={data} ids={ids} index={index} onIndex={onIndex} zh={zh} active fit="full" label={zh("图片")} />
        <Arrows count={ids.length} index={index} onIndex={onIndex} zh={zh} />
      </div>
      <p className="read-illust-lightbox-title" onClick={(e) => e.stopPropagation()}>{zh(item.title)}</p>
      <div onClick={(e) => e.stopPropagation()}>
        <Dots count={ids.length} index={index} onIndex={onIndex} zh={zh} />
      </div>
    </div>,
    getAppShellPortalRoot() ?? document.body,
  );
}

/** 同一节有多张博物馆 / 考古图：一张大图左右滑动看，图注跟着当前这张换 */
export function ReadIllustrationCarousel({ data, ids, bookId, chapter, zh }: { data: ReadIllustrationData; ids: string[]; bookId: string; chapter: number; zh: Text }) {
  const { ref, near } = useNearViewport<HTMLElement>();
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(ids.length - 1, i))), [ids.length]);
  const id = ids[index]!;
  const item = data.items[id]!;
  return (
    <figure className="read-illust-plate read-illust-car" ref={ref}>
      <div className="read-illust-car-stage">
        <Track data={data} ids={ids} index={index} onIndex={go} zh={zh} active={near} fit="plate" onPick={() => setZoom(true)} label={zh("图片")} />
        <span className="read-illust-car-count" aria-hidden="true">{`${index + 1} / ${ids.length}`}</span>
        <Arrows count={ids.length} index={index} onIndex={go} zh={zh} />
      </div>
      <Dots count={ids.length} index={index} onIndex={go} zh={zh} />
      <div aria-live="polite">
        <ReadIllustrationCaption
          zh={zh}
          detail={(action) => <SourcedCaptionBody item={item} zh={zh} action={action} />}
          report={{ bookId, chapter, illustId: id, illustImg: readIllustrationUrl(data, item.img), illustTitle: item.title }}
        />
      </div>
      {zoom ? <Lightbox data={data} ids={ids} index={index} onIndex={go} zh={zh} onClose={() => setZoom(false)} /> : null}
    </figure>
  );
}
