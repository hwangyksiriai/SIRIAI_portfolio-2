import { getConfig } from '@/lib/blobConfig';
import PortfolioView from './PortfolioView';

export const dynamic = 'force-dynamic';

export default async function RootPage() {
  // One page for every category; the anchor (/#beauty, /#makeup, ...) picks
  // what's shown. With no anchor, the first nav category (Beauty) opens.
  const config = await getConfig();
  const first = config.categories.find((cat) => !cat.hideFromNav);
  return <PortfolioView config={config} initialView={first ? first.id : 'home'} />;
}
