import { notFound, redirect } from 'next/navigation';
import { getConfig } from '@/lib/blobConfig';
import { viewForSlug, hashForView } from '@/lib/slugs';

export const dynamic = 'force-dynamic';

/* Categories used to be separate pages (/beauty, /fashion). They are anchors
   on the one page now; old links and bookmarks are sent to the anchor. */
export default async function LegacyCategoryPage({ params }) {
  const { slug } = await params;
  const config = await getConfig();
  const view = viewForSlug(config.categories, slug);
  if (!view) notFound();
  redirect(`/${hashForView(view)}`);
}
