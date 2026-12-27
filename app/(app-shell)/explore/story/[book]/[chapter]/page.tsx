import { ExploreParchmentChrome } from "@/components/explore/ExploreParchmentChrome";
import { StoryScriptPage } from "@/components/story-bible/StoryScriptPage";
import { sitePageTitle } from "@/lib/site-metadata-defaults";

export const metadata = { title: sitePageTitle("故事版文字稿") };

type Props = { params: Promise<{ book: string; chapter: string }> };

export default async function ExploreStoryScriptRoutePage({ params }: Props) {
  const { book, chapter } = await params;
  return (
    <ExploreParchmentChrome>
      <StoryScriptPage key={`${book}-${chapter}`} bookId={book.toUpperCase()} chapter={Number(chapter)} />
    </ExploreParchmentChrome>
  );
}
