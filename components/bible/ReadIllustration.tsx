"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { museumPageHref } from "@/lib/explore/museum-shelf";
import {
  READ_ILLUSTRATION_CERTAINTY_LABEL,
  loadReadIllustrationPerson,
  loadReadIllustrationPlace,
  type ReadIllustrationPlaceDetail,
  readIllustrationUrl,
  type ReadIllustrationPersonDetail,
  type ReadIllustrationData,
  type ReadIllustrationItem,
  type ReadIllustrationKind,
} from "@/lib/read/read-illustrations";
import { ReadIllustrationCaption } from "@/components/bible/ReadIllustrationCaption";
import { IllustHiddenNote } from "@/components/content-correction/IllustRating";
import { canRateIllustration, illustFeedbackKey, useIllustHidden } from "@/lib/read/illust-feedback";
import { ReadIllustrationKindTag, SourcedCaptionBody } from "@/components/bible/ReadIllustrationCaptionBody";
import { ReadIllustrationCarousel, useNearViewport } from "@/components/bible/ReadIllustrationCarousel";
import { resolveKandaoTarget } from "@/lib/read/kandao-index";
import { getAppShellPortalRoot } from "@/lib/shell/app-shell-portal-root";

type Text = (s: string) => string;

export { ReadIllustrationKindTag };

function creditLine(item: ReadIllustrationItem, zh: Text): string {
  if (!item.credit) return "";
  return item.gen ? zh("生成的示意图 · 供参考") : `${zh("照片")} ${item.credit}`;
}

const BASIS_UNRECORDED = "依据未记录";

