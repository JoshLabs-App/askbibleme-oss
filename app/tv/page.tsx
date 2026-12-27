import { readBibleTranslationRegistry } from "@/lib/bible/providers/registry";
import type { Metadata } from "next";
import { TvScreen } from "@/components/tvscreen/TvScreen";
import { toTvScenes } from "@/components/tvscreen/tv-scenes";
import { readNatureSettings } from "@/lib/nature/read-nature-settings";
import { sitePageTitle } from "@/lib/site-metadata-defaults";

export const metadata: Metadata = {
  title: sitePageTitle("电视"),
  description: "电视专用：全屏自然影像、金句与音乐，遥控器数字键操作。",
};

export const dynamic = "force-dynamic";

export default async function TvPage() {
  const settings = await readNatureSettings(process.cwd());
  const translations = readBibleTranslationRegistry(process.cwd()).translations.filter((t) => t.enabled !== false && /^(zh|en)/.test(t.language)).map(({ id, labelZh, labelEn, language }) => ({ id, labelZh, labelEn, language }));
  return <TvScreen videos={toTvScenes(settings)} translations={translations} />;
}
