import type { SearchSource, SourceTier } from "../../shared/types.js";

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "source",
  "igshid",
]);

const OFFICIAL_OR_GOV_DOMAINS = new Set([
  "iea.org",
  "eia.gov",
  "imf.org",
  "worldbank.org",
  "oecd.org",
  "un.org",
  "ecb.europa.eu",
  "ec.europa.eu",
  "eurostat.ec.europa.eu",
  "federalreserve.gov",
  "bls.gov",
  "census.gov",
  "bis.org",
  "wto.org",
  "who.int",
  "irena.org",
  "npci.org.in",
  "rbi.org.in",
  "ofgem.gov.uk",
  "energy.gov",
  "nrel.gov",
]);

const FILING_DOMAINS = new Set([
  "sec.gov",
  "annualreports.com",
  "sedarplus.ca",
  "companieshouse.gov.uk",
]);

const RESEARCH_DOMAINS = new Set([
  "reuters.com",
  "bloomberg.com",
  "ft.com",
  "wsj.com",
  "economist.com",
  "spglobal.com",
  "mckinsey.com",
  "bcg.com",
  "deloitte.com",
  "pwc.com",
  "kpmg.com",
  "ey.com",
  "nature.com",
  "science.org",
  "arxiv.org",
  "brookings.edu",
  "pewresearch.org",
  "ember-energy.org",
  "rmi.org",
  "statista.com",
  "woodmac.com",
  "windeurope.org",
  "ehpa.org",
  "seia.org",
  "bnef.com",
  "semi.org",
  "iea-pvps.org",
  "lazard.com",
  "sia-partners.com",
  "semiconductors.org",
]);

const LOW_TRUST_DOMAINS = new Set([
  "pinterest.com",
  "quora.com",
  "reddit.com",
  "youtube.com",
  "tiktok.com",
  "facebook.com",
  "instagram.com",
  "medium.com",
]);

function normalizeHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function matchesDomainSet(host: string, set: Set<string>): boolean {
  if (set.has(host)) return true;
  for (const domain of set) {
    if (host.endsWith(`.${domain}`)) return true;
  }
  return false;
}

export function extractPublisher(rawUrl: string): string {
  const host = normalizeHost(rawUrl);
  return host || rawUrl;
}

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = "";
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");

    const keptParams: Array<[string, string]> = [];
    u.searchParams.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower)) return;
      keptParams.push([key, value]);
    });
    keptParams.sort((a, b) => a[0].localeCompare(b[0]));

    u.search = "";
    for (const [key, value] of keptParams) {
      u.searchParams.append(key, value);
    }

    if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
      u.pathname = u.pathname.slice(0, -1);
    }

    return u.toString();
  } catch {
    return rawUrl.trim();
  }
}

export function classifySourceTier(rawUrl: string): {
  tier: SourceTier;
  score: number;
  domain: string;
} {
  const host = normalizeHost(rawUrl);
  if (!host) return { tier: "general", score: 20, domain: "" };

  if (
    /\.gov(\.[a-z]{2})?$/.test(host) ||
    host.endsWith(".europa.eu") ||
    host.endsWith(".int") ||
    matchesDomainSet(host, OFFICIAL_OR_GOV_DOMAINS)
  ) {
    return {
      tier: host.includes(".gov") ? "government" : "official",
      score: host.includes(".gov") ? 100 : 95,
      domain: host,
    };
  }

  if (
    host.startsWith("investor.") ||
    host.startsWith("ir.") ||
    matchesDomainSet(host, FILING_DOMAINS)
  ) {
    return { tier: "filing", score: 88, domain: host };
  }

  if (
    host.endsWith(".edu") ||
    /\.ac\.[a-z]{2}$/.test(host) ||
    matchesDomainSet(host, RESEARCH_DOMAINS)
  ) {
    return { tier: "research", score: 75, domain: host };
  }

  if (matchesDomainSet(host, LOW_TRUST_DOMAINS)) {
    return { tier: "general", score: 20, domain: host };
  }

  return { tier: "general", score: 45, domain: host };
}

/**
 * Deduplicates search sources by canonical URL, ranks official/government/filing/research
 * domains highest, and limits results per domain to preserve source diversity.
 */
export function deduplicateAndRankSources(
  sources: SearchSource[],
  maxPerDomain = 2
): SearchSource[] {
  const bestByCanonical = new Map<string, SearchSource>();

  for (const source of sources) {
    const canonical = source.canonicalUrl || canonicalizeUrl(source.url);
    const normalizedSource: SearchSource = { ...source, canonicalUrl: canonical };
    const existing = bestByCanonical.get(canonical);
    if (!existing || normalizedSource.score > existing.score) {
      bestByCanonical.set(canonical, normalizedSource);
    }
  }

  const sorted = Array.from(bestByCanonical.values()).sort((a, b) => b.score - a.score);
  const perDomainCounts = new Map<string, number>();
  const filtered: SearchSource[] = [];

  for (const item of sorted) {
    const domain = normalizeHost(item.canonicalUrl);
    const currentCount = perDomainCounts.get(domain) ?? 0;
    if (currentCount >= maxPerDomain) continue;
    perDomainCounts.set(domain, currentCount + 1);
    filtered.push(item);
  }

  return filtered;
}
