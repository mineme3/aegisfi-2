import Firecrawl from "@mendable/firecrawl-js";
import { sanitizeUntrustedText } from "@/lib/agent/sanitizer";
import type { OffChainSnapshot } from "@/lib/types";

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[::1\]|172\.(1[6-9]|2\d|3[01])\.)/i;

export function isPublicHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    if (!parsed.hostname || PRIVATE_HOST_RE.test(parsed.hostname)) {
      return false;
    }
    if (parsed.hostname.endsWith(".local") || parsed.hostname.endsWith(".internal")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function checkUrlReachable(url: string): Promise<boolean> {
  if (!isPublicHttpUrl(url)) return false;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.endsWith(".invalid")) return false;
    let res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(4500),
    });
    if (res.status === 405 || res.status === 403) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(4500),
      });
    }
    return res.ok;
  } catch {
    return false;
  }
}

function extractClaimsFromText(cleanText: string): string[] {
  const patterns: Array<[RegExp, string]> = [
    [/mint\s*(authority\s*)?(is\s*)?(revoked|renounced|disabled|locked)/i, "Claims mint authority is revoked"],
    [/freeze\s*(authority\s*)?(is\s*)?(revoked|renounced|disabled|zero)/i, "Claims freeze authority is disabled"],
    [/audited\s+by\s+(certik|ottersec|neodyme|halborn|sec3|hacken|zellic)/i, "Claims third-party security audit"],
    [/(lp|liquidity)\s*(is\s*)?(burned|locked)/i, "Claims liquidity is burned or locked"],
    [/open[\s-]?source|github\.com/i, "References open-source code repository"],
  ];

  const claims: string[] = [];
  for (const [re, label] of patterns) {
    const m = cleanText.match(re);
    if (m) {
      claims.push(`${label} ("${m[0].slice(0, 60)}")`);
    }
  }
  return claims;
}

const AUDIT_PROVIDERS = [
  "certik",
  "ottersec",
  "neodyme",
  "sec3",
  "halborn",
  "hacken",
  "zellic",
  "kudelski",
  "trailofbits",
  "quantstamp",
];

function isLikelyAuditLink(link: string, projectHostname: string): boolean {
  try {
    const parsed = new URL(link);
    const lower = link.toLowerCase();
    const host = parsed.hostname.toLowerCase();
    if (AUDIT_PROVIDERS.some((firm) => lower.includes(firm))) {
      return true;
    }
    if (/\baudit(s|ed)?\b/i.test(parsed.pathname) || lower.endsWith(".pdf")) {
      return true;
    }
    if (
      projectHostname &&
      (host === projectHostname || host.endsWith(`.${projectHostname}`)) &&
      /\/security\b/i.test(parsed.pathname)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function pickAuditAndGithubLinks(
  links: string[],
  projectUrl: string,
): {
  claimedAuditUrl: string | null;
  githubUrl: string | null;
} {
  let claimedAuditUrl: string | null = null;
  let githubUrl: string | null = null;
  let projectHostname = "";
  try {
    projectHostname = new URL(projectUrl).hostname.toLowerCase();
  } catch {
    projectHostname = "";
  }

  for (const link of links) {
    if (!isPublicHttpUrl(link)) continue;
    if (!claimedAuditUrl && isLikelyAuditLink(link, projectHostname)) {
      claimedAuditUrl = link;
    }
    if (
      !githubUrl &&
      /^https:\/\/(www\.)?github\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+/i.test(
        link,
      )
    ) {
      githubUrl = link;
    }
  }
  return { claimedAuditUrl, githubUrl };
}

export interface AnalyzeOffChainResult {
  snapshot: OffChainSnapshot;
  sanitizedExcerpt: string;
  degraded: boolean;
}

export async function analyzeProjectSite(
  projectUrl: string | null,
): Promise<AnalyzeOffChainResult> {
  if (!projectUrl || !isPublicHttpUrl(projectUrl)) {
    return {
      degraded: false,
      sanitizedExcerpt: "",
      snapshot: {
        siteReachable: false,
        pagesCrawled: 0,
        claimedAuditUrl: null,
        auditLinkValid: null,
        githubUrl: null,
        githubReachable: null,
        extractedClaims: [],
        contradictions: [],
      },
    };
  }

  const parsed = new URL(projectUrl);
  if (parsed.hostname.endsWith(".invalid")) {
    return {
      degraded: false,
      sanitizedExcerpt: "",
      snapshot: {
        siteReachable: false,
        pagesCrawled: 0,
        claimedAuditUrl: null,
        auditLinkValid: null,
        githubUrl: null,
        githubReachable: null,
        extractedClaims: [],
        contradictions: [],
      },
    };
  }

  const firecrawlKey = process.env.FIRECRAWL_API_KEY?.trim();
  let cleanText = "";
  let discoveredLinks: string[] = [];
  let pagesCrawled = 0;
  let degraded = false;

  if (firecrawlKey) {
    try {
      const client = new Firecrawl({ apiKey: firecrawlKey });
      const doc = await client.scrape(projectUrl, {
        formats: ["markdown", "links"],
        onlyMainContent: true,
        timeout: 10_000,
      });
      cleanText = sanitizeUntrustedText(doc.markdown ?? "", 4500);
      discoveredLinks = Array.isArray(doc.links) ? doc.links : [];
      pagesCrawled = cleanText.length > 0 ? 1 : 0;
    } catch {
      degraded = true;
    }
  } else {
    degraded = true;
  }

  if (pagesCrawled === 0) {
    try {
      const res = await fetch(projectUrl, {
        headers: { "User-Agent": "AegisFi-AuditBot/1.0" },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const html = await res.text();
        const hrefs = Array.from(
          html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi),
        ).map((m) => m[1]);
        discoveredLinks = Array.from(new Set([...discoveredLinks, ...hrefs]));
        cleanText = sanitizeUntrustedText(html, 4500);
        pagesCrawled = cleanText.length > 0 ? 1 : 0;
      }
    } catch {
      // Leave unreachable
    }
  }

  const { claimedAuditUrl, githubUrl } = pickAuditAndGithubLinks(
    discoveredLinks,
    projectUrl,
  );
  const [auditLinkValid, githubReachable] = await Promise.all([
    claimedAuditUrl ? checkUrlReachable(claimedAuditUrl) : Promise.resolve(null),
    githubUrl ? checkUrlReachable(githubUrl) : Promise.resolve(null),
  ]);

  const extractedClaims = extractClaimsFromText(cleanText);

  return {
    degraded,
    sanitizedExcerpt: cleanText.slice(0, 2200),
    snapshot: {
      siteReachable: pagesCrawled > 0,
      pagesCrawled,
      claimedAuditUrl,
      auditLinkValid,
      githubUrl,
      githubReachable,
      extractedClaims,
      contradictions: [],
    },
  };
}
