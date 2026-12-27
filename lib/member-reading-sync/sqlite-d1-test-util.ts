import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

// vite 2.x 不认 node:sqlite，用 require 加载
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

/** 同步服务测试用的内存数据库：照正式库的 schema.sql 建表，接口和 D1 一样 */
export function createSqliteD1() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(fs.readFileSync(path.resolve(__dirname, "../../workers/askbible-sync/schema.sql"), "utf8"));
  const stmt = (sql: string, bound: unknown[] = []): any => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    first: async () => (sqlite.prepare(sql).get(...(bound as never[])) as object) ?? null,
    run: async () => {
      const r = sqlite.prepare(sql).run(...(bound as never[]));
      return { success: true, meta: { changes: Number(r.changes) } };
    },
    all: async () => ({ success: true, results: sqlite.prepare(sql).all(...(bound as never[])) }),
  });
  return {
    sqlite,
    prepare: (sql: string) => stmt(sql),
    async batch(list: any[]) {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const s of list) out.push(await s.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
