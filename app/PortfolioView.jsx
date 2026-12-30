'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { hashForView, viewForHash } from '@/lib/slugs';
import { xhsCase } from '@/lib/xhsCases';
import { GLOBAL_ID } from '@/lib/globalCategory';
import mediaDerived from '@/lib/media-derived.json';
import softPreviews from '@/lib/soft-previews.json';

const BRAND_SYMBOL = '/media/brand/symbol-black.png';
const BRAND_WORDMARK = '/media/brand/logo-wordmark.png';
const BRAND_WORDMARK_GREY = '/media/brand/logo-wordmark-grey.png';

/* 1x1 transparent GIF. Without a poster, mobile browsers paint their own grey
   play-button placeholder until the first frame decodes; this hands them an
   invisible one so the card background shows through instead. */
const BLANK_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/* Small derived copies of each clip (a JPEG poster and a six-second,
   480px, 15fps preview MP4) served from the site itself, so the feed's
   autoplay costs almost nothing in Blob transfer. Looked up by the clip's
   path rather than its full URL so the match survives a change of Blob
   store host, and also with Blob's random "-xxxxxxxxxx" name suffixes
   stripped, so a clip copied to a new store under a re-suffixed name
   still finds its derivatives. */
const SUFFIX = /-[A-Za-z0-9]{30}(?=\.[A-Za-z0-9]+$)/;
function baseName(path) {
  let out = path;
  while (SUFFIX.test(out)) out = out.replace(SUFFIX, '');
  return out;
}
const derivedByBase = new Map(Object.entries(mediaDerived).map(([path, media]) => [baseName(path), media]));

/* Posters the admin captured at upload time, saved in the site config as
   { clipUrl: posterUrl }. They cover clips that have no derived copies yet,
   so a card shows a frame of its own video while loading instead of the
   bare card colour. */
const PostersContext = createContext({});

function derivedFor(src, posters) {
  if (!src) return {};
  let path = src;
  try {
    path = decodeURIComponent(new URL(src, 'https://x.invalid').pathname);
  } catch {}
  const derived = mediaDerived[path] || derivedByBase.get(baseName(path)) || {};
  return { ...derived, poster: derived.poster || posters?.[src] || null };
}

/* v1 previews (270-480px, 15fps) look soft on phone screens. Their files
   are listed here so they are skipped; v2 files are not in this list. */
const SOFT_PREVIEWS = new Set(softPreviews);
function isSharpPreview(preview) {
  return Boolean(preview) && !SOFT_PREVIEWS.has(preview);
}

// The one card playing its original right now, so starting another stops it.
let playingVideo = null;

/* On screen, a card autoplays muted: its preview when one exists, else the
   original. The <video> is created the first time the card comes on screen
   and then kept: off screen it is only paused, and back on screen it
   carries on from the same spot with what it already downloaded, instead
   of being rebuilt and fetched again from the start. Tapping a card swaps
   in the full original with sound and controls; starting another original
   pauses the previous one where it is. */
