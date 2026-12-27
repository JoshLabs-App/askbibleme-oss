/**
 * 复制纯文本：先走 Clipboard API；App 壳（自定义协议页）里它可能不存在或被拒，
 * 再退回隐藏 textarea + execCommand("copy")。须在点按手势里同步调用。
 */
function copyViaTextarea(text: string): boolean {
  if (typeof document === "undefined") return false;
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.left = "0";
  ta.style.opacity = "0";
  ta.style.pointerEvents = "none";
  document.body.appendChild(ta);
  try {
    ta.select();
    ta.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    ta.remove();
  }
}

export async function copyPlainText(text: string): Promise<boolean> {
  if (!text) return false;
  const clip = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (!clip?.writeText) return copyViaTextarea(text);
  try {
    await clip.writeText(text);
    return true;
  } catch {
    return copyViaTextarea(text);
  }
}
