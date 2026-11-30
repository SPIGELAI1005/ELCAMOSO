/**
 * Central route SEO policy - indexable marketing vs noindex app/functional pages.
 */

import { isFusionEnabled, isSymphonyEnabled, isWorldsEngineEnabled } from "@/lib/experiences/flags";
import type { SeoRoutePolicy, SeoRobots } from "./types";
import { SEO_CONFIG } from "./config";

const IMG = SEO_CONFIG.defaultImage;
const ALT = SEO_CONFIG.defaultImageAlt;

/** Public marketing + legal pages that may appear in the sitemap. */
export const INDEXABLE_ROUTE_POLICIES: SeoRoutePolicy[] = [
  {
    path: "/",
    indexable: true,
    title: SEO_CONFIG.defaultTitle,
    description: SEO_CONFIG.defaultDescription,
    image: IMG,
    imageAlt: ALT,
    includeOrganization: true,
    includeSoftwareApplication: true,
  },
  {
    path: "/explore",
    indexable: true,
    title: "Explore Experiences - Engine, Symphony, World, Fusion | ELCAMOSO",
    description:
      "Choose what motion becomes. Explore Engine, Symphony, World, and Fusion experiences that turn EV motion into sound.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Explore", path: "/explore" },
    ],
  },
  {
    path: "/sounds",
    indexable: true,
    title: "Sound Experiences - Engines, Music & Worlds | ELCAMOSO",
    description:
      "Browse motion-responsive sound experiences: engine profiles, music genres, and immersive worlds. Free access includes Racing V10, American Muscle V8, Dracula Carriage and Latino Fiesta.",
    image: "/og/engine.png",
    imageAlt: "ELCAMOSO sound experiences",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Explore", path: "/explore" },
      { name: "Sounds", path: "/sounds" },
    ],
  },
  {
    path: "/symphony",
    indexable: true,
    title: "Drive Symphony - Music Shaped by Your Drive | ELCAMOSO",
    description:
      "Drive Symphony turns acceleration, cruising, and braking into a reactive musical arrangement that evolves with every drive.",
    image: "/og/symphony.png",
    imageAlt: "ELCAMOSO Drive Symphony",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Explore", path: "/explore" },
      { name: "Symphony", path: "/symphony" },
    ],
  },
  {
    path: "/worlds",
    indexable: true,
    title: "World Experiences - Enter Another World | ELCAMOSO",
    description:
      "Enter another world. Motion wakes Space Drive, Cyber City, Storm Run, Arcade and Ocean.",
    image: "/og/worlds.png",
    imageAlt: "ELCAMOSO World experiences",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Explore", path: "/explore" },
      { name: "Worlds", path: "/worlds" },
    ],
  },
  {
    path: "/fusion",
    indexable: true,
    title: "Fusion - Engine Meets Music | ELCAMOSO",
    description:
      "Fusion blends reactive Engine sound with Drive Symphony into one motion-responsive experience for your EV.",
    image: "/og/fusion.png",
    imageAlt: "ELCAMOSO Fusion",
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Explore", path: "/explore" },
      { name: "Fusion", path: "/fusion" },
    ],
  },
  {
    path: "/pricing",
    indexable: true,
    title: "Pricing | ELCAMOSO",
    description:
      "Racing V10, American Muscle V8, Dracula Carriage and Latino Fiesta are free. Drive+, Drive the Music and Lifetime unlock the rest of the library.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Pricing", path: "/pricing" },
    ],
  },
  {
    path: "/credits",
    indexable: true,
    title: "Sound Credits & Licences | ELCAMOSO",
    description:
      "Recording credits and licences used in ELCAMOSO motion-to-sound experiences for electric vehicles.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Credits", path: "/credits" },
    ],
  },
  {
    path: "/story",
    indexable: true,
    title: "Story - Turn Motion Into Sound | ELCAMOSO",
    description:
      "Why ELCAMOSO exists: turn EV motion into sound live in the cabin, or hear it later from a private Silent Capture journey.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Story", path: "/story" },
    ],
  },
  {
    path: "/about",
    indexable: false,
    title: "About ELCAMOSO",
    description:
      "Why ELCAMOSO exists: turn EV motion into sound live in the cabin, or hear it later from a private Silent Capture journey.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Story", path: "/story" },
    ],
  },
  {
    path: "/science",
    indexable: true,
    title: "Science - How Motion Becomes Music | ELCAMOSO",
    description:
      "How ELCAMOSO turns speed, acceleration, and continuity into Movement, Richness, and Release for Symphony Experiences.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Science", path: "/science" },
    ],
  },
  {
    path: "/crew",
    indexable: true,
    title: "Crew - Smiles, Levels & Leaderboard | ELCAMOSO",
    description:
      "How ELCAMOSO Smiles work: earn on every drive, climb the levels, top the weekly board.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Crew", path: "/crew" },
    ],
  },
  {
    path: "/news",
    indexable: true,
    title: "News | ELCAMOSO",
    description: "The latest from ELCAMOSO: new sounds, Crew levels, Smiles per Mile and more.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "News", path: "/news" },
    ],
  },
  {
    path: "/instructions",
    indexable: true,
    title: "How to Use ELCAMOSO | Setup & Drive Guide",
    description:
      "Step-by-step guide: set up while parked, choose your sound, start Live or Silent Capture mode, pair your phone, and hear your drive.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Instructions", path: "/instructions" },
    ],
  },
  {
    path: "/faq",
    indexable: true,
    title: "Frequently Asked Questions | ELCAMOSO",
    description:
      "Common questions about ELCAMOSO: what it is, who it's for, phone and browser compatibility, Live sound vs Silent Capture, free access, plans, and vehicle safety.",
    image: IMG,
    imageAlt: ALT,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "FAQ", path: "/faq" },
    ],
  },
  {
    path: "/legal",
    indexable: true,
    title: "Legal | ELCAMOSO",
    description:
      "Legal information for ELCAMOSO: Impressum, privacy, cookies, terms, and accessibility.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/impressum",
    indexable: true,
    title: "Impressum | ELCAMOSO",
    description: "Impressum and legal disclosure for ELCAMOSO (operator identity and contact).",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/privacy",
    indexable: true,
    title: "Privacy Policy | ELCAMOSO",
    description:
      "How ELCAMOSO handles personal data. Motion data stays on-device unless you explicitly ask for cloud.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/cookies",
    indexable: true,
    title: "Cookie Notice | ELCAMOSO",
    description:
      "How ELCAMOSO uses cookies and similar storage, and how you can reset consent preferences.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/terms",
    indexable: true,
    title: "Terms of Use | ELCAMOSO",
    description:
      "Terms of use for the ELCAMOSO web app and motion-responsive sound experiences for EVs.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/withdrawal",
    indexable: true,
    title: "Right of withdrawal | ELCAMOSO",
    description:
      "14-day statutory withdrawal information (Widerrufsbelehrung) and model withdrawal form for ELCAMOSO subscriptions.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/cancel",
    indexable: true,
    title: "Cancel contract | ELCAMOSO",
    description:
      "Cancel your ELCAMOSO subscription (Verträge hier kündigen) under German consumer contract law.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/rewards",
    indexable: true,
    title: "Founders, Crew & Rewards Terms | ELCAMOSO",
    description:
      "Terms for the ELCAMOSO Founders Pack, Founders Test Crew, Smiles, Smile Shop, invites, leaderboards and promotions.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/accessibility",
    indexable: true,
    title: "Accessibility | ELCAMOSO",
    description:
      "Accessibility statement for ELCAMOSO: usable motion-to-sound experiences on the web, including reduced motion.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/legal/report",
    indexable: true,
    title: "Report content | ELCAMOSO",
    description:
      "Report illegal or infringing user content on ELCAMOSO (shares, snippets, or Smiles cards) under the EU Digital Services Act.",
    image: IMG,
    imageAlt: ALT,
  },
];

