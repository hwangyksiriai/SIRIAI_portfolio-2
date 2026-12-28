/* The portfolio is one page; categories are told apart by the URL anchor
   (/#beauty, /#fashion, /#home), not by separate paths. Category ids are
   prefixed ("cat-beauty"); the anchor drops the prefix. Continuation pages
   (cat-beauty-2) and anything else hidden from the nav get no anchor of their
   own — their clips already surface inside the parent category's feed.

   Some categories' tabs also get their own English anchor: Beauty's
   색조/스킨/해외 tabs are /#makeup, /#skincare and /#global. */

export const HOME_SLUG = 'home';

export const REGION_ANCHORS = {
  'cat-beauty': { color: 'makeup', skin: 'skincare', abroad: 'global' },
};

export function slugForView(view) {
  return view === 'home' ? HOME_SLUG : view.replace(/^cat-/, '');
}

export function hashForView(view, regionKey) {
  const regionAnchor = regionKey && REGION_ANCHORS[view]?.[regionKey];
  return `#${regionAnchor || slugForView(view)}`;
}

export function viewForSlug(categories, slug) {
  if (slug === HOME_SLUG) return 'home';
  const match = categories.find(
    (cat) => !cat.hideFromNav && slugForView(cat.id) === slug
  );
  return match ? match.id : null;
}

/* "#makeup" -> { view: 'cat-beauty', regionKey: 'color' };
   "#fashion" -> { view: 'cat-fashion', regionKey: null }; unknown -> null. */
export function viewForHash(categories, hash) {
  const anchor = decodeURIComponent((hash || '').replace(/^#/, '')).toLowerCase();
  if (!anchor) return null;
  for (const [view, anchors] of Object.entries(REGION_ANCHORS)) {
    const regionKey = Object.keys(anchors).find((key) => anchors[key] === anchor);
    if (regionKey) return { view, regionKey };
  }
  const view = viewForSlug(categories, anchor);
  return view ? { view, regionKey: null } : null;
}
