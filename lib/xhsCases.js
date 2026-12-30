/* Xiaohongshu (小红书) work, shown as the Global page's 小红书 tab: the
   short-form videos in the usual clip grid, then every image-feed post as a
   swipeable carousel (media only, no captions). The media was brought over from
   siriai-portfolio-ch (lib/xhsCases.json, public/xhs/); video posters and
   previews are in media-derived, keyed by path like every other clip. */

import data from './xhsCases.json' with { type: 'json' };

const items = data.cases.flatMap((c) => c.items);

export function xhsRegion() {
  return {
    key: 'xiaohongshu',
    label: '小红书',
    layout: 'reel',
    clips: items.filter((item) => item.format === 'video').map((item) => item.media[0]),
    feeds: items.filter((item) => item.format !== 'video').map((item) => item.media),
  };
}
