import { MUSEUM_ORIGIN, museumPageHref, useMuseumData, type MuseumShelfItem } from "@/lib/explore/museum-shelf";
import type { LegacyFigureTimelineBookRow, LegacyFigureTimelineEntry } from "@/lib/legacy-figures-timeline-types";

/**
 * 圣经人物库只有一个（D-530）：生平文章在本仓，头像和文物用「看到」博物馆公开的人物表，按编号对上，同一个人只出现一次。
 * 博物馆有、本仓还没写生平的人，排进他首次出现的书卷，点开是博物馆的人物卡。
 */
export type MuseumPersonCard = { cityId: string; cardId: string; note: string; titleZh: string };
export type MuseumPerson = { id: string; nameZh: string; keys: string[]; cards: MuseumPersonCard[] };
export type FigureEntry = LegacyFigureTimelineEntry & { portrait?: string; museumHref?: string };
export type FigureBookRow = Omit<LegacyFigureTimelineBookRow, "figures"> & { figures: FigureEntry[] };

/** 博物馆编号 → 本仓人物页的 slug。逐个对过，不按名字猜，防同名错认（约瑟有两个，雅各有两个）；新写了生平就在这里加一项 */
export const MUSEUM_FIGURE_SLUG: Readonly<Record<string, string>> = {
  david: "david", solomon: "figure-solomon", rehoboam: "figure-rehoboam", ahab: "figure-ahab", amos: "figure-amos",
  hezekiah: "figure-hezekiah", isaiah: "figure-isaiah", zedekiah: "figure-zedekiah", jeremiah: "figure-jeremiah",
  nebuchadnezzar: "figure-nebuchadnezzar", ezekiel: "figure-ezekiel", belshazzar: "figure-belshazzar", daniel: "figure-daniel",
  zerubbabel: "figure-zerubbabel", esther: "figure-esther", mordecai: "figure-mordecai", nehemiah: "figure-nehemiah", noah: "figure-noah",
  abraham: "abraham", jacob: "jacob-patriarch", joseph: "joseph-genesis", moses: "moses", aaron: "figure-aaron",
  pharaoh_exodus: "pharaoh-exodus", joshua: "figure-joshua", rahab: "figure-rahab", samuel: "figure-samuel", elisha: "figure-elisha",
  jesus: "figure-jesus", mary_mother: "mary-mother-of-jesus", joseph_nazareth: "joseph-gospel", john_baptist: "figure-john-the-baptist",
  peter: "figure-peter", john_apostle: "figure-约翰", paul: "paul",
  shishak: "figure-shishak", omri: "figure-omri", mesha: "figure-mesha", jehu: "figure-jehu", joram_israel: "figure-joram-israel",
  ahaziah_judah: "figure-ahaziah-judah", hazael: "figure-hazael", ahaz: "figure-ahaz", sennacherib: "figure-sennacherib",
  shebna: "figure-shebna", jehoiachin: "figure-jehoiachin", cyrus: "figure-cyrus", darius: "figure-darius", ahasuerus: "figure-ahasuerus",
  sanballat: "figure-sanballat", asenath: "figure-asenath", bezalel: "figure-bezalel", pharaoh_oppression: "figure-pharaoh-oppression",
  hannah: "figure-hannah", eli: "figure-eli", herod_great: "figure-herod-great", herod_antipas: "figure-herod-antipas",
  matthew: "figure-matthew", pilate: "figure-pilate", caiaphas: "figure-caiaphas", trophimus: "figure-trophimus", jason: "figure-jason",
  gallio: "figure-gallio", dionysius: "figure-dionysius", erastus: "figure-erastus",
};

