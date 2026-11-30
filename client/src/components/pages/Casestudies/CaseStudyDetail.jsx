import React, { useState, useEffect } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
// Direct imports: the ../layout barrel also pulls in OpeningPositions, which loads
// Firebase Auth + Firestore up front.
import Navbar from "../../layout/Navbar";
import Footer from "../../layout/Footer";
import BreadCrumbs from "../../layout/BreadCrumbs";
import { Helmet } from "react-helmet-async";
import ReactPlayer from "react-player";
import CASE_STUDY_SEO from "../../../constants/caseStudySeo.json" with { type: "json" };
import { runQuery } from "../../../utils/firestoreRest";
import { cloudinaryUrl, cloudinarySrcSet } from "../../../utils/cloudinaryImage";
import MelangeCta from "../../layout/MelangeCta";

// prerender.js snapshots the page after the CMS loads. The case study is saved in <head>
// as JSON so the first client render reuses it. Without it, React replaced the
// prerendered article with a loading skeleton (no H1, ~13 words) until Firestore
// answered, and crawlers that run JS indexed the skeleton.
const PRERENDER_DATA_ID = "__case_study_prerender_data__";

// JSON with sorted keys: REST and the prerendered snapshot list fields in different orders.
const stableJson = (value) =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v,
  );

function readPrerenderedCaseStudy(slug) {
  if (typeof document === "undefined") return null;
  const el = document.getElementById(PRERENDER_DATA_ID);
  if (!el) return null;
  try {
    const data = JSON.parse(el.textContent || "");
    return data && data.slug === slug && data.cs ? data.cs : null;
  } catch {
    return null;
  }
}

const SLUG_ALIASES = {
  "singapore-tourism-board": ["singapore-tourism-board-stb"],
  "singapore-tourism-board-stb": ["singapore-tourism-board"],
  "akbar-travels": ["mall-activation-for-saudi-tourism"],
};
const CANONICAL_SLUG = {
  genvr: "genvr",
  neotraders: "neotraders",
  devboost: "devboost",
  "singapore-tourism-board-stb": "singapore-tourism-board",
  "akbar-travels": "mall-activation-for-saudi-tourism",
};

function truncateMetaDescription(value, maxLength = 160) {
  const normalized = String(value).replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const lastSpace = normalized.lastIndexOf(" ", maxLength);
  if (lastSpace > 0) return normalized.slice(0, lastSpace).trimEnd();
  const nextSpace = normalized.indexOf(" ", maxLength);
  return nextSpace < 0 ? normalized : normalized.slice(0, nextSpace).trimEnd();
}