function Clip({ src, badge, style }) {
  const cls = 'clip' + (src ? '' : ' empty');
  const ref = useRef(null);
  const videoRef = useRef(null);
  const [inView, setInView] = useState(false);
  const [started, setStarted] = useState(false);
  const [full, setFull] = useState(false);
  const [ready, setReady] = useState(false);
  // Whether the card should be playing when on screen. Always for the muted
  // autoplay; for the tapped original, whatever the viewer last chose.
  const wantsPlay = useRef(true);
  // Set while this card pauses itself, so that pause isn't read as the
  // viewer's choice.
  const selfPause = useRef(false);
  const { poster, preview } = derivedFor(src, useContext(PostersContext));
  // Previews are only used once they are the sharp v2 encodes (540px short
  // side, 30fps); the first batch was 270px/15fps and looked soft, so until
  // a clip has a v2 preview it autoplays its original.
  const videoSrc = full || !isSharpPreview(preview) ? src : preview;

  useEffect(() => {
    setFull(false);
    setStarted(false);
    setInView(false);
    if (!src || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setStarted(true);
    }, { rootMargin: '200px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [src]);

  useEffect(() => {
    setReady(false);
    wantsPlay.current = true;
  }, [videoSrc]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.readyState >= 2) setReady(true);
    if (inView && wantsPlay.current) {
      // A tap usually allows sound, but some mobile browsers only start a
      // freshly rendered video muted; the controls can unmute it.
      video.play().catch(() => {
        if (!full) return;
        video.muted = true;
        return video.play();
      }).catch(() => {});
    } else if (!inView && !video.paused) {
      selfPause.current = true;
      video.pause();
    }
  }, [inView, started, full, videoSrc]);

  useEffect(() => {
    const video = videoRef.current;
    if (!full || !video) return;
    // Another original starting pauses this one in place.
    const stop = () => {
      wantsPlay.current = false;
      selfPause.current = true;
      video.pause();
    };
    video.addEventListener('siriai:stop', stop);
    return () => {
      video.removeEventListener('siriai:stop', stop);
      if (playingVideo === video) playingVideo = null;
    };
  }, [full, videoSrc]);

  function onPlay(e) {
    if (!full) return;
    wantsPlay.current = true;
    if (playingVideo && playingVideo !== e.currentTarget) playingVideo.dispatchEvent(new Event('siriai:stop'));
    playingVideo = e.currentTarget;
  }

  function onPause() {
    if (selfPause.current) {
      selfPause.current = false;
      return;
    }
    if (full) wantsPlay.current = false;
  }

  return (
    <div className={cls + (full ? ' playing' : '')} ref={ref} style={style} onClick={() => src && !full && setFull(true)}>
      {badge && <span className="clip-badge">{badge}</span>}
      {src ? (
        <>
          {poster && <img className="fill clip-poster" src={poster} alt="" loading="lazy" decoding="async" />}
          {(started || full) && (
            <video
              key={videoSrc}
              ref={videoRef}
              className={'fill' + (ready ? ' ready' : '')}
              src={videoSrc}
              poster={poster || BLANK_POSTER}
              preload="auto"
              muted={!full}
              controls={full}
              loop
              playsInline
              onLoadedData={() => setReady(true)}
              onCanPlay={() => setReady(true)}
              onPlay={onPlay}
              onPause={onPause}
            />
          )}
        </>
      ) : (
        <span className="slot-msg"><span className="plus">+</span><span className="label">준비중</span></span>
      )}
    </div>
  );
}

const LANDSCAPE = 16 / 9;

/* Width/height of each travel clip, so footage can be uploaded in either
   orientation without tagging it in the admin. Read from the poster when
   there is one (posters keep the footage's proportions), else from the
   clip's own metadata. Until known, a clip is laid out as landscape, which
   is what travel footage almost always is. Kept across renders so switching
   region tabs doesn't measure the same clip again. */
const ratioCache = new Map();

function useVideoRatios(srcs) {
  const posters = useContext(PostersContext);
  const [, setMeasured] = useState(0);
  const key = srcs.join('\n');

  useEffect(() => {
    let alive = true;
    const done = (src, ratio) => {
      ratioCache.set(src, ratio || LANDSCAPE);
      if (alive) setMeasured((n) => n + 1);
    };
    const probes = srcs.filter((src) => src && !ratioCache.has(src)).map((src) => {
      const { poster } = derivedFor(src, posters);
      if (poster) {
        const img = new Image();
        img.onload = () => done(src, img.naturalWidth / img.naturalHeight);
        img.onerror = () => done(src, LANDSCAPE);
        img.src = poster;
        return img;
      }
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = () => {
        done(src, video.videoWidth / video.videoHeight);
        video.removeAttribute('src');
        video.load();
      };
      video.onerror = () => done(src, LANDSCAPE);
      video.src = src;
      return video;
    });
    return () => {
      alive = false;
      probes.forEach((el) => { el.onload = el.onloadedmetadata = el.onerror = null; });
    };
  }, [key]);

  return srcs.map((src) => ratioCache.get(src) ?? LANDSCAPE);
}

/* Rows of equal height, filled left to right in admin order. Each card's
   flex-grow is its aspect ratio, so widths come out proportional and every
   card in a row lands on the same height whatever its orientation. A row
   closes once it holds about `target` worth of width — two landscape clips
   on desktop, one on phones — so a row of portrait clips is as tall as a
   row of landscape ones. */
function packRows(ratios, target) {
  const rows = [];
  let row = [];
  let sum = 0;
  ratios.forEach((ratio, i) => {
    if (row.length && sum + ratio > target * 1.15) {
      rows.push({ items: row, sum });
      row = [];
      sum = 0;
    }
    row.push(i);
    sum += ratio;
  });
  if (row.length) rows.push({ items: row, sum });
  return rows;
}

function useNarrow(query) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return narrow;
}

