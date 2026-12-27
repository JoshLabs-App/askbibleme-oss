"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import "@/components/bible/ReadGuideChip.css";
import "@/components/bible/ReadBookGuide.css";
import {
  BOOK_GUIDE_TOPICS,
  type BookGuideTopic,
  bookGuideHref,
  pickGuideCopy,
} from "@/components/bible/ReadBookGuide-parts";
import { GuideGenres, GuideProphets, GuideProverbs } from "@/components/bible/ReadBookGuideSections-a";
import { GuideEpistles, GuideGospels, GuideOutlines } from "@/components/bible/ReadBookGuideSections-b";
import { GuideDoctrine } from "@/components/bible/ReadBookGuideSections-doctrine";
import { GuideHeresy } from "@/components/bible/ReadBookGuideSections-heresy";
import { GuideOrigins } from "@/components/bible/ReadBookGuideSections-origins";
import { DOCTRINE_LEAD } from "@/lib/bible/book-guide/doctrine";
import { useLocale } from "@/components/i18n/LocaleProvider";

const TOPIC_COPY: Record<BookGuideTopic, { zh: string; en: string; leadZh: string; leadEn: string }> = {
  origins: {
    zh: "圣经的来历",
    en: "How the Bible came to be",
    leadZh: "圣经不是一个人一次写成的。前后一千多年，神兴起一个又一个人，一代接一代写下来。圣经里最早记着奉神吩咐动笔的，是摩西。",
    leadEn: "The Bible was not written by one person at one time. Over more than a thousand years God raised up one writer after another. The first the Bible shows writing at God's command is Moses.",
  },
  genres: {
    zh: "圣经的八种文体",
    en: "The genres of Scripture",
    leadZh: "圣经是一座图书馆：有律法、故事、诗歌、智慧、先知、福音、书信和启示。先认出手上这卷是哪一种，就知道该怎样读。",
    leadEn: "The Bible is a library of law, story, poetry, wisdom, prophecy, gospel, letters and apocalypse. Know which one you hold and you know how to read it.",
  },
  proverbs: {
    zh: "箴言导读",
    en: "Proverbs guide",
    leadZh: "箴言按作者分成几段，前九章是父亲劝儿子的长篇，10 章起才是一句一句的短箴言。下面也按主题把散在各处的箴言收在一起。",
    leadEn: "Proverbs falls into sections by author: chapters 1–9 are a father's long appeals, and short sayings start at chapter 10. Below, scattered sayings are gathered by topic.",
  },
  prophets: {
    zh: "先知书时间线",
    en: "Prophets timeline",
    leadZh: "先知是在具体的年代、对具体的王和百姓说话。把每位先知放回列王纪、历代志、以斯拉记、尼希米记的历史里，信息就清楚了。",
    leadEn: "Each prophet spoke to particular kings and people. Put them back into Kings, Chronicles, Ezra and Nehemiah and their message comes into focus.",
  },
  epistles: {
    zh: "书信一览",
    en: "The letters",
    leadZh: "每封书信都是写给真实的人、为真实的问题写的。保罗的信按他在使徒行传里的行程排开，其余是写给众教会的普通书信。",
    leadEn: "Every letter was written to real people about real problems. Paul's letters follow his journeys in Acts; the rest are general letters.",
  },
  gospels: {
    zh: "四福音对照",
    en: "Gospel harmony",
    leadZh: "同一件事，四卷福音书常常各记一笔。对照着读，可以看出每位作者留意的重点。下面也列出耶稣的比喻和神迹。",
    leadEn: "The Gospels often tell the same event; reading them side by side shows what each writer stresses. Below are Jesus' parables and miracles.",
  },
  outlines: {
    zh: "书卷结构图",
    en: "Book outlines",
    leadZh: "约伯记、传道书、启示录篇幅长、线索多，先看清大段落，读到哪一章都知道自己在哪里。",
    leadEn: "Job, Ecclesiastes and Revelation are long and layered. See the big sections first and you'll always know where you are.",
  },
  doctrine: {
    zh: "神学辨正",
    en: "Sorting out doctrine",
    leadZh: DOCTRINE_LEAD.zh,
    leadEn: DOCTRINE_LEAD.en,
  },
  heresy: {
    zh: "异端辨识",
    en: "Recognizing error",
    leadZh: "每个问题都先看圣经怎么说，再把偏离的说法放到经文旁边对照。下面四个问题：耶稣是谁，三位一体，人怎样得救，圣经够不够用。",
    leadEn: "Each question starts with what Scripture says, then sets the deviating claim beside the verses. Four questions here: who Jesus is, the Trinity, how a person is saved, and whether Scripture is sufficient.",
  },
};

function useHashScroll() {
  const [hash, setHash] = useState("");
  useEffect(() => {
    const sync = () => setHash(decodeURIComponent(window.location.hash.replace(/^#/, "")));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (!hash) return;
    const t = window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }), 120);
    return () => window.clearTimeout(t);
  }, [hash]);
  return hash;
}

/** /read/guide/<topic>：来历、文体、箴言、先知、书信、福音书、结构七页共用的外壳 */
export function ReadBookGuidePage({ topic }: { topic: BookGuideTopic }) {
  const { locale } = useLocale();
  const router = useRouter();
  const hash = useHashScroll();
  const tx = (zh: string, en: string) => pickGuideCopy(zh, en, locale);
  const copy = TOPIC_COPY[topic];

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push("/read");
  };

  return (
    <div className="book-guide-page">
      <button type="button" className="book-guide-back" onClick={goBack}>
        <span aria-hidden className="book-guide-back-arrow">‹</span>
        {tx("返回", "Back")}
      </button>
      <header className="book-guide-head">
        <h1 className="ab-page-title">{tx(copy.zh, copy.en)}</h1>
        <p className="book-guide-lead">{tx(copy.leadZh, copy.leadEn)}</p>
      </header>
      <nav className="book-guide-nav" aria-label={tx("书卷导读", "Book guides")}>
        {BOOK_GUIDE_TOPICS.map((t) => (
          <Link key={t} href={bookGuideHref(t)} className="book-guide-chip" aria-current={t === topic ? "page" : undefined}>
            {tx(TOPIC_COPY[t].zh, TOPIC_COPY[t].en)}
          </Link>
        ))}
        <Link href="/read/psalms" className="book-guide-chip">
          {tx("诗篇总览", "Psalms overview")}
        </Link>
      </nav>
      {topic === "origins" ? <GuideOrigins active={hash} /> : null}
      {topic === "genres" ? <GuideGenres active={hash} /> : null}
      {topic === "proverbs" ? <GuideProverbs active={hash} /> : null}
      {topic === "prophets" ? <GuideProphets active={hash} /> : null}
      {topic === "epistles" ? <GuideEpistles active={hash} /> : null}
      {topic === "gospels" ? <GuideGospels /> : null}
      {topic === "outlines" ? <GuideOutlines active={hash} /> : null}
      {topic === "doctrine" ? <GuideDoctrine /> : null}
      {topic === "heresy" ? <GuideHeresy /> : null}
    </div>
  );
}
