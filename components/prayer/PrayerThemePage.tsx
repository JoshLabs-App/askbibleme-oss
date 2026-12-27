"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { ExploreProsePage } from "@/components/explore/ExploreProsePage";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getScriptureBookDisplayName } from "@/lib/bible/scripture-book-display-name";
import { toZhTwText } from "@/lib/i18n/zh-tw-text";
import { copyPlainText } from "@/lib/read/copy-plain-text";
import {
  bibleOfTheme,
  prayerRefHref,
  prayersOfTheme,
  usePrayerPack,
  type PackPrayer,
  type PackTheme,
} from "@/lib/prayers/prayer-pack";
import { setPrayerWho, togglePrayerFav, usePrayerFavs, usePrayerWho } from "@/lib/prayers/prayer-prefs";
import {
  buildCopyAll,
  prayerRefLabel,
  prayerRefSuffix,
  renderPrayerText,
  type PrayerPronounChoice,
} from "@/lib/prayers/prayer-text";
import { PrayerBibleItem } from "./PrayerBibleItem";
import { sharePrayerText } from "./prayer-share";
import { usePrayerSyncOnOpen } from "@/lib/prayers/prayer-sync-open";
import "./prayer.css";

const BRAND = "寻到 AskBible";
const CLOSING = "奉主耶稣的名求，阿们。";

/** 一个主题页：主题经文 → 名字栏与他/她 → 一条一条祷告（收藏、复制）→ 复制全部 */
export function PrayerThemePage({ themeId }: { themeId: string }) {
  const { locale } = useLocale();
  const zh = useCallback((s: string) => (locale === "zh-TW" ? toZhTwText(s) : s), [locale]);
  const pack = usePrayerPack();
  usePrayerSyncOnOpen();
  const theme = pack?.themes.find((t) => t.id === themeId) ?? null;
  const who = usePrayerWho(themeId);
  const favs = usePrayerFavs();
  const [note, setNote] = useState("");
  const flash = (msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote(""), 2200);
  };

  if (!pack) return <ExploreProsePage className="prayer-page"><p className="prayer-note" role="status">{zh("正在取祷告…")}</p></ExploreProsePage>;
  if (!theme) {
    return (
      <ExploreProsePage className="prayer-page">
        <Link href="/explore/prayer" className="prayer-back">{zh("返回祷告")}</Link>
        <p className="prayer-note" role="status">{zh("没有找到这个主题。")}</p>
      </ExploreProsePage>
    );
  }

  const prayers = prayersOfTheme(pack, themeId);
  const biblePrayers = bibleOfTheme(pack, themeId);
  const bookName = (bookId: string) => getScriptureBookDisplayName(bookId, locale);
  const refsOf = (p: PackPrayer) => p.refs.map(([bookId, chapter, verseStart, verseEnd]) => ({ bookId, chapter, verseStart, verseEnd }));
  const textOf = (p: PackPrayer) =>
    zh(renderPrayerText(p.text, { mode: theme.pronounMode, name: who.name, pronoun: who.pronoun, defaultName: theme.defaultName }));
  const lineOf = (p: PackPrayer) => `${textOf(p)}${zh(prayerRefSuffix(refsOf(p), bookName))}`;
  const keyRef = zh(prayerRefSuffix([theme.keyVerse], bookName).replace(/^（参 |）$/g, ""));
  const keyText = locale === "zh-TW" ? theme.keyVerseText.tw : theme.keyVerseText.cn;

  const copyOne = (p: PackPrayer) =>
    void copyPlainText(lineOf(p)).then((ok) => flash(zh(ok ? "已复制" : "复制失败，请重试")));
  const allText = () =>
    buildCopyAll({
      title: zh(theme.titleZh),
      keyVerseLine: `${keyText}（${keyRef}）`,
      lines: [
        ...prayers.map((p, i) => `${i + 1}. ${lineOf(p)}`),
        ...(biblePrayers.length
          ? [
              "",
              zh("圣经里的祷告："),
              ...biblePrayers.map((b) => {
                const [bookId, chapter, verseStart, verseEnd] = b.ref;
                const label = prayerRefLabel({ bookId, chapter, verseStart, verseEnd }, bookName(bookId));
                return `${zh(b.label)}\n${locale === "zh-TW" ? b.text.tw : b.text.cn}（${zh(label)}）`;
              }),
            ]
          : []),
      ],
      brand: `${zh(CLOSING)}\n—— ${BRAND}`,
    });
  const copyAll = () => void copyPlainText(allText()).then((ok) => flash(zh(ok ? "已复制整页" : "复制失败，请重试")));
  const shareAll = () =>
    void sharePrayerText(allText()).then((r) => r === "copied" && flash(zh("已复制，可粘贴分享")));

  return (
    <ExploreProsePage className="prayer-page">
      <Link href="/explore/prayer" className="prayer-back">{zh("返回祷告")}</Link>
      <header className="prayer-head">
        <h1>{zh(theme.titleZh)}</h1>
        <p>{zh(theme.subtitleZh)}</p>
        <Link href="/explore/prayer/how" className="prayer-link">
          {zh("先来到神面前，再开口祈求")}
        </Link>
      </header>

      <blockquote className="prayer-key">
        <p>{keyText}</p>
        <Link href={prayerRefHref([theme.keyVerse.bookId, theme.keyVerse.chapter, theme.keyVerse.verseStart, theme.keyVerse.verseEnd])}>
          {`— ${keyRef}`}
        </Link>
      </blockquote>

      <WhoBar theme={theme} who={who} zh={zh} />

      <ol className="prayer-list">
        {prayers.map((p) => {
          const saved = favs.includes(p.id);
          return (
            <li key={p.id} className="prayer-item">
              <p className="prayer-text">
                {textOf(p)}
                <span className="prayer-ref">
                  {"（参 "}
                  {p.refs.map((r, i) => (
                    <span key={`${r[0]}${r[1]}${r[2]}`}>
                      {i ? "；" : ""}
                      <Link href={prayerRefHref(r)}>
                        {zh(prayerRefSuffix([{ bookId: r[0], chapter: r[1], verseStart: r[2], verseEnd: r[3] }], bookName).replace(/^（参 |）$/g, ""))}
                      </Link>
                    </span>
                  ))}
                  {"）"}
                </span>
              </p>
              {p.scopeNote ? <p className="prayer-scope">{zh(p.scopeNote)}</p> : null}
              <div className="prayer-actions">
                <button type="button" aria-pressed={saved} onClick={() => togglePrayerFav(p.id)}>
                  {zh(saved ? "已收藏" : "收藏")}
                </button>
                <button type="button" onClick={() => copyOne(p)}>{zh("复制")}</button>
              </div>
            </li>
          );
        })}
      </ol>

      {biblePrayers.length ? (
        <section aria-label={zh("圣经里的祷告")}>
          <h2 className="prayer-section-title">{zh("圣经里的祷告")}</h2>
          <p className="prayer-section-lead">{zh("圣经里记下的祷告，照和合本原文，一字不改。")}</p>
          <ul className="prayer-list">
            {biblePrayers.map((b) => (
              <PrayerBibleItem key={b.id} item={b} onNote={flash} />
            ))}
          </ul>
        </section>
      ) : null}

      <div className="prayer-all">
        <button type="button" onClick={copyAll}>{zh("复制整页")}</button>
        <button type="button" onClick={shareAll}>{zh("分享")}</button>
      </div>
      <p className="prayer-foot">{zh(`结尾可以说：${CLOSING}`)}</p>
      <p className="prayer-foot">{zh("本站依和合本经文改写。可以照着默念，也可以用自己的话接着说。")}</p>
      {theme.footerNote ? <p className="prayer-foot">{zh(theme.footerNote)}</p> : null}
      <p className="prayer-toast" role="status" aria-live="polite">{note}</p>
    </ExploreProsePage>
  );
}