function TravelRows({ items }) {
  const ratios = useVideoRatios(items.map((item) => item.src));
  const narrow = useNarrow('(max-width:720px)');
  const target = (narrow ? 1 : 2) * LANDSCAPE;

  if (!items.length) {
    return (
      <div className="travel-rows">
        <Clip style={{ '--r': LANDSCAPE, '--share': 1, '--gaps': 0 }} />
      </div>
    );
  }

  /* Every card sits directly in one wrapping container and is sized to the
     row it belongs to, instead of being nested in a row element. Regrouping
     (a size becoming known, the screen rotating) then only restyles the
     cards; nested rows would move them under new parents, which rebuilds
     them and restarts their videos from scratch. */
  const placement = [];
  packRows(ratios, target).forEach((row, r, rows) => {
    // A short last row is sized as if full, so it keeps the full-row height
    // instead of stretching one portrait clip across the whole feed.
    const width = r === rows.length - 1 ? Math.max(row.sum, target) : row.sum;
    row.items.forEach((i) => {
      placement[i] = { share: ratios[i] / width, gaps: row.items.length - 1 };
    });
  });

  return (
    <div className="travel-rows">
      {items.map((item, i) => (
        <Clip
          key={item.src + i}
          src={item.src}
          badge={item.badge}
          style={{ '--r': ratios[i], '--share': placement[i].share, '--gaps': placement[i].gaps }}
        />
      ))}
    </div>
  );
}

/* clips may be plain src strings or { src, badge } when a region label
   needs to ride along (e.g. combined 국내/해외 feeds). */
function ClipGrid({ layout, clips }) {
  const items = clips.map((c) => (typeof c === 'string' ? { src: c } : c));

  return (
    <div className="clip-grid">
      {layout === 'travel' ? (
        <TravelRows items={items} />
      ) : (
        <div className="reel-strip">
          {(items.length ? items : [{}]).map((item, i) => (
            <Clip key={i} src={item.src} badge={item.badge} />
          ))}
        </div>
      )}
    </div>
  );
}

/* Case-study cards above a tab's clips (the Global page's 小红书 tab):
   each opens that campaign's case view in a panel on this page. */
