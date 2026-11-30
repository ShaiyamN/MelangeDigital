import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Helmet } from "react-helmet-async";
import Navbar from "../../layout/Navbar";
import Footer from "../../layout/Footer";
import ReportLeadForm from "../../layout/ReportLeadForm";
import LatestBlogs from "./LatestBlogs";
// Below-the-fold Skiper UI effects pull in framer-motion: load them only after window load so
// they never compete with the hero for bandwidth or main-thread time.
const HoverExpandGallery = lazy(() => import("../../skiper/HoverExpandGallery"));
const SpringCursorFollow = lazy(() => import("../../skiper/SpringCursorFollow"));
import {
  readReportParam,
  storePendingReport,
} from "../../../constants/reportLead";
import markup from "./markup.html?raw";
import { afterWindowLoad, stylesheetsApplied } from "../marketingShell";
import "./report-form.css";

const ASSET = "/destination-marketing-agency";
const CSS = [
  `${ASSET}/css/melange-shared.css?v=20260724e`,
  `${ASSET}/css/form.css?v=20260724e`,
  `${ASSET}/css/melange.css?v=20260915t`,
];

// Execution order matters. The GSAP plugins must run before site-home.js: once the document is
// complete, site-home registers its Webflow IX3 interactions immediately, and without SplitText
// present the scroll colour-reveal headings never split. (Before `load` it waited for
// readystatechange, which hid this ordering dependency.)
const SCRIPT_BASES = [
  `${ASSET}/js/jquery.js?site=6a2fe655a827b7d915b35c60`,
  `${ASSET}/js/melange.schunk.36b8fb49256177c8.js`,
  `${ASSET}/js/melange.schunk.435a162c7a78ae40.js`,
  `${ASSET}/js/gsap.min.js`,
  `${ASSET}/js/splittext.min.js`,
  `${ASSET}/js/scrolltrigger.min.js`,
  `${ASSET}/js/site-home.js`,
  "https://cdnjs.cloudflare.com/ajax/libs/countup.js/2.8.0/countUp.umd.js",
  "/about/network-sphere.js?v=20261123a",
  `${ASSET}/js/melange.js?v=20261123a`,
];

function loadCss(href) {
  const existing = document.querySelector(`link[href="${href}"]`);
  if (existing) {
    return existing.sheet
      ? Promise.resolve()
      : new Promise((resolve) => {
          existing.addEventListener("load", () => resolve(), { once: true });
          existing.addEventListener("error", () => resolve(), { once: true });
        });
  }
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute("data-dma-css", href);
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.appendChild(link);
  });
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.setAttribute("data-dma-js", "1");
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(s);
  });
}

// main.jsx clears the boot loader as soon as React mounts, which is well before these sheets land.
// Holding it over that gap shows the spinner instead of a blank page.
function showBootLoader(show) {
  document.getElementById("boot-loader")?.classList.toggle("hidden", !show);
}

function teardownDmaAssets() {
  document.querySelectorAll("script[data-dma-js]").forEach((el) => el.remove());
}

/**
 * Marketing home at `/`: React shell + extracted markup + assets from public/destination-marketing-agency/.
 */