function WhoBar({ theme, who, zh }: { theme: PackTheme; who: { name: string; pronoun: PrayerPronounChoice }; zh: (s: string) => string }) {
  if (theme.pronounMode === "self") return null;
  const choices: Array<{ v: PrayerPronounChoice; label: string }> =
    theme.pronounMode === "noun"
      ? []
      : [
          ...(theme.pronounMode === "person" ? [{ v: "self" as const, label: "自己" }] : []),
          { v: "any" as const, label: "他/她" },
          { v: "he" as const, label: "他" },
          { v: "she" as const, label: "她" },
        ];
  const isSelf = who.pronoun === "self";
  return (
    <div className="prayer-who">
      <label>
        <span>{zh(theme.pronounMode === "noun" ? "称呼（可不填，只存在本机）" : "名字（可不填，只存在本机）")}</span>
        <input
          type="text"
          value={who.name}
          maxLength={20}
          disabled={isSelf}
          placeholder={zh(theme.pronounMode === "noun" ? theme.defaultName ?? "" : "填入名字")}
          onChange={(e) => setPrayerWho(theme.id, { name: e.target.value })}
        />
      </label>
      {choices.length ? (
        <div className="prayer-seg" role="radiogroup" aria-label={zh("称呼")}>
          {choices.map((c) => (
            <button key={c.v} type="button" role="radio" aria-checked={who.pronoun === c.v} onClick={() => setPrayerWho(theme.id, { pronoun: c.v })}>
              {zh(c.label)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
