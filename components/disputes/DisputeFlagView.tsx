"use client";

import { useEffect, useState } from "react";
import { loadDisputeData, marksFor, type DisputeData, type DisputeHit } from "@/lib/disputes/dispute-data";
import "@/components/disputes/DisputeFlag.css";

/** 红色「分歧」标的实际界面；只有管理员才会加载这个文件（见 DisputeFlag.tsx），文案不进普通用户的脚本。 */
export default function DisputeFlagView({ surface, k }: { surface: string; k: string }) {
  const [data, setData] = useState<DisputeData | null>(null);
  useEffect(() => {
    let off = false;
    void loadDisputeData().then((d) => {
      if (!off) setData(d);
    });
    return () => {
      off = true;
    };
  }, []);
  const hit = marksFor(data, surface, k);
  return hit ? <DisputePanel hit={hit} /> : null;
}

export function DisputePanel({ hit }: { hit: DisputeHit }) {
  return (
    <details className="ab-dispute" data-dispute={hit.mark.id}>
      <summary>分歧：{hit.topics.map((t) => t.name).join("、")}</summary>
      <div className="ab-dispute-body">
        {hit.topics.map((t) => (
          <div key={t.id}>
            <p className="ab-dispute-topic">{t.name}</p>
            <ul className="ab-dispute-views">
              {t.views.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
            <p className="ab-dispute-refs">依据经文：{t.scripture.join("；")}</p>
          </div>
        ))}
        {hit.mark.note ? <p className="ab-dispute-note">这处：{hit.mark.note}</p> : null}
      </div>
    </details>
  );
}
