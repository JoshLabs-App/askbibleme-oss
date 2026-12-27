import type { PsalmScriptureRef } from "./psalms-guide";

/**
 * 诗篇的读法与诗的文体形式（总览页「怎样读诗篇」「诗的文体形式」两段的唯一数据源）。
 * 措辞自写；例子只给经文出处，点开读原文。
 */

export type PsalmReadingTip = { zh: string; en: string };

export const PSALM_READING_TIPS: readonly PsalmReadingTip[] = [
  {
    zh: "先看标题：谁写的、在什么场合、交给谁怎样唱。标题是读这篇诗的第一条线索。",
    en: "Start with the title: who wrote it, on what occasion, and how it was sung. It is your first clue.",
  },
  {
    zh: "认出类型，再问它要带你做什么：哀求、认罪、称谢、赞美，还是安静默想。",
    en: "Name the type, then ask what it leads you to do: plead, confess, give thanks, praise or meditate.",
  },
  {
    zh: "两行一组地读：看第二行是在换句话说、在对比，还是把意思往前推。",
    en: "Read line pairs together: is the second line restating, contrasting or moving the thought forward?",
  },
  {
    zh: "找转折点：哀歌常在「但」「然而」的地方，从诉苦转向信靠。",
    en: "Find the turn: laments often swing from complaint to trust at a \"but\".",
  },
  {
    zh: "留意画面：牧者、磐石、溪水、山寨，先想画面，再想它说的是神怎样待人。",
    en: "Picture the images (shepherd, rock, streams, fortress) before drawing the lesson.",
  },
  {
    zh: "读出声、慢下来：诗篇本是唱的，遇到「细拉」就停一停。",
    en: "Read aloud and slowly; these were songs. Pause at \"Selah\".",
  },
  {
    zh: "用它祷告：借诗人的话，把自己此刻的处境带到神面前。",
    en: "Pray it: borrow the psalmist's words for your own situation.",
  },
  {
    zh: "放回整本圣经：君王诗和许多诗句在新约被引用，指向基督。",
    en: "Read it with the whole Bible: royal psalms and many lines are quoted in the New Testament about Christ.",
  },
];

export type PsalmPoeticFormId =
  | "parallel_same"
  | "parallel_contrast"
  | "parallel_step"
  | "imagery"
  | "personify"
  | "refrain"
  | "acrostic"
  | "selah"
  | "title_terms";

export type PsalmPoeticForm = {
  id: PsalmPoeticFormId;
  zh: string;
  en: string;
  aboutZh: string;
  aboutEn: string;
  example: PsalmScriptureRef;
};

const psa = (chapter: number, verse: number, endVerse?: number): PsalmScriptureRef => ({
  bookId: "PSA",
  chapter,
  verse,
  ...(endVerse != null ? { endVerse } : {}),
});

export const PSALM_POETIC_FORMS: readonly PsalmPoeticForm[] = [
  {
    id: "parallel_same",
    zh: "同义平行",
    en: "Echoing lines",
    aboutZh: "第二行换一种说法，再说一次第一行的意思，让人多看一面。",
    aboutEn: "The second line says the first again in other words.",
    example: psa(19, 1),
  },
  {
    id: "parallel_contrast",
    zh: "反义平行",
    en: "Contrasting lines",
    aboutZh: "两行用相反的事对照，把道理说得更分明，智慧诗最常见。",
    aboutEn: "Two lines set opposites side by side; common in wisdom psalms.",
    example: psa(1, 6),
  },
  {
    id: "parallel_step",
    zh: "递进平行",
    en: "Building lines",
    aboutZh: "后一行把前一行补足或推进一步，意思一层一层加深。",
    aboutEn: "Each line completes or advances the one before it.",
    example: psa(1, 1),
  },
  {
    id: "imagery",
    zh: "意象与比喻",
    en: "Images and metaphors",
    aboutZh: "用牧者、磐石、山寨、盾牌这些画面讲神，不用长篇解释。",
    aboutEn: "Shepherd, rock, fortress and shield picture who God is.",
    example: psa(18, 2),
  },
  {
    id: "personify",
    zh: "拟人与夸张",
    en: "Personification",
    aboutZh: "让江河拍手、众山欢呼，把情感放大，邀请全地一起敬拜。",
    aboutEn: "Rivers clap and mountains sing, magnifying the feeling.",
    example: psa(98, 8),
  },
  {
    id: "refrain",
    zh: "叠句",
    en: "Refrains",
    aboutZh: "同一句话反复出现，把诗分段，也把重点一再敲进心里。",
    aboutEn: "A repeated line divides the poem and drives home its point.",
    example: psa(42, 5),
  },
  {
    id: "acrostic",
    zh: "字母诗",
    en: "Acrostics",
    aboutZh: "按希伯来字母顺序起句，像从头到尾的完整默想，第 119 篇每段八节同一字母。",
    aboutEn: "Lines follow the Hebrew alphabet; Psalm 119 gives eight verses to each letter.",
    example: psa(119, 1, 8),
  },
  {
    id: "selah",
    zh: "细拉",
    en: "Selah",
    aboutZh: "多半是唱诗时的停顿或间奏记号，意思已不确定。读到时可以停下来想一想。",
    aboutEn: "Probably a musical pause; its exact meaning is uncertain.",
    example: psa(3, 2),
  },
  {
    id: "title_terms",
    zh: "标题里的用语",
    en: "Words in the titles",
    aboutZh: "「交与伶长」是交给诗班长；「训诲诗」「金诗」「流离歌」是诗的种类；还有乐器和曲调的注记。",
    aboutEn: "Notes for the choir leader, kinds of song (maskil, miktam) and tunes or instruments.",
    example: psa(4, 1),
  },
];