/** App / functional / ephemeral routes - noindex (still may have social OG). */
export const NOINDEX_ROUTE_POLICIES: SeoRoutePolicy[] = [
  {
    path: "/drive",
    indexable: false,
    title: "Drive | ELCAMOSO",
    description: "Active ELCAMOSO drive session. Turn motion into sound in the cabin.",
  },
  {
    path: "/demo",
    indexable: false,
    title: "Demo Drive | ELCAMOSO",
    description: "Try ELCAMOSO with on-screen pedals. No vehicle sensors required.",
  },
  {
    path: "/studio",
    indexable: false,
    title: "Studio | ELCAMOSO",
    description: "Create Sound, Symphony, and Fusion experience presets.",
  },
  {
    path: "/garage",
    indexable: false,
    title: "Garage | ELCAMOSO",
    description: "Your saved Sound Profiles and experience presets.",
  },
  {
    path: "/rewards",
    indexable: false,
    title: "Sound Spin - ELCAMOSO",
    description: "Monthly Sound Spin rewards for verified ELCAMOSO accounts.",
  },
  {
    path: "/calibrate",
    indexable: false,
    title: "Calibrate - ELCAMOSO",
    description: "Motion calibration for ELCAMOSO.",
  },
  {
    path: "/settings",
    indexable: false,
    title: "Settings - ELCAMOSO",
    description: "ELCAMOSO settings.",
  },
  {
    path: "/onboarding",
    indexable: false,
    title: "Onboarding - ELCAMOSO",
    description: "Get started with ELCAMOSO.",
  },
  {
    path: "/replay",
    indexable: false,
    title: "Replay - ELCAMOSO",
    description: "Replay a recorded drive.",
  },
  {
    path: "/journeys",
    indexable: false,
    title: "Journeys - ELCAMOSO",
    description: "Your Drive Songs and Drive DNA.",
  },
  {
    path: "/share",
    indexable: false,
    title: "Shared sound - ELCAMOSO",
    description: "Listen to a shared ELCAMOSO Studio sound.",
    image: IMG,
    imageAlt: ALT,
  },
  {
    path: "/share/drive",
    indexable: false,
    title: "This drive made a song. | ELCAMOSO",
    description: "A Drive Song created with ELCAMOSO. No route or GPS is shared.",
    image: "/og/drive-song.png",
    imageAlt: "ELCAMOSO Drive Song",
  },
  {
    path: "/pair",
    indexable: false,
    nofollow: true,
    title: "Pair phone - ELCAMOSO",
    description: "Pair your phone while parked or let a passenger connect.",
  },
  {
    path: "/connect",
    indexable: false,
    nofollow: true,
    title: "Connect - ELCAMOSO",
    description: "Connect to an ELCAMOSO drive session.",
  },
  {
    path: "/upgrade",
    indexable: false,
    nofollow: true,
    title: "Drive+ - ELCAMOSO",
    description: "Upgrade to ELCAMOSO Drive+.",
  },
  {
    path: "/auth",
    indexable: false,
    nofollow: true,
    title: "Sign in - ELCAMOSO",
    description: "Account sign-in.",
  },
  {
    path: "/debug",
    indexable: false,
    nofollow: true,
    title: "Debug - ELCAMOSO",
    description: "Developer diagnostics.",
  },
  {
    path: "/admin",
    indexable: false,
    nofollow: true,
    title: "Admin - ELCAMOSO",
    description: "ELCAMOSO admin.",
  },
  {
    path: "/recorder",
    indexable: false,
    nofollow: true,
    title: "Drive sensor recorder - ELCAMOSO",
    description: "Internal drive sensor recorder.",
  },
  {
    path: "/rumoso",
    indexable: false,
    nofollow: true,
    title: "RUMOSO — Running Motion Sound",
    description: "Run the music — coming soon.",
    image: "/rumoso/hero/rumoso-og-1200x630.jpg",
    imageAlt: "RUMOSO — Running Motion Sound",
  },
  {
    path: "/run",
    indexable: false,
    nofollow: true,
    title: "RUMOSO — Running Motion Sound",
    description: "Run the music — coming soon.",
    image: "/rumoso/hero/rumoso-og-1200x630.jpg",
    imageAlt: "RUMOSO — Running Motion Sound",
  },
];

