import { ExploreMuseumPage } from "@/components/explore/ExploreMuseumPage";
import { ShellTemplateChromeLayout } from "@/components/shell/ShellTemplateChromeLayout";
import { sitePageTitle } from "@/lib/site-metadata-defaults";

export const metadata = {
  title: sitePageTitle("圣经博物馆"),
  description: "圣经里的人物、出土文物与经文场景，每件写明出处和现藏地。",
};

export default function ExploreMuseumRoutePage() {
  return (
    <ShellTemplateChromeLayout contentClassName="gap-0" immersive>
      <ExploreMuseumPage />
    </ShellTemplateChromeLayout>
  );
}