const Home = () => {
  const rootRef = useRef(null);
  const bootId = useRef(0);
  // The prerendered page already has these sheets applied: start visible, don't blank it.
  const [cssReady, setCssReady] = useState(() => stylesheetsApplied(CSS));
  const [formMount, setFormMount] = useState(null);
  const [galleryMount, setGalleryMount] = useState(null);
  const [ctaSection, setCtaSection] = useState(null);
  const [blogsMount, setBlogsMount] = useState(null);
  const [enhance, setEnhance] = useState(false);

  useEffect(() => {
    let off = false;
    afterWindowLoad().then(() => {
      if (!off) setEnhance(true);
    });
    return () => {
      off = true;
    };
  }, []);

  // Before paint, or the markup's first frame is a blank gated page and the spinner returns late.
  useLayoutEffect(() => {
    if (!stylesheetsApplied(CSS)) showBootLoader(true);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add("w-mod-js");
    document.body.classList.add("body", "dma-react");

    let baseEl = document.querySelector("base[data-dma-base]");
    if (!baseEl) {
      baseEl = document.createElement("base");
      baseEl.setAttribute("data-dma-base", "1");
      document.head.insertBefore(baseEl, document.head.firstChild);
    }
    baseEl.setAttribute("href", `${ASSET}/`);

    const id = ++bootId.current;
    let cancelled = false;

    (async () => {
      teardownDmaAssets();
      if (!stylesheetsApplied(CSS)) setCssReady(false);
      await Promise.all(CSS.map(loadCss));
      if (cancelled || bootId.current !== id) return;
      setCssReady(true);
      showBootLoader(false);

      await afterWindowLoad();
      if (cancelled || bootId.current !== id) return;

      const bust = `dma=${id}`;
      try {
        // Insert all at once: async=false scripts still execute in insertion order, but
        // download in parallel instead of a 10-request waterfall.
        await Promise.all(
          SCRIPT_BASES.map((base) => {
            const sep = base.includes("?") ? "&" : "?";
            return loadScript(`${base}${sep}${bust}`);
          }),
        );
      } catch (err) {
        if (!cancelled) console.error("[Home]", err);
      }
    })();

    return () => {
      cancelled = true;
      showBootLoader(false);
      document.body.classList.remove("body", "dma-react");
      document.querySelectorAll("base[data-dma-base]").forEach((el) => el.remove());
      teardownDmaAssets();
    };
  }, []);

  useEffect(() => {
    const slug = readReportParam();
    if (slug) storePendingReport(slug);
  }, []);

  useEffect(() => {
    if (!cssReady || !rootRef.current) return;
    const root = rootRef.current;
    setFormMount(root.querySelector("#report-form-mount"));
    setCtaSection(root.querySelector(".home-prefooter-cta"));
    setGalleryMount(root.querySelector("#work-gallery-mount"));
    setBlogsMount(root.querySelector("#home-blogs-mount"));
  }, [cssReady]);

  return (
    <>
      <Helmet>
        <title>Global Travel & Tourism Marketing Agency, Goa | Mélange Digital</title>
        <meta
          name="description"
          content="Mélange Digital helps tourism boards and travel brands worldwide turn cultural insight into arrivals through travel marketing. Book a call."
        />
        <link rel="canonical" href="https://melangedigital.co/" data-rh="true" />
        {/* Fonts come from the shared non-blocking <link> in index.html. */}
        <base href="/destination-marketing-agency/" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://melangedigital.co/" />
        <meta property="og:title" content="Global Travel & Tourism Marketing Agency, Goa | Mélange Digital" />
        <meta
          property="og:description"
          content="Mélange Digital helps tourism boards and travel brands worldwide turn cultural insight into arrivals through travel marketing. Book a call."
        />
        <meta property="og:image" content="https://melangedigital.co/og-home.png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="632" />
        <meta
          property="og:image:alt"
          content="Mélange Digital — Travel & Tourism Marketing Agency"
        />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="https://melangedigital.co/og-home.png" />
        <style type="text/css">{`
          /* Safety: hide leftover Webflow nav if cached markup still has it */
          body.dma-react .div-block-47,
          body.dma-react .mobile-menu-overlay,
          body.dma-react #mobileNavDrawer {
            display: none !important;
          }
          body.dma-react .font-bricolage.fixed {
            z-index: 100 !important;
          }
          body.dma-react .font-bricolage.fixed,
          body.dma-react .font-bricolage.fixed *,
          body.dma-react > .font-bricolage,
          body.dma-react > .font-bricolage * {
            font-family: "Bricolage Grotesque", sans-serif !important;
          }
          body.dma-react .font-bricolage.fixed a,
          body.dma-react > .font-bricolage a {
            text-decoration: none !important;
            color: inherit;
          }
          body.dma-react {
            --nav-sticky-offset: 64px;
            --hero-pad-top: 24px;
            padding-top: 4rem;
          }
          @media (min-width: 640px) {
            body.dma-react {
              --nav-sticky-offset: 84.8px;
              padding-top: 5.3rem;
            }
          }
          /* What We Do subheader single line on desktop */
          body.dma-react .home-audiences-section .innovation-heading-wrap {
            max-width: none !important;
          }
          body.dma-react .home-audiences-section .audiences-section-sub {
            max-width: none !important;
            white-space: nowrap !important;
          }
          @media (max-width: 991px) {
            body.dma-react .home-audiences-section .audiences-section-sub {
              white-space: normal !important;
            }
          }
          /* FAQ card styling sync with Services */
          body.dma-react .section-8 .accordion-toggle .text-block-30 {
            font-size: 18px !important;
            font-weight: 500 !important;
            line-height: 1.4 !important;
          }
          body.dma-react .section-8 .faq-more-btn {
            align-self: center !important;
          }
          /* Skiper hover-expand gallery fills the formerly hidden video section */
          body.dma-react .home-video-section {
            display: block;
          }
          /* Reserve the gallery's height before its lazy chunk lands, so nothing below shifts
             (matches HoverExpandGallery: 1 open tile + 8 strips on mobile, row height above). */
          body.dma-react .home-video-section .work-gallery {
            width: 100%;
            min-height: 784px;
          }
          @media (min-width: 768px) {
            body.dma-react .home-video-section .work-gallery {
              min-height: 26rem;
            }
          }
          @media (min-width: 1024px) {
            body.dma-react .home-video-section .work-gallery {
              min-height: 30rem;
            }
          }
        `}</style>
      </Helmet>

      <Navbar />
      <div
        id="siteNav"
        className="pointer-events-none invisible fixed top-0 left-0 z-0 w-full h-16 sm:h-[5.3rem]"
        aria-hidden="true"
      />

      <div
        ref={rootRef}
        className={`dma-react-root${cssReady ? " dma-css-ready" : ""}`}
        // ponytail: extracted HTML shell; full JSX port after home is stable
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      {formMount ? createPortal(<ReportLeadForm />, formMount) : null}
      {blogsMount ? createPortal(<LatestBlogs mount={blogsMount} />, blogsMount) : null}
      {enhance && galleryMount
        ? createPortal(
            <Suspense fallback={null}>
              <HoverExpandGallery />
            </Suspense>,
            galleryMount,
          )
        : null}
      {enhance && ctaSection
        ? createPortal(
            <Suspense fallback={null}>
              <SpringCursorFollow target={ctaSection} href="/contact" />
            </Suspense>,
            ctaSection,
          )
        : null}
      <Footer />
    </>
  );
};

export default Home;