export function robotsForPolicy(policy: Pick<SeoRoutePolicy, "indexable" | "nofollow">): SeoRobots {
  if (!policy.indexable) {
    return policy.nofollow ? "noindex, nofollow" : "noindex, follow";
  }
  return "index, follow";
}

/** Sitemap paths - feature-flag aware; never includes private/app routes. */
export function getSitemapPaths(): string[] {
  return INDEXABLE_ROUTE_POLICIES.filter((p) => {
    if (p.path === "/symphony" && !isSymphonyEnabled()) return false;
    if (p.path === "/fusion" && !isFusionEnabled()) return false;
    if (p.path === "/worlds" && !isWorldsEngineEnabled()) return false;
    return p.indexable;
  }).map((p) => p.path);
}

export function findRoutePolicy(path: string): SeoRoutePolicy | null {
  const normalized = path.split("?")[0] || "/";
  const exact =
    INDEXABLE_ROUTE_POLICIES.find((p) => p.path === normalized) ??
    NOINDEX_ROUTE_POLICIES.find((p) => p.path === normalized);
  if (exact) return exact;

  // Prefix match for dynamic segments
  for (const p of NOINDEX_ROUTE_POLICIES) {
    if (p.path !== "/" && normalized.startsWith(`${p.path}/`)) return p;
  }
  return null;
}

export const SITEMAP_PATH = "/sitemap.xml";
