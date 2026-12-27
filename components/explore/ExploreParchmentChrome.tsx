import type { ReactNode } from "react";
import { ScriptureChrome } from "@/components/scripture/ScriptureChrome";

type Props = {
  children: ReactNode;
  /** 宽屏要放宽版心的页面传自己的列样式（如故事版目录） */
  columnClassName?: string;
};

/** 探索区与 /read 共用羊皮卷底、顶栏与滚动区（scroll mask 与读经 Tab 一致）。 */
export function ExploreParchmentChrome({ children, columnClassName }: Props) {
  return (
    <ScriptureChrome scrollHome parchmentColumnClassName={columnClassName}>
      <div className="explore-parchment-root">{children}</div>
    </ScriptureChrome>
  );
}