function CaseLinks({ cases, onOpenCase }) {
  return (
    <div className="case-links">
      {cases.map((c) => (
        <button key={c.slug} type="button" className="case-link" onClick={() => onOpenCase(c.slug)}>
          <img className="case-link-cover" src={c.cover} alt="" loading="lazy" />
          <span className="case-link-body">
            <span className="case-link-brand">{c.brand} × 小红书</span>
            <span className="case-link-meta">{[c.category, c.type].filter(Boolean).join(' · ')}</span>
            {c.period && <span className="case-link-meta">{c.period}</span>}
            <span className="case-link-cta">케이스 보기 →</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/* Swipeable image feed with a "1 / 9" counter and arrows. */
function Carousel({ images, alt }) {
  const trackRef = useRef(null);
  const [index, setIndex] = useState(0);

  function onScroll() {
    const track = trackRef.current;
    if (track) setIndex(Math.round(track.scrollLeft / track.clientWidth));
  }
  function go(step) {
    const track = trackRef.current;
    if (!track) return;
    const next = Math.min(images.length - 1, Math.max(0, index + step));
    track.scrollTo({ left: next * track.clientWidth, behavior: 'smooth' });
  }

  return (
    <div className="xhs-carousel">
      <div className="xhs-carousel-track" ref={trackRef} onScroll={onScroll}>
        {images.map((src, i) => (
          <img key={src} src={src} alt={`${alt} ${i + 1}`} loading={i === 0 ? 'eager' : 'lazy'} />
        ))}
      </div>
      {images.length > 1 && (
        <>
          <span className="xhs-carousel-count">{index + 1} / {images.length}</span>
          <button type="button" className="xhs-carousel-arrow prev" onClick={() => go(-1)} disabled={index === 0} aria-label="이전">‹</button>
          <button type="button" className="xhs-carousel-arrow next" onClick={() => go(1)} disabled={index === images.length - 1} aria-label="다음">›</button>
        </>
      )}
    </div>
  );
}

function XhsItem({ item, brand }) {
  return (
    <article className="xhs-item">
      <div className="xhs-item-media">
        {item.format === 'video' ? <Clip src={item.media[0]} /> : <Carousel images={item.media} alt={`${brand} 小红书 콘텐츠`} />}
      </div>
      <div className="xhs-item-body">
        <div className="xhs-item-creator">
          <span className="xhs-item-name">{item.creator}</span>
          {item.followers && <span>{item.followers} 팔로워</span>}
          {item.date && <span>{item.date}</span>}
        </div>
        {item.concept && <p className="xhs-item-concept">{item.concept}</p>}
        {item.hookCn && <p className="xhs-item-hook" lang="zh-CN">{item.hookCn}</p>}
        {item.noteKo && <p className="xhs-item-note">{item.noteKo}</p>}
        {item.xhsUrl && (
          <a className="xhs-item-link" href={item.xhsUrl} target="_blank" rel="noopener noreferrer">小红书에서 원본 보기 ↗</a>
        )}
      </div>
    </article>
  );
}

/* A 小红书 case study, opened over the Global page (/#xhs-<slug>). */
function CaseView({ slug, onClose }) {
  const c = xhsCase(slug);
  const panelRef = useRef(null);

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKey);
    panelRef.current?.scrollTo({ top: 0 });
    panelRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [slug, onClose]);

  if (!c) return null;
  const sections = [
    ['숏폼', c.items.filter((i) => i.format === 'video'), 'video'],
    ['피드', c.items.filter((i) => i.format !== 'video'), 'feed'],
  ].filter(([, items]) => items.length > 0);

  return (
    <div className="case-view" role="dialog" aria-modal="true" aria-label={`${c.brand} × 小红书`} onClick={onClose}>
      <div className="case-view-panel" ref={panelRef} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="case-view-close" onClick={onClose} aria-label="닫기">×</button>
        <header className="case-view-head">
          <p className="case-view-eyebrow">{c.category}</p>
          <h2 className="case-view-title">{c.brand} <span className="x">×</span> <span lang="zh-CN">小红书</span></h2>
          {c.summary && <p className="case-view-lead">{c.summary}</p>}
          <div className="case-view-facts">
            {c.period && <span>{c.period}</span>}
            {c.type && <span>{c.type}</span>}
            <span>실제 발행 콘텐츠 {c.items.length}건</span>
          </div>
        </header>
        <>
          {sections.map(([title, items, kind]) => (
            <section key={kind} className="case-view-section">
              <h3 className="case-view-sec-title">{title} <span>{items.length}건</span></h3>
              <div className={'case-view-grid ' + kind}>
                {items.map((item) => <XhsItem key={item.id} item={item} brand={c.brand} />)}
              </div>
            </section>
          ))}
        </>
      </div>
    </div>
  );
}

function CategoryFeed({ cat, activeRegionKey, onSelectRegion, onOpenCase }) {
  const hasRegions = Array.isArray(cat.regions) && cat.regions.length > 0;
  const regions = hasRegions ? cat.regions.filter((r) => (r.clips || []).length > 0) : [];
  // The open tab comes from the URL anchor (e.g. /#skincare); with none, the first.
  const activeIndex = Math.max(0, regions.findIndex((r) => r.key === activeRegionKey));
  const tabsRef = useRef(null);

  // On a narrow screen the tab row scrolls sideways; keep the open tab in
  // view (e.g. when a link opens the last tab).
  useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.children[activeIndex];
    if (!row || !tab) return;
    const left = tab.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + tab.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: left - 16, behavior: 'smooth' });
    }
  }, [activeIndex]);

  if (!hasRegions) {
    return (
      <div className="cat-feed">
        <ClipGrid layout={cat.layout} clips={cat.clips || []} />
      </div>
    );
  }

  // A single populated region (e.g. only domestic footage submitted so far,
  // or only one country for Artist Promotion): no tabs to switch between,
  // but the region still gets a plain label so it's clear what's showing.
  if (regions.length <= 1) {
    const region = regions[0];
    return (
      <div className="cat-feed">
        {region && (
          <div className="cat-region-tabs">
            <span className="cat-region-tab active">{region.label}</span>
          </div>
        )}
        {region?.cases && <CaseLinks cases={region.cases} onOpenCase={onOpenCase} />}
        <ClipGrid layout={region?.layout || cat.layout} clips={region ? region.clips : []} />
      </div>
    );
  }

  const active = regions[Math.min(activeIndex, regions.length - 1)];

  return (
    <div className="cat-feed">
      <div className="cat-region-tabs" ref={tabsRef}>
        {regions.map((r, i) => (
          <button
            key={r.key}
            type="button"
            className={'cat-region-tab' + (i === activeIndex ? ' active' : '')}
            onClick={() => onSelectRegion(r.key)}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="cat-region-panel" key={active.key}>
        {active.cases && <CaseLinks cases={active.cases} onOpenCase={onOpenCase} />}
        <ClipGrid layout={active.layout || cat.layout} clips={active.clips} />
      </div>
    </div>
  );
}

const MARQUEE_BRANDS_BY_CATEGORY = {
  'cat-beauty': [
    'ODDTYPE', 'INNISFREE', 'TOCOBO', 'Quadthera', 'forhz', 'OFFLOW', 'KEEPINTOUCH',
    'Ohayoh', 'No the Love', 'COSRX', 'Musinsa standard beauty', 'wizzy', 'Finv',
    'Lusom', 'Pretty Actually', 'Yadah', 'if:fu', 'Keybo', 'Skinsignal',
    'Lumday', 'SUSURO', 'Percel', 'Re:Nnocent', 'Re:brush', 'Re:sleep', 'LOYR',
  ],
  'cat-fashion': [
    '8division', 'TOOMUCHTAX', 'innir', 'as if Calie', 'Bluesunset', 'OJOS',
    'Luaeb', 'The Cactus Hotel', 'Seven Eight Under', 'RATED GREEN', 'Lumiere Blanche', 'Velvaskin',
  ],
};

function MarqueeItems({ brands }) {
  // Doubled so the loop can reset invisibly at the halfway point (seamless,
  // constant-speed right-to-left scroll — no jump or restart flicker).
  const items = [...brands, ...brands];
  return items.map((label, i) => (
    <span key={i} className="cat-marquee-item">
      <span className="cat-marquee-item-label">{label}</span>
      <span className="cat-marquee-dot" aria-hidden="true">•</span>
    </span>
  ));
}

function BrandMarquee({ categoryId }) {
  const brands = MARQUEE_BRANDS_BY_CATEGORY[categoryId];
  if (!brands) return null;

  return (
    <div className="cat-marquee">
      <div className="cat-marquee-track">
        <MarqueeItems brands={brands} />
      </div>
      {/* A second, identically-scrolling copy of the text, gradient-colored
          and revealed only through a moving spotlight mask — so whichever
          brand happens to sit under the sweep lights up, independent of the
          scroll itself. Purely decorative, hidden from assistive tech. */}
      <div className="cat-marquee-shine-mask" aria-hidden="true">
        <div className="cat-marquee-track cat-marquee-track-shine">
          <MarqueeItems brands={brands} />
        </div>
      </div>
    </div>
  );
}

function ContactBar({ category }) {
  const [brand, setBrand] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'sending' | 'done' | 'error'
  // The form covers a fifth of a phone screen, so it starts folded there and
  // only unfolds when tapped. On desktop there is room for it to stay open.
  // Resolved after mount because the server has no viewport to measure.
  const [open, setOpen] = useState(null);

  useEffect(() => {
    setOpen(!window.matchMedia('(max-width:900px)').matches);
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    if (!brand.trim() || !phone.trim() || status === 'sending') return;
    setStatus('sending');
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand, phone, category: category || null }),
      });
      if (!res.ok) throw new Error('failed');
      setStatus('done');
    } catch {
      setStatus('error');
    }
  }

  if (open === null) return null;

  if (status === 'done') {
    return (
      <div className="floating-dock">
        <div className="floating-bar floating-bar-done">문의가 접수되었습니다.</div>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="floating-dock">
        <button
          type="button"
          className="floating-bar floating-bar-pill"
          onClick={() => setOpen(true)}
          aria-expanded={false}
        >
          <span>Contact</span>
          <svg className="floating-bar-pill-arrow" viewBox="0 0 24 24" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 15l6-6 6 6" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div className="floating-dock">
      <form className="floating-bar floating-bar-form" onSubmit={onSubmit}>
        <button
          type="button"
          className="floating-bar-fold"
          onClick={() => setOpen(false)}
          aria-label="문의 폼 접기"
          aria-expanded
        >
          <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <span className="floating-bar-copy">가장 쉬운 방법으로 감각적인 비주얼을 만나보세요</span>
        <div className="floating-bar-row">
          <input
            className="floating-bar-input"
            placeholder="브랜드명"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            maxLength={200}
          />
          <input
            className="floating-bar-input"
            placeholder="연락처"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={50}
          />
          <button type="submit" className="floating-bar-submit" disabled={status === 'sending'}>
            <span>{status === 'sending' ? '접수 중...' : 'Contact'}</span>
            {status !== 'sending' && (
              <svg className="floating-bar-submit-arrow" viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            )}
          </button>
        </div>
        {status === 'error' && <span className="floating-bar-error">접수에 실패했어요. 다시 시도해주세요.</span>}
      </form>
    </div>
  );
}

