import { ExploreParchmentChrome } from "@/components/explore/ExploreParchmentChrome";
import { StoryBookPage } from "@/components/story-bible/StoryBookPage";
import { sitePageTitle } from "@/lib/site-metadata-defaults";

export const metadata = { title: sitePageTitle("故事版圣经") };

type Props = { params: Promise<{ book: string }> };

export default async function ExploreStoryBookRoutePage({ params }: Props) {
  const { book } = await params;
  return (
    <ExploreParchmentChrome columnClassName="read-bible-parchment-column--story">
      <StoryBookPage key={book} bookId={book.toUpperCase()} />
    </ExploreParchmentChrome>
  );
}
