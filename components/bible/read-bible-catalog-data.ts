import type { BibleCatalogSection } from "@/components/shared/bible-catalog/bible-catalog";
import { formatBibleBookHistoryEraLabelZh } from "@/lib/bible/bible-book-history-era";
import { bookGenreFor } from "@/lib/bible/book-guide/genres";
import { getScriptureCanonCatalogSectionsClient } from "@/lib/bible/scripture-canon-catalog-client";
import { scriptureBooks, testamentForBookNumber } from "@/lib/bible/scripture-books";
import type { AppLocale } from "@/lib/i18n/config";
import { canonSectionTheme } from "@/lib/read/canon-section-theme";

const chaptersByBookId = new Map(scriptureBooks.map((b) => [b.bookId, b.chapters]));

/**
 * 共用目录组件（components/shared/bible-catalog）要的书卷数据，由寻到现有真源拼成：
 * 正典分段、书卷名、章数、简介、文体、记事年代（记事起始年，非成书年份）、分类色。分发给兄弟仓库的数据文件也由它生成（scripts/sync-shared-ui.ts）。
 */
export function buildBibleCatalogSections(locale: AppLocale): BibleCatalogSection[] {
  const en = locale === "en";
  return getScriptureCanonCatalogSectionsClient(locale).map((section) => {
    const testament = testamentForBookNumber(section.books[0]?.bookNumber ?? 1);
    return {
      id: section.sectionId,
      title: section.title,
      testament,
      accent: canonSectionTheme(section.sectionId, testament).accent,
      books: section.books.map((book) => {
        const genre = bookGenreFor(book.bookId);
        return {
          id: book.bookId,
          number: book.bookNumber,
          name: book.bookName,
          chapters: chaptersByBookId.get(book.bookId) ?? 0,
          summary: book.summary,
          tags: genre ? [genre.primary, ...genre.also].map((g) => (en ? g.en : g.zh)) : [],
          // 英文版暂不显示年代（现有信息架构），中文带「记事年代」标签避免误读为成书年份
          era: en ? "" : formatBibleBookHistoryEraLabelZh(book.bookId),
        };
      }),
    };
  });
}
