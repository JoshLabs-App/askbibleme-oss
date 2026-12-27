import "../read/read-chapter-surfaces.css";
import { ExploreHomeContent } from "@/components/explore/ExploreHomeContent";
import { ExploreParchmentChrome } from "@/components/explore/ExploreParchmentChrome";
import { sitePageTitle } from "@/lib/site-metadata-defaults";

export const metadata = {
  title: sitePageTitle("探索"),
  description: "更多小惊喜正在路上；也可从这儿打开祷告与经文。",
};

export default function ExplorePage() {
  return (
    <ExploreParchmentChrome>
      <ExploreHomeContent />
    </ExploreParchmentChrome>
  );
}
