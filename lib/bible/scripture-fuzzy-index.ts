import { scanTokens } from "@/lib/bible/scripture-fuzzy-tokens";

export type FuzzyScriptureBooks = Record<string, string[][]>;

export type FuzzyScriptureHit = {
  bookId: string;
  chapter: number;
  verse: number;
  text: string;
  /** 一句话跨了几节时，最后一节的节号。 */
  verseEnd?: number;
  /** 0–1，越大越像。 */
  score: number;
  /** 经文原文里对上的字的位置 [起, 止)，供高亮。 */
  marks: Array<[number, number]>;
};

export type FuzzyScriptureFilter = (bookId: string, chapter: number) => boolean;

export type FuzzyScriptureIndex = {
  n: number;
  bookIds: string[];
  verseBook: Uint8Array;
  verseChapter: Uint16Array;
  verseNumber: Uint16Array;
  texts: string[];
  /** 所有节的记号首尾相接；第 i 节是 [verseStart[i], verseStart[i+1])。 */
  tokenFlat: Uint16Array | Uint32Array;
  verseStart: Int32Array;
  vocab: Map<string, number>;
  vocabList: string[];
  /** 倒排表首尾相接；记号 id 的节列表是 [postingStart[id], postingStart[id+1])。 */
  postingFlat: Int32Array;
  postingStart: Int32Array;
};

export function verseTokens(index: FuzzyScriptureIndex, vid: number): Uint16Array | Uint32Array {
  return index.tokenFlat.subarray(index.verseStart[vid]!, index.verseStart[vid + 1]!);
}

export function postingCount(index: FuzzyScriptureIndex, id: number): number {
  return index.postingStart[id + 1]! - index.postingStart[id]!;
}

export function buildFuzzyScriptureIndex(books: FuzzyScriptureBooks, orderedBookIds: string[]): FuzzyScriptureIndex {
  const builder = createFuzzyScriptureIndexBuilder(books, orderedBookIds);
  while (builder.step()) {
    /** 一次建完。 */
  }
  return builder.finish();
}

/**
 * 分卷建索引：每次 `step()` 建一卷，返回是否还有剩；浏览器里在空闲时一卷一卷建，不卡界面。
 */
export function createFuzzyScriptureIndexBuilder(
  books: FuzzyScriptureBooks,
  orderedBookIds: string[],
): { step: () => boolean; finish: () => FuzzyScriptureIndex } {
  const bookIds = orderedBookIds.filter((id) => Array.isArray(books[id]));
  let maxTokens = 0;
  let verseCount = 0;
  for (const bookId of bookIds) {
    for (const verses of books[bookId]!) {
      if (!verses) continue;
      for (const text of verses) {
        if (!text) continue;
        maxTokens += text.length;
        verseCount += 1;
      }
    }
  }

  const vocab = new Map<string, number>();
  const hanIds = new Map<number, number>();
  const vocabList: string[] = [];
  const verseBook = new Uint8Array(verseCount);
  const verseChapter = new Uint16Array(verseCount);
  const verseNumber = new Uint16Array(verseCount);
  const verseStart = new Int32Array(verseCount + 1);
  const texts: string[] = new Array(verseCount);
  let flat = new Uint32Array(maxTokens);
  let df = new Int32Array(1024);
  let lastSeen = new Int32Array(1024).fill(-1);
  let pos = 0;
  let vid = 0;

  const add = (id: number) => {
    flat[pos++] = id;
    if (lastSeen[id] !== vid) {
      lastSeen[id] = vid;
      df[id] += 1;
    }
  };
  const newId = (tok: string) => {
    const id = vocabList.length;
    vocab.set(tok, id);
    vocabList.push(tok);
    if (id >= df.length) {
      const nextDf = new Int32Array(df.length * 2);
      nextDf.set(df);
      df = nextDf;
      const nextSeen = new Int32Array(lastSeen.length * 2).fill(-1);
      nextSeen.set(lastSeen);
      lastSeen = nextSeen;
    }
    return id;
  };
  const onHan = (code: number) => {
    let id = hanIds.get(code);
    if (id === undefined) {
      id = newId(String.fromCodePoint(code));
      hanIds.set(code, id);
    }
    add(id);
  };
  const onWord = (word: string) => {
    let id = vocab.get(word);
    if (id === undefined) id = newId(word);
    add(id);
  };

  let nextBook = 0;
  const step = (): boolean => {
    if (nextBook >= bookIds.length) return false;
    const b = nextBook;
    nextBook += 1;
    const chapters = books[bookIds[b]!]!;
    for (let c = 0; c < chapters.length; c += 1) {
      const verses = chapters[c] ?? [];
      for (let v = 0; v < verses.length; v += 1) {
        const text = verses[v];
        if (!text) continue;
        verseStart[vid] = pos;
        scanTokens(text, onHan, onWord);
        verseBook[vid] = b;
        verseChapter[vid] = c + 1;
        verseNumber[vid] = v + 1;
        texts[vid] = text;
        vid += 1;
      }
    }
    return nextBook < bookIds.length;
  };

  const finish = (): FuzzyScriptureIndex => {
    while (step()) {
      /** 没建完的卷先补完。 */
    }
    verseStart[vid] = pos;

    const vocabSize = vocabList.length;
    const postingStart = new Int32Array(vocabSize + 1);
    for (let id = 0; id < vocabSize; id += 1) postingStart[id + 1] = postingStart[id]! + df[id]!;
    const postingFlat = new Int32Array(postingStart[vocabSize]!);
    const fill = postingStart.slice(0, vocabSize);
    lastSeen.fill(-1);
    for (let v = 0; v < vid; v += 1) {
      for (let k = verseStart[v]!; k < verseStart[v + 1]!; k += 1) {
        const id = flat[k]!;
        if (lastSeen[id] === v) continue;
        lastSeen[id] = v;
        postingFlat[fill[id]!++] = v;
      }
    }

    const tokenFlat = vocabSize > 0xffff ? flat.slice(0, pos) : Uint16Array.from(flat.subarray(0, pos));
    flat = new Uint32Array(0);
    return {
      n: vid,
      bookIds,
      verseBook,
      verseChapter,
      verseNumber,
      texts,
      tokenFlat,
      verseStart,
      vocab,
      vocabList,
      postingFlat,
      postingStart,
    };
  };

  return { step, finish };
}
