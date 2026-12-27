/**
 * 讲稿 md ＋ 录音时间表 → 网上看的文字稿：{ title, parts: [{ h, bible?, p: [[开始秒, 文字]] }] }。
 * 逐字核对讲稿和实际录的那一版，对不上就报错，免得网上的文字和听到的不一样。
 */
const bare = (s) => s.replace(/[^\p{Script=Han}0-9A-Za-z]/gu, "");
const spoken = (s) => bare(s.replace(/^第[一二三四五六七八九十、]+节。/, ""));

export function buildScript(md, cues, title) {
  const body = md.slice(md.indexOf("---\n") + 4);
  const parts = [];
  let i = 0;
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line || (line.startsWith("（") && line.endsWith("）"))) continue; // 音效注记
    if (line.startsWith("## ")) {
      const name = line.slice(3);
      const bible = /^(经文|全篇朗读|全信朗读)/.test(name);
      parts.push({ h: name.startsWith("经文") ? "圣经原文" : name === "带到下一章" ? "" : name, ...(bible ? { bible } : {}), p: [] });
      continue;
    }
    const want = bare(line.replace(/（\d+(?:–\d+)? 节）$/, ""));
    const start = cues[i]?.start;
    let got = "";
    while (got.length < want.length && i < cues.length) got += spoken(cues[i++].text);
    if (got !== want) throw new Error(`《${title}》讲稿和录音对不上：${line.slice(0, 24)}`);
    parts.at(-1).p.push([start, line.replaceAll("「", "“").replaceAll("」", "”")]);
  }
  if (i !== cues.length) throw new Error(`《${title}》录音比讲稿多 ${cues.length - i} 段`);
  return { title, parts: parts.filter((x) => x.p.length) };
}

/**
 * 潮语讲古版（D-535）：录音时间表里已有潮语、普通话对照、谁在说。同一节同一个人连着说的并成一段，人物的话加引号。
 * p 里每段是 [开始秒, 潮语, 普通话]。
 */
export function buildTeochewScript(cues, title) {
  const heading = (verse) => (verse === "书卷" ? "" : verse === "承上" ? "上一集" : verse === "启下" ? "下一集" : "这一章");
  const parts = [];
  let last = null;
  for (const c of cues) {
    if (!c.text || !c.zh || !(c.start >= 0)) throw new Error(`《${title}》时间表缺字：${JSON.stringify(c)}`);
    const h = heading(c.verse);
    if (parts.at(-1)?.h !== h) parts.push({ h, p: [] });
    const same = last && last.verse === c.verse && last.role === c.role && parts.at(-1).p.length > 0;
    if (same) {
      const p = parts.at(-1).p.at(-1);
      p[1] += c.text;
      p[2] += c.zh;
    } else parts.at(-1).p.push([c.start, c.text, c.zh, c.role]);
    last = c;
  }
  const say = (s, role) => (role === "讲" ? s : `“${s}”`);
  return { title, parts: parts.map(({ h, p }) => ({ h, p: p.map(([t, a, b, role]) => [t, say(a, role), say(b, role)]) })) };
}
