import { ExploreParchmentChrome } from "@/components/explore/ExploreParchmentChrome";
import { StoryBiblePage } from "@/components/story-bible/StoryBiblePage";
import { sitePageTitle } from "@/lib/site-metadata-defaults";

export const metadata = {
  title: sitePageTitle("故事版圣经"),
  description: "像听人讲故事一样，一章一章听圣经。从约翰福音开始，陆续增加。",
};

export default function ExploreStoryRoutePage() {
  return (
    <ExploreParchmentChrome columnClassName="read-bible-parchment-column--story">
      <StoryBiblePage />
    </ExploreParchmentChrome>
  );
}