/** 「看到」的书卷编号 → 本仓，只列去掉大小写后仍不同的 */
const MUSEUM_BOOK_ID: Readonly<Record<string, string>> = {
  JOSH: "JOS", JUDG: "JDG", RUTH: "RUT", "1SAM": "1SA", "2SAM": "2SA", "1KGS": "1KI", "2KGS": "2KI", "1CHR": "1CH", "2CHR": "2CH",
  EZRA: "EZR", ESTH: "EST", PS: "PSA", PROV: "PRO", ECCL: "ECC", SONG: "SNG", EZEK: "EZK", JOEL: "JOL", AMOS: "AMO", OBAD: "OBA",
  JONAH: "JON", NAH: "NAM", ZEPH: "ZEP", ZECH: "ZEC", MATT: "MAT", MARK: "MRK", LUKE: "LUK", JOHN: "JHN", ACTS: "ACT", PHIL: "PHP",
};

export function museumPersonBookId(person: MuseumPerson): string {
  const book = (person.keys[0] ?? "").split(":")[0]!.toUpperCase();
  return MUSEUM_BOOK_ID[book] ?? book;
}

export function parseMuseumPeople(raw: unknown): MuseumPerson[] | null {
  const list = (raw as { people?: unknown } | MuseumPerson[] | null) ?? null;
  const people = Array.isArray(list) ? list : (list as { people?: unknown } | null)?.people;
  if (!Array.isArray(people)) return null;
  const ok = (people as MuseumPerson[]).filter(
    (p) => /^[a-z0-9_]+$/.test(p?.id ?? "") && p.nameZh && Array.isArray(p.keys) && p.keys.length > 0 && Array.isArray(p.cards),
  );
  return ok.length ? ok : null;
}

export function useMuseumPeople(enabled = true): MuseumPerson[] | null {
  return useMuseumData("/data/packs/archaeology/people.json", "askbible:museum-people:v1", parseMuseumPeople, enabled);
}

export function museumPortrait(person: MuseumPerson): string {
  return `${MUSEUM_ORIGIN}/museum-thumbs/people/${person.id}.webp`;
}

export function museumCardThumb(card: MuseumPersonCard): string {
  return `${MUSEUM_ORIGIN}/museum-thumbs/cards/${card.cardId}.webp`;
}

export function museumCardHref(card: MuseumPersonCard): string {
  return museumPageHref(`card:${card.cityId}:${card.cardId}`);
}

export function museumPersonOfFigure(people: readonly MuseumPerson[] | null, slug: string): MuseumPerson | null {
  return people?.find((p) => MUSEUM_FIGURE_SLUG[p.id] === slug) ?? null;
}

/** withExtras：补上只有博物馆才有的人；博物馆只有中文，英文界面传 false */
export function mergeMuseumPeople(
  rows: readonly LegacyFigureTimelineBookRow[],
  people: readonly MuseumPerson[] | null,
  withExtras: boolean,
): FigureBookRow[] {
  if (!people) return rows.map((r) => ({ ...r }));
  const bySlug = new Map(people.map((p) => [MUSEUM_FIGURE_SLUG[p.id], p]));
  const extras = withExtras ? people.filter((p) => !MUSEUM_FIGURE_SLUG[p.id]) : [];
  return rows.map((row) => ({
    ...row,
    figures: [
      ...row.figures.map((f): FigureEntry => {
        const person = bySlug.get(f.slug);
        return person ? { ...f, portrait: museumPortrait(person) } : f;
      }),
      ...extras
        .filter((p) => museumPersonBookId(p) === row.bookId)
        .map((p): FigureEntry => ({
          id: `museum-${p.id}`,
          slug: "",
          displayNameZh: p.nameZh,
          englishName: "",
          characterRoleZh: "相关人物",
          linkedArticleSlug: "",
          profileStatus: "museum",
          articleTitle: null,
          portrait: museumPortrait(p),
          museumHref: museumPageHref(`person:${p.keys[0]}`),
        })),
    ],
  }));
}

/** 探索页货架上的人物：有生平文章的开人物页，其余开博物馆人物卡 */
export function shelfPersonHref(item: MuseumShelfItem): string {
  const slug = MUSEUM_FIGURE_SLUG[/\/people\/([a-z0-9_]+)\.webp$/.exec(item.image)?.[1] ?? ""];
  return slug ? `/explore/figures/${slug}` : museumPageHref(item.open);
}
