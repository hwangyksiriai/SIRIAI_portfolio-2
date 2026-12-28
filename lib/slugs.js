/* The portfolio is one page; categories are told apart by the URL anchor
   (/#beauty, /#fashion, /#home), not by separate paths. Category ids are
   prefixed ("cat-beauty"); the anchor drops the prefix. Continuation pages
   (cat-beauty-2) and anything else hidden from the nav get no anchor of their
   own — their clips already surface inside the parent category's feed.

   Every tab gets its own English anchor too, while its label stays Korean:
   Beauty's 색조/스킨/해외 are /#makeup, /#skincare and /#global; other
   categories' tabs are "<category>-<tab>", e.g. /#fashion-korea,
   /#travel-global, /#artist-japan, /#artist-southeast-asia. */

export const HOME_SLUG = 'home';

export const REGION_ANCHORS = {
  'cat-beauty': { color: 'makeup', skin: 'skincare', abroad: 'global' },
};

// English names for tab keys whose key isn't already the English word.
const REGION_KEY_ANCHORS = { domestic: 'korea', abroad: 'global' };

export function regionAnchor(view, regionKey) {
  const override = REGION_ANCHORS[view]?.[regionKey];
  if (override) return override;
  const name = REGION_KEY_ANCHORS[regionKey] || regionKey;
  return `${slugForView(view)}-${name}`.toLowerCase();
}

export function slugForView(view) {
  return view === 'home' ? HOME_SLUG : view.replace(/^cat-/, '');
}

export function hashForView(view, regionKey) {
  if (regionKey && view !== 'home') return `#${regionAnchor(view, regionKey)}`;
  return `#${slugForView(view)}`;
}

export function viewForSlug(categories, slug) {
  if (slug === HOME_SLUG) return 'home';
  const match = categories.find(
    (cat) => !cat.hideFromNav && slugForView(cat.id) === slug
  );
  return match ? match.id : null;
}

/* "#makeup" -> { view: 'cat-beauty', regionKey: 'color' };
   "#artist-japan" -> { view: 'cat-artist', regionKey: 'japan' };
   "#fashion" -> { view: 'cat-fashion', regionKey: null }; unknown -> null. */
export function viewForHash(categories, hash) {
  const anchor = decodeURIComponent((hash || '').replace(/^#/, '')).toLowerCase();
  if (!anchor) return null;
  for (const cat of categories) {
    if (cat.hideFromNav || !Array.isArray(cat.regions)) continue;
    const region = cat.regions.find((r) => regionAnchor(cat.id, r.key) === anchor);
    if (region) return { view: cat.id, regionKey: region.key };
  }
  const view = viewForSlug(categories, anchor);
  return view ? { view, regionKey: null } : null;
}
