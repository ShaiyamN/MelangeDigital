import { useEffect, useRef, useState } from "react";
import { runQuery } from "../../../utils/firestoreRest";
import { cloudinaryUrl } from "../../../utils/cloudinaryImage";
import { formatBlogCategory } from "../../../constants/blogCategories";
import { afterWindowLoad } from "../marketingShell";
import "./latest-blogs.css";

/**
 * Home "Latest Insights": the three most recent blog posts from the CMS.
 *
 * prerender.js snapshots this after the CMS answers, so crawlers get real links to the
 * newest posts. The cards are also saved as JSON in <head>, so the first client render
 * reuses them instead of flashing a skeleton (same approach as the /blogs page).
 */

const PRERENDER_DATA_ID = "__home_blogs_data__";
const FIELDS = ["slug", "title", "image", "altText", "categories", "category", "date", "datePublished", "description"];
const COUNT = 3;
const NEW_FOR_DAYS = 14;

function readPrerendered() {
  if (typeof document === "undefined") return null;
  const el = document.getElementById(PRERENDER_DATA_ID);
  if (!el) return null;
  try {
    const data = JSON.parse(el.textContent || "");
    return Array.isArray(data) && data.length ? data : null;
  } catch {
    return null;
  }
}

function postTime(post) {
  const t = new Date(post.datePublished || post.date || 0).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function latest(docs) {
  return docs
    .map(({ id, data }) => ({ id, ...Object.fromEntries(FIELDS.filter((k) => data[k] !== undefined).map((k) => [k, data[k]])) }))
    .filter((p) => p.slug && p.title)
    .sort((a, b) => postTime(b) - postTime(a))
    .slice(0, COUNT);
}

// CMS banners are either /uploads/<id>.<ext> (handled by cloudinaryUrl) or full Cloudinary
// URLs, often without an extension, which cloudinaryUrl leaves untouched. Originals can be
// several MB, so ask Cloudinary for a resized, auto-format copy either way.
function resized(src, width) {
  if (!src) return "";
  const m = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i.exec(src);
  if (m && !/(^|,)(w|c|f|q)_/.test(m[2].split("/")[0])) {
    return `${m[1]}f_auto,q_auto,c_limit,w_${width}/${m[2]}`;
  }
  return cloudinaryUrl(src, width);
}

function srcSet(src, widths) {
  const urls = widths.map((w) => [resized(src, w), w]);
  // Not a Cloudinary image: no resized variants to offer.
  if (urls.every(([u]) => u === src)) return undefined;
  return urls.map(([u, w]) => `${u} ${w}w`).join(", ");
}

function categoriesOf(post) {
  const raw = post.categories?.length ? post.categories : post.category ? [post.category] : [];
  return raw.filter((c) => typeof c === "string" && c.trim()).map((c) => formatBlogCategory(c.trim()));
}

function dateParts(post) {
  const t = postTime(post);
  if (!t) return null;
  const d = new Date(t);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
    isNew: Date.now() - t < NEW_FOR_DAYS * 86400000 && Date.now() >= t,
  };
}

const IMAGE = { widths: [320, 480, 720], sizes: "(max-width: 639px) 82vw, (max-width: 1023px) 320px, 384px", w: 720, h: 450 };

