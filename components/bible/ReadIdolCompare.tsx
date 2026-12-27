"use client";

import { DisputeFlag } from "@/components/disputes/DisputeFlag";
import Link from "next/link";
import { useState } from "react";
import {
  IDOL_COMPARE_HEAD,
  IDOL_COMPARE_NOTE,
  IDOL_COMPARE_ROWS,
  IDOL_COMPARE_SUMMARY,
  IDOL_COMPARE_TITLE,
  splitIdolRefs,
} from "@/lib/read/read-idol-compare";

type Text = (s: string) => string;

function Refs({ text, zh }: { text: string; zh: Text }) {
  return (
    <>
      {splitIdolRefs(text).map((p, i) =>
        p.href ? (
          <Link key={i} href={p.href} className="read-idol-ref">
            {zh(p.text)}
          </Link>
        ) : (
          <span key={i}>{zh(p.text)}</span>
        ),
      )}
    </>
  );
}

/** 读到拜偶像相关处插入的两栏对照卡：默认收起一行，点开看全部；顶部表头固定 */
export function ReadIdolCompare({ zh }: { zh: Text }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="read-idol" aria-label={zh(IDOL_COMPARE_TITLE)}>
      <button type="button" className="read-idol-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="read-idol-toggle-title">{zh(IDOL_COMPARE_TITLE)}</span>
        <span className="read-idol-toggle-act">{zh(open ? "收起" : `${IDOL_COMPARE_ROWS.length} 项对照`)}</span>
      </button>
      {open ? (
        <div className="read-idol-body">
          <div className="read-idol-head">
            <span>{zh(IDOL_COMPARE_HEAD.left)}</span>
            <span>{zh(IDOL_COMPARE_HEAD.right)}</span>
          </div>
          {IDOL_COMPARE_ROWS.map((r) => (
            <div key={r.point} className="read-idol-row">
              <p className="read-idol-point">{zh(r.point)}</p>
              <div className="read-idol-cells">
                <p className="read-idol-cell">{zh(r.left)}</p>
                <p className="read-idol-cell read-idol-cell--right">
                  <Refs text={r.right} zh={zh} />
                </p>
              </div>
            </div>
          ))}
          <p className="read-idol-sum">{zh(IDOL_COMPARE_SUMMARY)}</p>
          <p className="read-idol-note">{zh(IDOL_COMPARE_NOTE)}</p>
          <DisputeFlag surface="ui" k="idol-note" />
        </div>
      ) : null}
    </section>
  );
}
