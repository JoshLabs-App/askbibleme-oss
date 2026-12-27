// 把 data/book-authorship.json 的作者句、成书背景、读者写进全书导读源 data/chapter-context/intros/*.json（一次性套用；之后以对照表为准，门禁 check-book-authorship 防回退）
import fs from "node:fs";
const t = JSON.parse(fs.readFileSync("data/book-authorship.json", "utf8")).books;
for (const [id, b] of Object.entries(t)) {
  const f = `data/chapter-context/intros/${id}.json`;
  const j = JSON.parse(fs.readFileSync(f, "utf8"));
  j.author = b.short; j.date = b.date; j.to = b.to;
  fs.writeFileSync(f, JSON.stringify(j));
}
console.log("已套用", Object.keys(t).length);
