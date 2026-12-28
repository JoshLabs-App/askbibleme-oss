import { useEffect, useState } from "react";

/** 地图拉到星空（kd iframe 发 kandao:stage-tone=cosmic，KandaoMapStage 写 html[data-shell-bottom-tone]）时
 *  自动收起下面的媒体栏（播放坞 + 底栏），免得挡住星空自己的播放控制；只在进入星空那一刻收一次，
 *  星空里手动展开不会被立刻收回，离开星空恢复进入前的样子（JOSHUA 2026-12-27）。
 *  从 HomeShellFloatingRouteNav 拆出（单文件 800 行门禁）。 */
export function useCosmicMediaBar(placement: string) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (placement !== "fixedShell") return;
    const root = document.documentElement;
    let wasCosmic = root.getAttribute("data-shell-bottom-tone") === "cosmic";
    if (wasCosmic) setCollapsed(true);
    const observer = new MutationObserver(() => {
      const cosmic = root.getAttribute("data-shell-bottom-tone") === "cosmic";
      if (cosmic && !wasCosmic) setCollapsed(true);
      if (!cosmic && wasCosmic) setCollapsed(false);
      wasCosmic = cosmic;
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-shell-bottom-tone"] });
    return () => observer.disconnect();
  }, [placement]);
  return [collapsed, setCollapsed] as const;
}

export function CosmicMediaBarButton({ locale, onShow }: { locale: string; onShow: () => void }) {
  return (
    <button
      type="button"
      onClick={onShow}
      aria-label={locale === "en" ? "Show media bar" : locale === "zh-TW" ? "展開媒體欄" : "展开媒体栏"}
      className="pointer-events-auto fixed right-3 z-30 rounded-full border border-[rgb(var(--ab-c-gold-rgb)/0.35)] bg-[rgb(var(--ab-c-ink-900-rgb)/0.72)] px-3 py-1.5 text-xs text-[var(--ab-c-cream-100)] shadow-[0_4px_14px_rgb(0_0_0/0.35)]"
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))" }}
    >
      {locale === "en" ? "Media ⌃" : locale === "zh-TW" ? "媒體欄 ⌃" : "媒体栏 ⌃"}
    </button>
  );
}
