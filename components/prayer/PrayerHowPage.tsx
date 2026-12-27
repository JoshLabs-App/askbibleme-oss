"use client";

import Link from "next/link";
import { ExploreProsePage } from "@/components/explore/ExploreProsePage";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { prayerRefHref, usePrayerPack, type PackQuote, type PackRefTuple } from "@/lib/prayers/prayer-pack";
import { prayerRefLabel } from "@/lib/prayers/prayer-text";
import "./prayer.css";

/** 「怎么祷告」：只引圣经，每点标经节；次序是帮人入门的，可以照着来，也可以不照 */
export function PrayerHowPage() {
  const { locale } = useLocale();
  const zh = (s: string) => (locale === "zh-TW" ? toZhTwText(s) : s);
  const pack = usePrayerPack();
  const how = pack?.how ?? null;
  const label = (r: PackRefTuple) =>
    prayerRefLabel({ bookId: r[0], chapter: r[1], verseStart: r[2], verseEnd: r[3] }, getScriptureBookDisplayName(r[0], locale));
  const Quote = ({ q }: { q: PackQuote }) => (
    <blockquote className="prayer-key">
      <p>{locale === "zh-TW" ? q.tw : q.cn}</p>
      <Link href={prayerRefHref(q.ref)}>{`— ${label(q.ref)}`}</Link>
    </blockquote>
  );

  return (
    <ExploreProsePage className="prayer-page">
      <Link href="/explore/prayer" className="prayer-back">{zh("返回祷告")}</Link>
      <header className="prayer-head">
        <h1>{zh("怎么祷告")}</h1>
        <p>{zh("门徒求主教导他们祷告。下面只用圣经里的话。")}</p>
      </header>
      {!pack ? <p className="prayer-note" role="status">{zh("正在取…")}</p> : null}
      {pack && !how ? <p className="prayer-note" role="status">{zh("暂时打不开，请稍后再试。")}</p> : null}
      {how ? (
        <>
          <Quote q={how.lead} />
          <section className="prayer-group">
            <h2>{zh("主耶稣教的祷告")}</h2>
            <Quote q={how.lord} />
            <ol className="prayer-steps">
              {how.lord.points.map((p) => (
                <li key={p.hint}>
                  <span>{zh(p.hint)}</span>
                  <Link href={prayerRefHref(p.ref)}>{label(p.ref)}</Link>
                </li>
              ))}
            </ol>
          </section>
          <section className="prayer-group">
            <h2>{zh("四个脚步")}</h2>
            <p className="prayer-foot">{zh("圣经没有规定唯一的次序。可以照着来，也可以不照。")}</p>
            {how.steps.map((st) => (
              <div key={st.name} className="prayer-step">
                <h3>{zh(st.name)}</h3>
                <p>{zh(st.hint)}</p>
                {st.quotes.map((q) => (
                  <Quote key={q.ref.join(":")} q={q} />
                ))}
              </div>
            ))}
          </section>
          <section className="prayer-group">
            <h2>{zh("默念或出声")}</h2>
            <p className="prayer-foot">{zh("可以默念，也可以出声；可以照着写好的话祷告，也可以用自己的话接着说。")}</p>
            {how.free.map((q) => (
              <Quote key={q.ref.join(":")} q={q} />
            ))}
          </section>
        </>
      ) : null}
      <Link href="/explore/prayer" className="prayer-link">{zh("去选一个主题")}</Link>
    </ExploreProsePage>
  );
}
