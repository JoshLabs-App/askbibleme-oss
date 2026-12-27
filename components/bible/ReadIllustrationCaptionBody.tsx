"use client";

import { useState, type ReactNode } from "react";
import { READ_ILLUSTRATION_KIND_LABEL, type ReadIllustrationItem, type ReadIllustrationKind } from "@/lib/read/read-illustrations";

type Text = (s: string) => string;

/** 图的类别：图注和卡片都用这一个 */
export function ReadIllustrationKindTag({ kind, gen: _gen, zh }: { kind: ReadIllustrationKind; gen?: boolean; zh: Text }) {
  return <span className={`read-illust-kind read-illust-kind--${kind}`}>{zh(READ_ILLUSTRATION_KIND_LABEL[kind])}</span>;
}

function Relation({ text, zh }: { text: string; zh: Text }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 60;
  return (
    <p className="read-illust-cap-rel">
      <span className="read-illust-cap-rel-tag">{zh("与经文")}</span>
      <span className={long && !open ? "read-illust-cap-clamp" : undefined}>{zh(text)}</span>
      {long ? (
        <button type="button" className="read-illust-cap-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {zh(open ? "收起" : "展开")}
        </button>
      ) : null}
    </p>
  );
}

/**
 * 博物馆、实拍、考古、模型图的图注：连续的纯文字，不用框、不用分隔线。字段没有就不写，不编。
 * 顺序：标题行（类别 + 名称）/ 图说 / 一行小字（年代 · 藏处 · 对应经文）/ 和经文的关系（可展开）/ 最小一行（出处 · 原图页面 · 纠错）。
 * action = 纠错入口，由外层图注传入，和出处同一行。
 */
export function SourcedCaptionBody({ item, zh, action }: { item: ReadIllustrationItem; zh: Text; action?: ReactNode }) {
  const kindNote =
    item.kind === "model" ? "这是模型或复制品的照片，不是原物。" : item.kind === "recon" ? "这是画出来的复原图，不是实物照片。" : item.kind === "arch" ? "这是考古资料图（线描、拓片、平面图或发掘照片）。" : "";
  const about = [item.caption && item.caption !== item.title ? zh(item.caption) : "", kindNote ? zh(kindNote) : ""].filter(Boolean).join(" ");
  const meta = [item.when ?? item.era, item.at, item.refs ? `${zh("对应经文")} ${item.refs}` : ""].filter(Boolean).map((t) => zh(t as string));
  const rel = item.link ?? (item.at ? undefined : item.note);
  return (
    <span className="read-illust-cap-body">
      <span className="read-illust-cap-title">
        <ReadIllustrationKindTag kind={item.kind} zh={zh} />
        <b>{zh(item.title)}</b>
      </span>
      {about ? <span className="read-illust-cap-text">{about}</span> : null}
      {meta.length ? <span className="read-illust-cap-meta">{meta.join(" · ")}</span> : null}
      {rel ? <Relation text={rel} zh={zh} /> : null}
      <span className="read-illust-cap-src">
        <span>{`${zh("出处")} ${item.credit ? zh(item.credit) : zh("未记录")}`}</span>
        {item.src ? (
          <>
            {" · "}
            <a href={item.src} target="_blank" rel="noopener noreferrer">{zh("原图页面")}</a>
          </>
        ) : null}
        {action ? <> {" · "}{action}</> : null}
      </span>
    </span>
  );
}