const CaseStudyDetail = () => {
  const { slug: paramSlug } = useParams();
  const location = useLocation();
  // Fallback: React Router v6 prioritises literal routes over /:slug,
  // so useParams may return {} for hardcoded routes. Extract from URL instead.
  const slug = (paramSlug || location.pathname.replace(/^\/work\/?/, "")).replace(/\/+$/, "");
  const [cs, setCs] = useState(() => readPrerenderedCaseStudy(slug));
  const [loading, setLoading] = useState(() => !readPrerenderedCaseStudy(slug));
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  useEffect(() => {
    let active = true;
    let idleHandle;
    // Prerendered data for this slug: show it now, refresh from Firestore quietly.
    const cached = readPrerenderedCaseStudy(slug);
    if (cached) {
      setCs(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    const fetchCaseStudy = async () => {
      try {
        // Firestore REST (one fetch) instead of the SDK: no ~500KB of JS, and no
        // streaming connection left open after the read.
        const all = (await runQuery("casestudies")).map((doc) => ({ id: doc.id, ...doc.data }));
        if (!active) return;
        const candidateSlugs = [slug, ...(SLUG_ALIASES[slug] || [])];
        let data = candidateSlugs
          .map((candidate) => all.find((item) => item.slug === candidate))
          .find(Boolean);
        if (!data) {
          const lower = slug.toLowerCase();
          data = all.find((item) => (item.slug || "").toLowerCase() === lower) || null;
        }
        // Skip the re-render when the CMS agrees with the prerendered case study.
        setCs((current) =>
          current && data && stableJson(current) === stableJson(data) ? current : data,
        );
      } catch (err) {
        console.error("Error fetching case study:", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    // With prerendered data on screen, wait for idle so Firestore stays off the
    // critical path. Otherwise fetch now: the page needs the data.
    if (cached && !window.__PRERENDERING__ && "requestIdleCallback" in window) {
      idleHandle = window.requestIdleCallback(fetchCaseStudy, { timeout: 4000 });
    } else {
      fetchCaseStudy();
    }
    return () => {
      active = false;
      if (idleHandle !== undefined) window.cancelIdleCallback?.(idleHandle);
    };
  }, [slug]);

  useEffect(() => {
    if (!cs || typeof window === "undefined" || !window.__PRERENDERING__) return;
    let el = document.getElementById(PRERENDER_DATA_ID);
    if (!el) {
      el = document.createElement("script");
      el.type = "application/json";
      el.id = PRERENDER_DATA_ID;
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify({ slug, cs }).replace(/</g, "\\u003c");
  }, [slug, cs]);

  useEffect(() => {
    const handleScroll = () => {
      const videoElement = document.getElementById("videoElement");
      if (!videoElement) return;
      const scrollY = window.scrollY;
      const windowWidth = window.innerWidth - 30;
      const scale = Math.min(
        1 + scrollY * 0.0002,
        windowWidth / videoElement.offsetWidth
      );
      videoElement.style.transform = `scale(${scale})`;
    };

    window.addEventListener("scroll", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [cs]);

  const renderVideo = (url) => {
    if (!url) return null;
    if (url.includes('drive.google.com')) {
      const match = url.match(/\/d\/(.*?)\//) || url.match(/id=(.*?)(&|$)/);
      if (match && match[1]) {
        return (
          <iframe 
            src={`https://drive.google.com/file/d/${match[1]}/preview`} 
            width="100%" 
            height="100%" 
            allow="autoplay" 
            className="border-0"
            allowFullScreen
          ></iframe>
        );
      }
    }
    return <ReactPlayer url={url} width="100%" height="100%" controls={true} playing={false} />;
  };

  // Map imageSize value to CSS classes
  const getImageSizeClass = (imageSize) => {
    switch (imageSize) {
      case 'extra-small': return 'max-w-xs w-full';
      case 'small': return 'max-w-sm w-full';
      case 'medium': return 'max-w-2xl w-full';
      case 'extra-large': return 'max-w-4xl w-full';
      case 'large': return 'w-full';
      default: return 'max-w-2xl w-full';
    }
  };

  // Map imageFit value to object-fit class
  const getImageFitClass = (imageFit) => {
    return imageFit === 'cover' ? 'object-cover' : 'object-contain';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white">
        <Navbar />
        <main
          className="max-container px-5 md:px-16 lg:px-20 pt-10 pb-14"
          aria-busy="true"
          aria-label="Loading case study"
        >
          <span className="sr-only">Loading case study</span>
          <div className="mb-8 h-5 w-28 animate-pulse rounded bg-slate-200" />
          <div className="mb-10 h-12 max-w-3xl animate-pulse rounded bg-slate-200 md:h-16" />
          <div className="h-[250px] animate-pulse rounded-lg bg-slate-100 md:h-[450px] lg:h-[550px]" />
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_470px]">
            <div>
              <div className="mb-4 h-9 w-56 animate-pulse rounded bg-slate-200" />
              <div className="mb-2 h-5 w-full animate-pulse rounded bg-slate-100" />
              <div className="mb-2 h-5 w-11/12 animate-pulse rounded bg-slate-100" />
              <div className="h-5 w-3/4 animate-pulse rounded bg-slate-100" />
            </div>
            <div className="hidden gap-3 lg:flex">
              <div className="h-24 w-36 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-24 w-36 animate-pulse rounded-lg bg-slate-100" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!cs) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0c0c1e] text-white p-6 text-center font-body">
        <h2 className="text-3xl font-bold font-display mb-4">Case Study Not Found</h2>
        <p className="text-gray-400 mb-6 font-body">The case study you are looking for does not exist or has been removed.</p>
        <Link to="/work" className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold font-body transition-all">
          Go Back to Projects
        </Link>
      </div>
    );
  }

  const caseSeo = CASE_STUDY_SEO[slug] || {};
  const displayTitle = caseSeo.displayTitle || cs.title;
  const stats = caseSeo.stats || cs.stats?.map((stat) => {
    if (caseSeo.normalizeAverageStayStat && /average length of stay/i.test(stat.label || "")) {
      return { ...stat, value: "2–3 nights", label: "Average Length of Stay" };
    }
    if (
      caseSeo.normalizeTradeConnectionsStat &&
      /^500\+?$/i.test(String(stat.value || "").trim()) &&
      /qualified trade (deals|connections|enquiries)/i.test(stat.label || "")
    ) {
      return { ...stat, label: "trade connections" };
    }
    return stat;
  });
  // caseStudySeo.json can carry the whole page copy (sections, client voice, FAQs, next step).
  // Those sections replace the CMS text sections; CMS images and videos still render.
  const seoSections = Array.isArray(caseSeo.sections) && caseSeo.sections.length > 0 ? caseSeo.sections : null;
  const contentBlocks = seoSections
    ? cs.contentBlocks?.filter((block) => block.type !== "section" && block.type !== "split")
    : caseSeo.businessImpactHtml
    ? cs.contentBlocks?.map((block) =>
        block.subheading?.trim().toLowerCase() === "business impact"
          ? { ...block, paragraph: caseSeo.businessImpactHtml }
          : block,
      )
    : cs.contentBlocks;
  // Same rule as resolveMeta in scripts/seo-head.cjs, so the server title and this one match.
  // One heading style and one text style for every case study section, so CMS sections, the
  // introduction and the extra sections all match ("The Insight" heading is the reference).
  const CS_H2 = "font-display font-semibold text-[28px] md:text-[36px] leading-[34px] md:leading-[42px] text-[#0f0330] mb-4 break-words";
  const CS_BODY = "cs-case-body font-body text-[16px] md:text-[18px] leading-[1.7] text-slate-700";
  const pageTitle = caseSeo.seoTitle
    ? caseSeo.seoTitle
    : caseSeo.displayTitle
    ? `${caseSeo.displayTitle} | Mélange Digital's Work`
    : String(cs.seoTitle || "").trim() || `${String(cs.title || "").trim()} | Mélange Digital's Work`;
  const description = caseSeo.description
    ? caseSeo.description.replace(/\s+/g, " ").trim()
    : truncateMetaDescription(cs.metaDescription || cs.description || cs.intro || "");
  const renderSeoList = (items) => (
    <ul className={`cs-rendered-content ${CS_BODY} list-disc list-outside ml-6 space-y-2 max-w-[1000px]`}>
      {items.map((item) => (
        <li key={item} dangerouslySetInnerHTML={{ __html: item }} />
      ))}
    </ul>
  );
  const breadcrumbs = [
    { displayName: "Home", url: "/" },
    { displayName: "Work", url: "/work" },
    { displayName: caseSeo.breadcrumbTitle || caseSeo.displayTitle || cs.breadcrumbTitle || (displayTitle?.length > 40 ? displayTitle.substring(0, 40) + '...' : displayTitle), url: `/work/${cs.slug}` },
  ];

  return (
    <div>
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="title" content={pageTitle} data-react-helmet="true" />
        <meta name="description" content={description} />
        <meta property="og:image" content={cs.bannerImage || ""} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={description} />
        <link rel="canonical" href={`https://melangedigital.co/work/${(CANONICAL_SLUG[slug.toLowerCase()] || (cs && cs.slug) || slug).replace(/\/+$/, "")}`} data-rh="true" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Alan+Sans:wght@400;500;600;700;800&family=Baskervville:ital@1&family=Libre+Baskerville:ital@1&family=Lato:wght@400;600;700;800&display=swap"
          rel="stylesheet"
        />
      </Helmet>

      <Navbar />

      <div className="pt-28 md:pt-32 font-body text-slate-800 pb-14 transition-scrolling max-container">
        <div className="flex flex-col md:flex-col">
          {/* Breadcrumbs */}
          <div className="font-body text-[16px] lg:text-[18px] lg:px-20 px-5 lg:mb-[40px] mb-6">
            <BreadCrumbs breadcrumbs={breadcrumbs} />
          </div>

          {/* Title */}
          <div className="px-5 md:px-16 lg:px-20">
            <div className="mb-10 w-full lg:max-w-[1200px]">
              {/* Long SEO H1s (caseStudySeo.json "h1") use a smaller size than the short CMS titles. */}
              <h1
                className={`font-semibold font-display text-[#0f0330] break-words ${
                  caseSeo.h1
                    ? "text-[28px] leading-[1.2] md:text-[38px] lg:text-[44px] tracking-[-0.01em] lg:max-w-[1000px]"
                    : "text-hero"
                }`}
              >
                {caseSeo.h1 || displayTitle}
              </h1>
            </div>
          </div>

          {/* Banner Image */}
          {cs.bannerImage && (
            <div className="overflow-hidden mx-6 my-0 -mt-8 md:mt-10 md:my-10 md:mx-16 lg:mx-20 lg:rounded-[20px] rounded-[8px] border border-[#39107b]/10 shadow-[0_18px_45px_-12px_rgba(57,16,123,0.28)]">
              <img
                id="videoElement"
                src={cs.bannerImage}
                alt={displayTitle}
                className="w-full h-[250px] md:h-[450px] lg:h-[550px] object-cover transition-transform duration-100 ease-out"
                style={{ transformOrigin: "center center" }}
              />
            </div>
          )}
        </div>

        {/* Intro & Stats */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between mx-6 md:mx-16 lg:mx-20 mb-0 mt-4 md:mt-8 md:mb-0">
          <div className="mb-8 lg:mb-0 lg:mr-8">
            
            {/* Stats (Mobile only) */}
            {stats && stats.length > 0 && (
              <div className="lg:hidden flex flex-wrap gap-3 mb-[45px]">
                {stats.map((stat, idx) => (
                  <div key={idx} className="w-[145px] min-h-[100px] px-2 py-2 bg-gradient-to-l flex flex-col justify-center items-center from-blue-200 via-purple-200 to-fuchsia-200 rounded-[8px]">
                    <div className="text-zinc-900 min-h-[44px] text-[30px] font-bold font-display flex items-center justify-center">
                      {stat.value}
                    </div>
                    <div className="text-center text-black text-[11px] leading-tight font-normal font-body px-1">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Introduction heading — Alan Sans H2. A case study with its own intro copy
                opens straight from the H1. */}
            {!caseSeo.intro && (
              <h2 className={CS_H2}>
                Introduction
              </h2>
            )}
            <p className={`${CS_BODY} w-auto ${seoSections ? "lg:max-w-[1000px]" : "lg:w-[90%]"}`}>
              {caseSeo.intro || cs.intro}
            </p>
            {caseSeo.clientReportedResults && (
              <p className={`${CS_BODY} mt-4 w-auto lg:w-[90%]`}>
                {caseSeo.clientReportedResults}
              </p>
            )}
          </div>

          {/* Services & Stats (Desktop only) */}
          <div>
            {stats && stats.length > 0 && (
              <div className="lg:flex hidden flex-wrap gap-3 mb-[45px] mt-2 max-w-[470px]">
                {stats.map((stat, idx) => (
                  <div key={idx} className="w-[145px] min-h-[100px] px-2 py-2 bg-gradient-to-l flex flex-col justify-center items-center from-blue-200 via-purple-200 to-fuchsia-200 rounded-[8px]">
                    <div className="text-zinc-900 min-h-[44px] text-[30px] font-bold font-display flex items-center justify-center">
                      {stat.value}
                    </div>
                    <div className="text-center text-black text-[11px] leading-tight font-normal font-body px-1">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* The Snapshot section lists services when the page copy comes from caseStudySeo.json. */}
            {!seoSections && cs.services && cs.services.length > 0 && (
              <>
                <h3 className="font-display font-semibold text-xl md:text-2xl pb-2 text-[#0f0330]">Services</h3>
                <div className="flex flex-col">
                  {cs.services.map((srv, idx) => (
                    <p key={idx} className="whitespace-nowrap multiverse-text pb-2 text-lg font-semibold font-body">
                      {srv}
                    </p>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Approach Section */}
        {cs.approach && cs.approach.length > 0 && (
          <div className="mt-2 lg:mt-4 px-5 md:px-16 lg:px-20 max-container animate-fade-in">
            <h2 className={CS_H2}>
              Our <span className="multiverse-text font-accent italic font-normal">Approach</span>
            </h2>

            <div className="space-y-6">
              {cs.approach.map((section, appIdx) => (
                <div key={appIdx} className="pt-4">
                  <div>
                    <h3 className="text-[20px] md:text-2xl font-semibold font-display text-[#0f0330]">
                      {section.title}
                    </h3>
                  </div>
                  {section.steps && section.steps.length > 0 && (
                    section.listType === 'bullet' ? (
                      <ul className="list-disc list-outside mt-4 text-[16px] md:text-lg space-y-3 ml-6 leading-relaxed font-body text-slate-700">
                        {section.steps.map((step, stepIdx) => (
                          <li key={stepIdx}>{step}</li>
                        ))}
                      </ul>
                    ) : (
                      <ol className="list-decimal list-outside mt-4 text-[16px] md:text-lg space-y-3 ml-6 leading-relaxed font-body text-slate-700">
                        {section.steps.map((step, stepIdx) => (
                          <li key={stepIdx}>{step}</li>
                        ))}
                      </ol>
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Page copy sections from caseStudySeo.json (trusted repo content, may hold links) */}
      {seoSections && (
        <div className="px-5 md:px-16 lg:px-20 mt-0 md:mt-2 max-container mb-12">
          <div className="space-y-10">
            {seoSections.map((section) => (
              <section key={section.heading} className="flex flex-col">
                <h2 className={CS_H2}>{section.heading}</h2>
                {section.items && renderSeoList(section.items)}
                {section.subsections?.map((sub) => (
                  <div key={sub.heading} className="mt-2 mb-6 last:mb-0">
                    <h3 className="font-display font-semibold text-[20px] md:text-2xl text-[#0f0330] mb-3">
                      {sub.heading}
                    </h3>
                    {renderSeoList(sub.items)}
                  </div>
                ))}
                {section.after && (
                  <p className={`${CS_BODY} mt-5 max-w-[1000px]`}>{section.after}</p>
                )}
              </section>
            ))}
          </div>
        </div>
      )}

      {/* Dynamic Content Blocks Section */}
      {contentBlocks && contentBlocks.length > 0 && (
        <div className="px-5 md:px-16 lg:px-20 mt-0 md:mt-2 max-container mb-12">
          <div className="space-y-10">
            {contentBlocks.map((block) => (
              <div key={block.id} className="animate-fade-in">
                
                {/* TEXT SECTION */}
                {block.type === 'section' && (
                  <div className="flex flex-col">
                    {block.subheading && (
                      <h2 className={CS_H2}>
                        {block.subheading}
                      </h2>
                    )}
                    {block.paragraph && (
                      <div
                        className={`cs-rendered-content ${CS_BODY}`}
                        dangerouslySetInnerHTML={{ __html: block.paragraph }}
                      />
                    )}
                  </div>
                )}

                {/* IMAGE SECTION — size & fit options */}
                {block.type === 'image' && block.url && (
                  <div className="w-full flex justify-center">
                    <img
                      src={block.url}
                      alt="Case study content"
                      className={`${getImageSizeClass(block.imageSize)} ${block.imageSize === 'large' ? 'max-h-[600px]' : 'max-h-[480px]'} rounded-2xl shadow-lg ${getImageFitClass(block.imageFit)}`}
                    />
                  </div>
                )}

                {/* IMAGE ROW SECTION — 2 or 3 images side by side */}
                {block.type === 'image-row' && block.images && block.images.some(img => img) && (
                  <div className={`grid gap-4 md:gap-6 ${(block.columns || 2) === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-3'}`}>
                    {block.images.map((imgUrl, imgIdx) =>
                      imgUrl ? (
                        <div key={imgIdx} className="w-full overflow-hidden rounded-2xl shadow-md">
                          <img
                            src={imgUrl}
                            alt={`Case study image ${imgIdx + 1}`}
                            className={`w-full h-[220px] md:h-[280px] lg:h-[340px] ${getImageFitClass(block.imageFit || 'cover')}`}
                          />
                        </div>
                      ) : null
                    )}
                  </div>
                )}

                {/* VIDEO SECTION */}
                {block.type === 'video' && block.url && (
                  <div className="w-full flex justify-center">
                    <div className="w-full max-w-4xl aspect-video rounded-2xl overflow-hidden shadow-xl bg-black/5 dark:bg-white/5 flex items-center justify-center">
                      {renderVideo(block.url)}
                    </div>
                  </div>
                )}

                {/* SPLIT SCREEN SECTION */}
                {block.type === 'split' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center py-6 lg:py-10">
                    <div className={`lg:col-span-7 flex flex-col justify-center ${block.imagePosition === 'left' ? 'lg:order-2 order-2' : 'lg:order-1 order-2'}`}>
                      {block.subheading && (
                        <h2 className={CS_H2}>
                          {block.subheading}
                        </h2>
                      )}
                      {block.paragraph && (
                        <div
                          className={`cs-rendered-content ${CS_BODY} break-words`}
                          dangerouslySetInnerHTML={{ __html: block.paragraph }}
                        />
                      )}
                    </div>
                    {block.url && (
                      <div className={`lg:col-span-5 w-full flex justify-center ${block.imagePosition === 'left' ? 'lg:order-1 order-1' : 'lg:order-2 order-1'}`}>
                        <div className="relative group w-full">
                          <div className="absolute inset-0 bg-gradient-to-r from-purple-500/20 to-blue-500/20 rounded-[32px] blur-xl group-hover:blur-2xl transition-all duration-500 opacity-0 group-hover:opacity-100"></div>
                          <img
                            src={block.url}
                            alt={block.subheading || "Case study split content"}
                            className={`${getImageSizeClass(block.imageSize)} ${block.imageSize === 'large' ? 'max-h-[600px]' : 'max-h-[480px]'} rounded-[32px] shadow-2xl object-cover relative z-10 border border-black/5 dark:border-white/10`}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
                
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results Section — displayed as blocks */}
      {cs.results && cs.results.length > 0 && (
        <div className="px-5 md:px-16 lg:px-20 mt-12 md:mt-20 max-container mb-16">
          <h2 className={`${CS_H2} md:mb-6`}>
            Results
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            {cs.results.map((res, idx) => (
              <div
                key={idx}
                className="relative group p-5 md:p-6 bg-gradient-to-br from-white to-slate-50 border border-slate-200 rounded-2xl shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 overflow-hidden"
              >
                {/* Decorative accent */}
                <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-purple-500 via-blue-500 to-fuchsia-500 rounded-l-2xl"></div>
                <div className="pl-4">
                  <div className="w-7 h-7 bg-gradient-to-br from-purple-100 to-blue-100 rounded-full flex items-center justify-center mb-3">
                    <span className="text-purple-600 font-bold text-xs font-display">{idx + 1}</span>
                  </div>
                  <p className="text-[15px] md:text-[16px] leading-relaxed text-slate-800 font-medium font-body">
                    {res}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Client voice */}
      {caseSeo.clientVoice && (
        <div className="px-5 md:px-16 lg:px-20 max-container mb-12">
          <h2 className={CS_H2}>Client voice</h2>
          <figure className="relative max-w-[1000px] rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-6 md:p-8 overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-purple-500 via-blue-500 to-fuchsia-500" aria-hidden="true"></div>
            <blockquote className={`${CS_BODY} italic`}>
              <p>&ldquo;{caseSeo.clientVoice.quote}&rdquo;</p>
            </blockquote>
            <figcaption className="mt-4 font-body text-[15px] md:text-[16px] text-slate-600">
              - <span className="font-semibold text-[#0f0330]">{caseSeo.clientVoice.name}</span>
              {caseSeo.clientVoice.role && <>, {caseSeo.clientVoice.role}</>}
            </figcaption>
          </figure>
        </div>
      )}

      {/* Related work — image cards */}
      {caseSeo.nextStep?.related?.length > 0 && (
        <div className="px-5 md:px-16 lg:px-20 max-container mb-16 md:mb-20">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6 md:mb-8">
            <h2 className={`${CS_H2} !mb-0`}>
              Related <span className="multiverse-text font-accent italic font-normal">work</span>
            </h2>
            {caseSeo.nextStep.primary && (
              <Link
                to={caseSeo.nextStep.primary.href}
                className="group inline-flex items-center gap-2 font-body text-[15px] md:text-[16px] font-semibold text-[#6e1eee] hover:text-[#0f0330] transition-colors"
              >
                View all work
                <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">→</span>
              </Link>
            )}
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
            {caseSeo.nextStep.related.map((item) => (
              <li key={item.href}>
                <Link
                  to={item.href}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-purple-300 hover:shadow-[0_18px_40px_rgba(110,30,238,0.16)]"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                    {item.image && (
                      <img
                        src={cloudinaryUrl(item.image, 800)}
                        srcSet={cloudinarySrcSet(item.image, [480, 800, 1200])}
                        sizes="(min-width: 768px) 33vw, 100vw"
                        alt={item.label}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0f0330]/60 via-transparent to-transparent" aria-hidden="true"></div>
                    {item.tag && (
                      <span className="absolute left-4 bottom-4 rounded-full bg-white/90 px-3 py-1 font-body text-[12px] font-semibold uppercase tracking-wide text-[#0f0330] backdrop-blur">
                        {item.tag}
                      </span>
                    )}
                    <span
                      className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 group-hover:rotate-45"
                      aria-hidden="true"
                    >
                      <img src="/destination-marketing-agency/images/arrow-top-right-purple.svg" width="12" height="12" alt="" />
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5 md:p-6">
                    <h3 className="font-display font-semibold text-[19px] md:text-[21px] leading-snug text-[#0f0330] [overflow-wrap:anywhere] transition-colors group-hover:text-[#6e1eee]">
                      {item.label}
                    </h3>
                    {item.caption && (
                      <p className="mt-2 font-body text-[15px] leading-relaxed text-slate-600">{item.caption}</p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* FAQs — same accordion look as the Home / service page FAQs. Answers stay in the HTML
          when collapsed; FAQPage JSON-LD is added server-side in scripts/seo-head.cjs. */}
      {Array.isArray(caseSeo.faqs) && caseSeo.faqs.length > 0 && (
        <section className="px-5 md:px-16 lg:px-20 max-container mb-16 md:mb-20" aria-label="Frequently Asked Questions">
          <h2 className={CS_H2}>FAQs</h2>
          <div className="flex max-w-[1000px] flex-col gap-4">
            {caseSeo.faqs.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={faq.question}
                  className={`overflow-hidden rounded-2xl border bg-white transition-colors duration-200 hover:border-[#39107b]/25 ${
                    isOpen ? "border-[#39107b]/25 shadow-[0_10px_30px_-12px_rgba(57,16,123,0.2)]" : "border-[#39107b]/10"
                  }`}
                >
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-4 px-[18px] py-[14px] text-left md:px-6 md:py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6e1eee]"
                    onClick={() => setOpenFaqIndex((prev) => (prev === idx ? null : idx))}
                    aria-expanded={isOpen}
                  >
                    <h3 className="flex-1 pr-4 font-body text-[17px] md:text-[18px] font-medium leading-[1.4] text-[#0f0330]">
                      {faq.question}
                    </h3>
                    <span
                      className={`relative h-6 w-6 flex-none text-[#0f0330] transition-transform duration-[250ms] ${isOpen ? "rotate-180" : ""}`}
                      aria-hidden="true"
                    >
                      <span className="absolute left-2 top-1.5 h-2 w-2 rotate-45 border-b-2 border-r-2 border-current" />
                    </span>
                  </button>
                  <div className="px-[18px] pb-4 md:px-6 md:pb-5" hidden={!isOpen}>
                    <p className="font-body text-[16px] leading-[1.6] text-[#1b1d1e99]">{faq.answer}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Next step — pre-footer banner, same look as the home page "India Is Choosing" CTA */}
      {caseSeo.nextStep && (caseSeo.nextStep.primary || caseSeo.nextStep.secondary) && (
        <section className="relative isolate overflow-hidden border-t border-[#0f0330]/[0.06] bg-white px-5 py-16 md:py-20 text-center">
          <img
            src="/assets/Footers/Work footer.webp"
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-white/40 via-transparent to-white/60" aria-hidden="true"></div>
          <div className="mx-auto flex max-w-[820px] flex-col items-center">
            <p className="mb-3 font-body text-[13px] md:text-[14px] font-semibold uppercase tracking-[0.18em] text-[#6e1eee]">
              Next step
            </p>
            <h2 className="font-display font-semibold text-[32px] md:text-[48px] leading-[1.1] tracking-[-0.02em] text-[#2b0f72]">
              {caseSeo.nextStep.heading || "Want your campaign on this page"}{" "}
              <span className="font-accent italic font-normal text-[#7123ee]">
                {caseSeo.nextStep.headingAccent || "next?"}
              </span>
            </h2>
            <div className="mt-8 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-center md:gap-4">
              {caseSeo.nextStep.primary && (
                <MelangeCta
                  to={caseSeo.nextStep.primary.href}
                  className="btn-anim--keep-label !w-full sm:!w-max text-left !text-[15px] sm:!text-[16px]"
                >
                  {caseSeo.nextStep.primary.label}
                </MelangeCta>
              )}
              {caseSeo.nextStep.secondary && (
                <MelangeCta
                  to={caseSeo.nextStep.secondary.href}
                  className="btn-anim--keep-label !w-full sm:!w-max text-left !text-[15px] sm:!text-[16px] !bg-none !bg-white/80 !text-[#2b0f72] !border-[#c9a8ff] backdrop-blur"
                  iconClassName="!bg-[#6e1eee] [&>img]:invert [&>img]:brightness-0"
                >
                  {caseSeo.nextStep.secondary.label}
                </MelangeCta>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Related Works section */}
      <Footer />
    </div>
  );
};

export default CaseStudyDetail;