/** 段间整幅图 + 一行图注；图取不到（没网）就整块不显示 */
export function ReadIllustrationPlate({
  data,
  id,
  bookId,
  chapter,
  zh,
  onOpen,
  ids,
}: {
  data: ReadIllustrationData;
  id: string;
  /** 同一节多张博物馆 / 考古图：给了就做成左右滑动的轮播 */
  ids?: string[];
  bookId: string;
  chapter: number;
  zh: Text;
  onOpen: (id: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  const { ref: boxRef, near } = useNearViewport<HTMLElement>();
  const item = data.items[id];
  const rateable = canRateIllustration(item);
  const imgUrl = item ? readIllustrationUrl(data, item.img) : "";
  const feedbackKey = illustFeedbackKey(id, imgUrl);
  const { hidden, own } = useIllustHidden(feedbackKey, rateable);
  if (ids && ids.length > 1) return <ReadIllustrationCarousel data={data} ids={ids} bookId={bookId} chapter={chapter} zh={zh} />;
  if (!item?.plate || failed) return null;
  const [w, h] = item.plate;
  /* 读者点了「不恰当」，或后台还没放回：这张生成图先收起，原位只留一行说明（实拍、博物馆图永远不会走到这里） */
  if (hidden) {
    return (
      <figure className="read-illust-plate read-illust-plate--hidden" ref={boxRef}>
        <IllustHiddenNote context={{ scope: "read_illustration", bookId, chapter, illustId: id, illustImg: imgUrl, illustTitle: item.title }} own={own} />
      </figure>
    );
  }
  return (
    <figure className="read-illust-plate" ref={boxRef}>
      <button type="button" className="read-illust-plate-btn" onClick={() => onOpen(id)} aria-label={zh(item.title)}>
        <img
          src={near ? readIllustrationUrl(data, item.img) : undefined}
          alt={zh(item.caption)}
          width={w}
          height={h}
          loading="lazy"
          fetchPriority="low"
          decoding="async"
          onError={() => setFailed(true)}
        />
      </button>
      <ReadIllustrationCaption
        zh={zh}
        detail={item.gen ? undefined : (action) => <SourcedCaptionBody item={item} zh={zh} action={action} />}
        brief={item.gen ? item.brief : undefined}
        rateable={rateable}
        report={{ bookId, chapter, illustId: id, illustImg: readIllustrationUrl(data, item.img), illustTitle: item.title }}
      />
    </figure>
  );
}

/** 地点卡片多出来的几块：在哪里、位置可信度、经文里在这里发生过什么、在地图上看（点了才加载地图） */
function PlaceMap({ detail, zh }: { detail: ReadIllustrationPlaceDetail; zh: Text }) {
  const [mapOpen, setMapOpen] = useState(false);
  const first = detail.events.find((e) => e[2] && e[3]);
  /* 「看到」嵌入地图按地点定位（它那边 D-542）：带 landmark 直接落到这个地点并弹出资料卡；它不认识这个 id 时落到 book / ch 那一章的地图 */
  const mapUrl = `${resolveKandaoTarget(first?.[2] ?? "GEN", first?.[3] ?? 1, "zh-CN", "askbible-read-place").embedUrl}&landmark=${encodeURIComponent(detail.map)}`;
  return mapOpen ? (
    <iframe className="read-illust-sheet-map" src={mapUrl} title={zh("在地图上看")} allow="fullscreen" />
  ) : (
    <button type="button" className="read-illust-sheet-more read-illust-sheet-mapbtn" onClick={() => setMapOpen(true)}>
      {zh("在地图上看")}
    </button>
  );
}

function PlaceSections({ detail, zh, onClose }: { detail: ReadIllustrationPlaceDetail; zh: Text; onClose: () => void }) {
  return (
    <>
      <p className="read-illust-sheet-meta">
        {zh(detail.region)}
        {detail.modern ? ` · ${zh("今")} ${zh(detail.modern)}` : ""}
      </p>
      <p className="read-illust-sheet-note">{zh(detail.geo)}</p>
      <p className="read-illust-sheet-meta">
        <span className={`read-illust-kind${detail.certainty === "d" ? " read-illust-kind--recon" : ""}`}>
          {zh(READ_ILLUSTRATION_CERTAINTY_LABEL[detail.certainty])}
        </span>{" "}
        {zh(detail.certaintyNote)}
      </p>
      {detail.events.length ? (
        <>
          <h3 className="read-illust-sheet-heading">{zh("经文里在这里发生过什么")}</h3>
          <ul className="read-illust-sheet-events">
            {detail.events.map(([ref, summary, book, chapter]) => (
              <li key={ref}>
                {book && chapter ? (
                  <Link href={`/read/${book}/${chapter}`} className="read-illust-sheet-ref no-underline hover:no-underline" onClick={onClose}>
                    {zh(ref)}
                  </Link>
                ) : (
                  <span className="read-illust-sheet-ref">{zh(ref)}</span>
                )}
                <span>{zh(summary)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {detail.persons.length ? <p className="read-illust-sheet-meta">{`${zh("相关人物")}：${detail.persons.map(zh).join("、")}`}</p> : null}
    </>
  );
}

function moreLink(item: ReadIllustrationItem): { href: string; label: string } | null {
  if (!item.open) return null;
  if (item.open.startsWith("figure:")) return { href: `/explore/figures/${item.open.slice(7)}`, label: "看生平" };
  return { href: museumPageHref(item.open), label: "在博物馆里看" };
}

/** 点图、点小标记出的卡片：人物、文物、地点共用。外壳沿用串珠弹层那一套 */
export function ReadIllustrationSheet({
  data,
  id,
  zh,
  closeLabel,
  onOpen,
  onClose,
  extra = null,
}: {
  data: ReadIllustrationData;
  id: string | null;
  zh: Text;
  closeLabel: string;
  onOpen: (id: string) => void;
  onClose: () => void;
  /** 不是图、人物、地点的卡片内容（路线）：同一个外壳，内容由调用方给 */
  /** full = 全屏（路线地图层） */
  extra?: { title: string; body: ReactNode; full?: boolean } | null;
}) {
  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, onClose]);

  /* 人物卡片的介绍、相关文物点开才取 */
  const personBase = id ? data.people?.[id] : undefined;
  const [detail, setDetail] = useState<{ id: string; value: ReadIllustrationPersonDetail } | null>(null);
  useEffect(() => {
    if (!id || !personBase) return;
    let alive = true;
    void loadReadIllustrationPerson(id).then((value) => {
      if (alive && value) setDetail({ id, value });
    });
    return () => {
      alive = false;
    };
  }, [id, personBase]);

  /* 地点卡片同样点开才取 */
  const placeBase = id ? data.places?.[id] : undefined;
  const [placeDetail, setPlaceDetail] = useState<{ id: string; value: ReadIllustrationPlaceDetail } | null>(null);
  useEffect(() => {
    if (!id || !placeBase) return;
    let alive = true;
    void loadReadIllustrationPlace(id).then((value) => {
      if (alive && value) setPlaceDetail({ id, value });
    });
    return () => {
      alive = false;
    };
  }, [id, placeBase]);
  const place = id && placeDetail?.id === id ? placeDetail.value : null;

  const loaded = id && detail?.id === id ? detail.value : null;
  const item: ReadIllustrationItem | null = !id
    ? null
    : placeBase
      ? {
          type: "scene",
          kind: "recon",
          title: placeBase.title,
          caption: placeBase.title,
          note: "",
          img: place?.img ?? "",
          ...(place?.gen ? { gen: true as const } : {}),
          ...(place?.basis ? { basis: place.basis } : {}),
          ...(place?.credit ? { credit: place.credit } : {}),
          thumb: placeBase.thumb ?? "",
          open: placeBase.thumb ? `scene:${id.slice(2)}` : undefined,
          rel: place?.rel ?? [],
        }
      : personBase
      ? {
          type: "person",
          kind: "recon",
          title: personBase.title,
          caption: personBase.title,
          note: loaded?.note ?? "",
          img: personBase.thumb ?? "",
          ...(personBase.thumb && data.portrait?.gen ? { gen: true as const, basis: data.portrait.basis, credit: data.portrait.credit } : {}),
          thumb: personBase.thumb ?? "",
          open: loaded?.open,
          rel: loaded?.rel ?? [],
        }
      : extra
        ? { type: "extra", kind: "route", title: extra.title, caption: extra.title, note: "", img: "", thumb: "", rel: [] }
        : (data.items[id] ?? null);
  if (!item || typeof document === "undefined") return null;
  const person = item.type === "person";
  const more = moreLink(item);
  const meta = [item.certainty, item.refs, creditLine(item, zh)].filter(Boolean).map((s) => zh(s as string)).join(" · ");

  return createPortal(
    <div className="read-chapter-xref-sheet-backdrop read-chapter-xref-sheet-backdrop--open" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={zh(item.title)}
        className={`read-chapter-xref-sheet read-chapter-xref-sheet--open read-illust-sheet${extra?.full && !placeBase && !personBase ? " read-illust-sheet--full" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="read-chapter-xref-sheet-header">
          <h2 className="read-chapter-xref-sheet-title">{zh(item.title)}</h2>
          <button type="button" className="read-chapter-xref-sheet-close" onClick={onClose}>
            {closeLabel}
          </button>
        </header>
        <div className="read-chapter-xref-sheet-scroll">
          {item.img ? (
            <>
              <img
                className={person ? "read-illust-sheet-portrait" : "read-illust-sheet-img"}
                src={readIllustrationUrl(data, item.img)}
                alt={zh(item.caption)}
              />
              <p className="read-illust-cap">
                <ReadIllustrationKindTag kind={item.kind} gen={item.gen} zh={zh} />
                <span>{person ? zh("人物画像") : placeBase ? zh("场景复原图") : zh(item.caption)}</span>
              </p>
              {item.gen ? <p className="read-illust-sheet-meta">{`${zh("依据")}：${zh(item.basis ?? BASIS_UNRECORDED)}`}</p> : null}
            </>
          ) : null}
          {extra && !placeBase && !personBase ? extra.body : null}
          {item.note ? <p className="read-illust-sheet-note">{zh(item.note)}</p> : null}
          {place ? <PlaceSections key={id} detail={place} zh={zh} onClose={onClose} /> : null}
          {meta ? <p className="read-illust-sheet-meta">{meta}</p> : null}
          {item.rel.length ? (
            <div className="read-illust-sheet-rels">
              {item.rel.map((rel) => {
                const relPerson = data.people?.[rel];
                const other = relPerson ? { title: relPerson.title, thumb: relPerson.thumb ?? "" } : data.items[rel];
                if (!other || !other.thumb) return null;
                return (
                  <button key={rel} type="button" className="read-illust-rel" onClick={() => onOpen(rel)}>
                    <img src={readIllustrationUrl(data, other.thumb)} alt="" loading="lazy" />
                    <span>{zh(other.title)}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
          {place ? <PlaceMap key={id} detail={place} zh={zh} /> : null}
          {more ? (
            <Link href={more.href} className="read-illust-sheet-more no-underline hover:no-underline" onClick={onClose}>
              {zh(more.label)}
            </Link>
          ) : null}
        </div>
      </div>
    </div>,
    getAppShellPortalRoot() ?? document.body,
  );
}
