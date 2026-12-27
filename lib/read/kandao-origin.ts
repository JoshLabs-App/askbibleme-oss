/** 单独成文件：底栏每页都要验来源，不该为此带上 10KB 的地图章节索引（D-517） */
export function isKandaoMessageOrigin(origin: string): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" && (parsed.hostname === "kd.askbible.me" || parsed.hostname.endsWith(".askbible.me"));
  } catch {
    return false;
  }
}