const Arrow = () => (
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">
    <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CalendarIcon = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
    <rect x="2" y="3" width="12" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M2 6.5h12M5.5 1.8v2.4M10.5 1.8v2.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

function BlogCard({ post, index }) {
  const href = `/blogs/${post.slug}`;
  const date = dateParts(post);
  const [category] = categoriesOf(post);
  const src = resized(post.image, 480);

  return (
    <article className="hb-card" style={{ "--i": index }}>
      <div className="hb-media">
        {src ? (
          <img
            src={src}
            srcSet={srcSet(post.image, IMAGE.widths)}
            sizes={IMAGE.sizes}
            alt={post.altText || post.title}
            width={IMAGE.w}
            height={IMAGE.h}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="hb-media__fallback" aria-hidden="true" />
        )}
        <span className="hb-shine" aria-hidden="true" />
        {date?.isNew && <span className="hb-badge">New</span>}
      </div>
      <div className="hb-body">
        {category && <p className="hb-eyebrow">{category}</p>}
        <h3 className="hb-title">
          <a className="hb-link" href={href}>
            {post.title.trim()}
          </a>
        </h3>
        {post.description && <p className="hb-desc">{post.description}</p>}
        <div className="hb-foot">
          {date && (
            <p className="hb-meta">
              <CalendarIcon />
              <time dateTime={date.iso}>{date.label}</time>
            </p>
          )}
          <span className="hb-go" aria-hidden="true">
            <Arrow />
          </span>
        </div>
      </div>
    </article>
  );
}

function Skeleton() {
  return (
    <div className="hb-grid hb-grid--loading" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div className="hb-card hb-skel" key={i}>
          <div className="hb-media" />
          <div className="hb-body">
            <span className="hb-skel__line hb-skel__line--sm" />
            <span className="hb-skel__line" />
            <span className="hb-skel__line hb-skel__line--md" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Cards rise in one after another when the row scrolls into view. Only armed in a real
// browser with motion allowed, so the prerendered HTML and no-JS visitors see them as-is.
function useReveal(ref, ready) {
  useEffect(() => {
    const el = ref.current;
    if (!ready || !el || window.__PRERENDERING__) return undefined;
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return undefined; // already on screen
    el.classList.add("hb-anim");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.add("is-in");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, ready]);
}

const LatestBlogs = ({ mount }) => {
  const [posts, setPosts] = useState(() => readPrerendered() ?? []);
  const [failed, setFailed] = useState(false);
  const gridRef = useRef(null);
  useReveal(gridRef, posts.length > 0);

  useEffect(() => {
    let active = true;
    let idle;
    const load = () =>
      runQuery("blogs", { select: FIELDS })
        .then((docs) => {
          if (!active) return;
          const fresh = latest(docs);
          setPosts((cur) => (JSON.stringify(cur) === JSON.stringify(fresh) ? cur : fresh));
          if (!fresh.length) setFailed(true);
        })
        .catch((err) => {
          console.warn("[Home] latest blogs:", err);
          if (active) setFailed(true);
        });

    if (window.__PRERENDERING__) {
      load();
    } else if (readPrerendered()) {
      // Cards are already on screen from the snapshot: refresh quietly when idle.
      idle = "requestIdleCallback" in window ? window.requestIdleCallback(load, { timeout: 5000 }) : setTimeout(load, 3000);
    } else {
      // Far below the fold: keep Firestore off the critical path.
      afterWindowLoad().then(() => active && load());
    }
    return () => {
      active = false;
      if (idle !== undefined) (window.cancelIdleCallback || clearTimeout)(idle);
    };
  }, []);

  // Save the cards for the client's first render of the prerendered page.
  useEffect(() => {
    if (!posts.length || !window.__PRERENDERING__) return;
    let el = document.getElementById(PRERENDER_DATA_ID);
    if (!el) {
      el = document.createElement("script");
      el.type = "application/json";
      el.id = PRERENDER_DATA_ID;
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(posts).replace(/</g, "\\u003c");
  }, [posts]);

  // Nothing to show (CMS down and no snapshot): hide the whole section, not a broken one.
  const empty = failed && !posts.length;
  useEffect(() => {
    const section = mount?.closest("section");
    if (section) section.hidden = empty;
  }, [empty, mount]);

  if (empty) return null;
  if (!posts.length) return <Skeleton />;

  return (
    <div className="hb-grid" ref={gridRef} data-count={posts.length}>
      {posts.map((post, i) => (
        <BlogCard post={post} index={i} key={post.id || post.slug} />
      ))}
    </div>
  );
};

export default LatestBlogs;
