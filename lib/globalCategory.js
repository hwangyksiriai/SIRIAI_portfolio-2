/* The Global page (/#global). Most of it is built on read from the other
   categories, so an overseas clip uploaded anywhere in the admin shows up
   here too, with no second upload:
   - each category's 해외 tab ('abroad' region) becomes a tab, labelled with
     the category's nav name, in nav order;
   - Artist Promotion counts whole, as its 일본/동남아/북미 tabs are all
     overseas.
   The Global page is also a real category in the config ('cat-global'), so
   the admin can upload clips that belong only to Global: its own tabs come
   after the collected ones. Its 小红书 tab also gets the Xiaohongshu videos
   and image feeds kept in code (lib/xhsCases.js). */

import { xhsRegion } from './xhsCases';

export const GLOBAL_ID = 'cat-global';

export const GLOBAL_SEED = {
  id: GLOBAL_ID,
  title: 'Global',
  navLabel: 'Global',
  layout: 'reel',
  regions: [{ key: 'xiaohongshu', label: '小红书', clips: [] }],
};

const ALL_REGIONS_OVERSEAS = new Set(['cat-artist']);

function overseasClips(cat) {
  if (!Array.isArray(cat.regions)) return [];
  if (ALL_REGIONS_OVERSEAS.has(cat.id)) return cat.regions.flatMap((r) => r.clips || []);
  return cat.regions.filter((r) => r.key === 'abroad').flatMap((r) => r.clips || []);
}

/* The tabs collected from the other categories (also listed in the admin). */
export function collectedGlobalRegions(categories) {
  return categories
    .filter((cat) => cat.id !== GLOBAL_ID && !cat.hideFromNav)
    .map((cat) => ({
      key: cat.id.replace(/^cat-/, ''),
      label: cat.navLabel,
      layout: cat.layout,
      clips: overseasClips(cat),
    }))
    .filter((region) => region.clips.length > 0);
}

export function withGlobalCategory(config) {
  const categories = config?.categories;
  if (!Array.isArray(categories)) return config;

  const stored = categories.find((cat) => cat.id === GLOBAL_ID) || GLOBAL_SEED;
  const xhs = xhsRegion();
  const own = (stored.regions || []).map((r) => {
    if (r.key !== xhs.key) return r;
    return { ...xhs, ...r, clips: [...xhs.clips, ...(r.clips || [])], feeds: xhs.feeds };
  });
  if (!own.some((r) => r.key === xhs.key)) own.push(xhs);

  const regions = [
    ...collectedGlobalRegions(categories),
    ...own.filter((r) => (r.clips || []).length > 0 || (r.feeds || []).length > 0),
  ];
  const global = { ...GLOBAL_SEED, ...stored, layout: stored.layout || 'reel', clips: undefined, regions };

  const hasStored = categories.some((cat) => cat.id === GLOBAL_ID);
  return {
    ...config,
    categories: hasStored
      ? categories.map((cat) => (cat.id === GLOBAL_ID ? global : cat))
      : [...categories, global],
  };
}
