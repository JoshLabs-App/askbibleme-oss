import Link from "next/link";
import { ShellMaterialIcon } from "@/components/shell/ShellMaterialIcon";
import "./explore-light-modules.css";

/** 探索首页每一块的标题行；有整页的在右边放「全部」 */
export function ExploreSectionHead({ title, href, more }: { title: string; href?: string; more?: string }) {
  return (
    <header className="explore-section-head">
      <h2>{title}</h2>
      {href ? (
        <Link href={href} className="explore-section-more" aria-label={`${title} ${more}`}>
          {more}
          <ShellMaterialIcon name="chevron-right" size={16} color="currentColor" />
        </Link>
      ) : null}
    </header>
  );
}