export default function PortfolioView({ config, initialView = 'home' }) {
  const categories = config.categories;
  const navCategories = categories.filter((cat) => !cat.hideFromNav);
  const [view, setView] = useState(initialView); // 'home' | a category id
  const [regionKey, setRegionKey] = useState(null); // open tab, e.g. 'skin'
  const [caseSlug, setCaseSlug] = useState(null); // open 小红书 case, if any
  const openedCaseHere = useRef(false);
  const activeCategory = categories.find((cat) => cat.id === view) || null;
  const mainRef = useRef(null);

  // Everything is one page: the URL anchor (/#fashion, /#makeup) says which
  // category and tab are open. Switching is a client-side state change so it
  // is instant; the anchor is pushed along so every view has a shareable URL
  // and browser back/forward move between them.
  useEffect(() => {
    function syncFromHash() {
      const caseMatch = /^#xhs-(.+)$/.exec(window.location.hash);
      if (caseMatch && xhsCase(caseMatch[1]) && categories.some((c) => c.id === GLOBAL_ID)) {
        setView(GLOBAL_ID);
        setRegionKey('xiaohongshu');
        setCaseSlug(caseMatch[1]);
        return;
      }
      setCaseSlug(null);
      openedCaseHere.current = false;
      const target = viewForHash(categories, window.location.hash);
      if (target) {
        setView(target.view);
        setRegionKey(target.regionKey);
      } else if (!window.location.hash) {
        setView(initialView);
        setRegionKey(null);
      }
    }
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, [categories, initialView]);

  function selectView(v) {
    setView(v);
    setRegionKey(null);
    window.history.pushState({}, '', hashForView(v));
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openCase(slug) {
    openedCaseHere.current = true;
    setCaseSlug(slug);
    window.history.pushState({}, '', `#xhs-${slug}`);
  }

  const closeCase = useCallback(() => {
    // Opened from the tab: going back returns there (and keeps history tidy).
    // Opened from a shared link: there's nothing to go back to on this page.
    if (openedCaseHere.current) {
      window.history.back();
    } else {
      setCaseSlug(null);
      window.history.pushState({}, '', hashForView(GLOBAL_ID, 'xiaohongshu'));
    }
  }, []);

  function selectRegion(key) {
    setRegionKey(key);
    window.history.pushState({}, '', hashForView(view, key));
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="app-sidebar-logo">
          <span className="app-sidebar-logo-mark"><img src={BRAND_SYMBOL} alt="" /></span>
          <img className="app-sidebar-logo-word" src={BRAND_WORDMARK} alt="Siriai" />
        </div>

        <nav className="app-nav-section">
          <button type="button" className={'app-nav-item' + (view === 'home' ? ' active' : '')} onClick={() => selectView('home')}>
            <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6"><path d="M4 11.5 12 4l8 7.5" /><path d="M6 10v10h12V10" /></svg>
            Home
          </button>
          {navCategories.map((cat) => (
            <button
              type="button"
              key={cat.id}
              className={'app-nav-item' + (view === cat.id ? ' active' : '')}
              onClick={() => selectView(cat.id)}
            >
              <SegIcon id={cat.id} />
              {cat.navLabel}
            </button>
          ))}
        </nav>

        <div className="app-sidebar-bottom">
          <a className="app-sidebar-link" href="https://siriai.co.kr" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6"><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M9 8l6 4-6 4V8Z" /></svg>
            홈으로 이동
            <span className="app-sidebar-link-arrow">↗</span>
          </a>
        </div>
      </aside>

      <main className="app-main" ref={mainRef}>
        {activeCategory ? (
          <div className="app-main-inner">
            <div className="cat-header">
              <h1 className="cat-title">{activeCategory.navLabel}</h1>
              <BrandMarquee categoryId={activeCategory.id} />
            </div>

            <PostersContext.Provider value={config.posters || {}}>
              <CategoryFeed
                cat={activeCategory}
                key={activeCategory.id}
                activeRegionKey={regionKey}
                onSelectRegion={selectRegion}
                onOpenCase={openCase}
              />
            </PostersContext.Provider>
          </div>
        ) : (
          <div className="home-hero" key="home">
            <div className="home-hero-inner">
              <img className="home-hero-brand" src={BRAND_WORDMARK_GREY} alt="Siriai" />
              <h1 className="home-hero-title">감각적인 비주얼을<br />만나보세요.</h1>
              <img className="home-hero-symbol" src={BRAND_SYMBOL} alt="Siriai" />
              <p className="home-hero-sub">
                브랜드의 아이덴티티에 가장 근접한 인플루언서 큐레이션.{' '}
                <br className="brk" />
                메뉴에서 캠페인을 둘러보세요.
              </p>
            </div>
          </div>
        )}
      </main>

      {caseSlug && (
        <PostersContext.Provider value={config.posters || {}}>
          <CaseView slug={caseSlug} onClose={closeCase} />
        </PostersContext.Provider>
      )}

      <ContactBar category={activeCategory?.navLabel} />
    </div>
  );
}

const ICONS = {
  'cat-beauty': <path d="M12 3c3 4 6 7.6 6 11.2A6 6 0 1 1 6 14.2C6 10.6 9 7 12 3Z" />,
  'cat-living': <><path d="M9 3h6M10 3v3h4V3M8 6h8l1 3H7l1-3Z" /><rect x="6" y="9" width="12" height="12" rx="2" /></>,
  'cat-fashion': <><path d="M12 4a2 2 0 1 1 2 2c-.4.8-1.1 1.3-2 1.3s-1.6-.5-2-1.3a2 2 0 1 1 2-2Z" /><path d="M12 7 3 11l2 2 2-1v8h10v-8l2 1 2-2Z" /></>,
  'cat-travel': <path d="M3 12h18M3 12l5-5M3 12l5 5M21 12l-5-5M21 12l-5 5" />,
  'cat-fnb': <path d="M6 3v7a3 3 0 0 0 3 3v8M9 3v6M12 3v6M17 3c-2 1-2 4-2 6s.6 3 2 3v9" />,
  'cat-artist': <><path d="M3 10v4h4l5 5V5L7 10H3Z" /><path d="M16 8a5 5 0 0 1 0 8" /></>,
  'cat-celebrity': <><path d="M15 12a4 4 0 1 0-4-4M8 21v-2a5 5 0 0 1 5-5h1M18 21v-2a4 4 0 0 0-3-3.87" /><circle cx="9" cy="7" r="3.2" /></>,
  'cat-health': <path d="M20.8 7.6c0 5-4.4 8-8.8 11.4C7.6 15.6 3.2 12.6 3.2 7.6a4.4 4.4 0 0 1 8-2.6 4.4 4.4 0 0 1 8 0 4.4 4.4 0 0 1 1.6 2.6Z" />,
  'cat-medical': <><path d="M12 3v6M9 6h6" /><rect x="4" y="9" width="16" height="12" rx="1.5" /><path d="M9 14h6M12 11v6" /></>,
  'cat-popup': <path d="M4 9l1-5h14l1 5M4 9v10h16V9M4 9h16M9 19v-6h6v6" />,
  'cat-global': <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></>,
};

function SegIcon({ id }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6">
      {ICONS[id] || null}
    </svg>
  );
}
