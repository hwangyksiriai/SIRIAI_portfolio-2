/* Xiaohongshu (小红书) work, shown as a tab on the Global page. The case
   studies live on their own site (siriai-portfolio-ch); this tab shows
   their short-form clips and links each case to its detail page there.
   Clips play from that site; their posters/previews are in media-derived
   (keyed by path, like every other clip). To add a case, add an entry here
   and copy a cover image into public/xhs/. */

export const XHS_SITE = 'https://siriai-portfolio-ch.vercel.app';

export const XHS_CASES = [
  {
    slug: '8division',
    brand: '8DIVISION',
    category: 'Fashion',
    type: '오프라인 매장 방문 시딩',
    period: '2026.08.11 – 08.28',
    cover: '/xhs/8division-cover.jpg',
    clips: [1, 2, 6, 7, 8, 9].map((n) => `/cases/8division/item-${n}/video.mp4`),
  },
  {
    slug: 'gangneung',
    brand: '강릉',
    category: 'Travel & Tourism',
    type: '지자체 관광 홍보',
    period: null,
    cover: '/xhs/gangneung-cover.jpg',
    clips: [], // image feeds only — see the case page
  },
];

export function xhsRegion() {
  return {
    key: 'xiaohongshu',
    label: '샤오홍수',
    layout: 'reel',
    cases: XHS_CASES.map(({ clips, ...c }) => ({ ...c, url: `${XHS_SITE}/case/${c.slug}` })),
    clips: XHS_CASES.flatMap((c) => c.clips.map((path) => `${XHS_SITE}${path}`)),
  };
}
