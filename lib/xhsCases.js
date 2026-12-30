/* Xiaohongshu (小红书) case studies, shown on the Global page's 小红书 tab.
   Each case opens in a panel on the portfolio itself (/#xhs-<slug>), so
   visitors never leave the site. The case data and media were brought over
   from siriai-portfolio-ch: data in lib/xhsCases.json, media in public/xhs/.
   Video posters/previews are in media-derived, keyed by path like every
   other clip. To add a case, add it to the JSON and its media to public/xhs/. */

import data from './xhsCases.json' with { type: 'json' };

export const XHS_CASES = data.cases;

export function xhsCase(slug) {
  return XHS_CASES.find((c) => c.slug === slug) || null;
}

export function xhsRegion() {
  return {
    key: 'xiaohongshu',
    label: '小红书',
    layout: 'reel',
    cases: XHS_CASES.map(({ slug, brand, category, type, period, cover }) => ({
      slug, brand, category, type, period, cover,
    })),
    clips: XHS_CASES.flatMap((c) =>
      c.items.filter((item) => item.format === 'video').map((item) => item.media[0])
    ),
  };
}
