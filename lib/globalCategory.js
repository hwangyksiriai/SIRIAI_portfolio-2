/* The Global page isn't stored in the config: it is built on read from every
   category's overseas footage, so it stays in step with the admin and the
   clips still show in their own category too. Each source category becomes
   a tab (labelled with its nav name), in nav order:
   - a category's 해외 tab ('abroad' region), and
   - Artist Promotion, whose 일본/동남아/북미 tabs are all overseas.
   A last 샤오홍수 tab shows the Xiaohongshu cases (lib/xhsCases.js).
   Only the public site adds it; the admin never sees or saves it. */

import { xhsRegion } from './xhsCases';

export const GLOBAL_ID = 'cat-global';

const ALL_REGIONS_OVERSEAS = new Set(['cat-artist']);

function overseasClips(cat) {
  if (!Array.isArray(cat.regions)) return [];
  if (ALL_REGIONS_OVERSEAS.has(cat.id)) return cat.regions.flatMap((r) => r.clips || []);
  return cat.regions.filter((r) => r.key === 'abroad').flatMap((r) => r.clips || []);
}

export function withGlobalCategory(config) {
  const categories = config?.categories;
  if (!Array.isArray(categories) || categories.some((cat) => cat.id === GLOBAL_ID)) return config;

  const regions = categories
    .filter((cat) => !cat.hideFromNav)
    .map((cat) => ({
      key: cat.id.replace(/^cat-/, ''),
      label: cat.navLabel,
      layout: cat.layout,
      clips: overseasClips(cat),
    }))
    .filter((region) => region.clips.length > 0);
  regions.push(xhsRegion());

  const global = { id: GLOBAL_ID, navLabel: 'Global', layout: 'reel', regions };
  return { ...config, categories: [...categories, global] };
}
