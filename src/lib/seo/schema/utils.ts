import { DEFAULT_SITE_URL, getSiteUrl } from "./constants"

/**
 * Normalizes a relative path or full URL into a canonical HTTPS URL without trailing slash
 * (except for the root URL itself).
 */
export function toCanonicalUrl(pathOrUrl: string, siteUrl = getSiteUrl()): string {
  const base = getSiteUrl(siteUrl)
  const trimmed = (pathOrUrl || "").trim()

  if (!trimmed || trimmed === "/") {
    return base
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      const pathname = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "")
      return `${parsed.origin}${pathname}`
    } catch {
      return base
    }
  }

  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`
  const cleanPath = normalizedPath.replace(/\/+$/, "")
  return `${base}${cleanPath}`
}

/**
 * Resolves a relative or absolute image path into an absolute URL safe for Schema.org.
 * Rejects unsafe protocols such as javascript: or data:.
 */
export function toAbsoluteImageUrl(
  src?: string | null,
  fallbackPath?: string | null,
  siteUrl = getSiteUrl()
): string | undefined {
  const candidate = (src || "").trim()
  const base = getSiteUrl(siteUrl)

  const resolve = (value: string): string | undefined => {
    if (!value) return undefined
    const lower = value.toLowerCase()
    if (lower.startsWith("javascript:") || lower.startsWith("data:") || lower.startsWith("vbscript:")) {
      return undefined
    }
    if (/^https?:\/\//i.test(value)) {
      try {
        const parsed = new URL(value)
        return parsed.toString()
      } catch {
        return undefined
      }
    }
    const normalizedPath = value.startsWith("/") ? value : `/${value}`
    return `${base}${normalizedPath}`
  }

  return resolve(candidate) || (fallbackPath ? resolve(fallbackPath) : undefined)
}

/**
 * Validates that an external URL uses http:// or https://.
 */
export function sanitizeExternalUrl(url?: unknown): string | null {
  if (typeof url !== "string") return null
  const trimmed = url.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

/**
 * Safely extracts verified HTTP(S) profile URLs from an Author's socialLinks JSON field.
 */
export function extractSameAsUrls(socialLinks?: unknown): string[] {
  if (!socialLinks) return []

  const rawValues: unknown[] = Array.isArray(socialLinks)
    ? socialLinks
    : typeof socialLinks === "object"
      ? Object.values(socialLinks as Record<string, unknown>)
      : []

  const unique = new Set<string>()
  for (const val of rawValues) {
    const safe = sanitizeExternalUrl(val)
    if (safe) unique.add(safe)
  }

  return Array.from(unique)
}

/**
 * Strips HTML tags and normalizes whitespace for clean plain-text schema strings.
 */
export function stripHtml(input?: string | null): string {
  if (!input) return ""
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<\/?(?:p|div|br|li|ul|ol|h[1-6]|tr|td|th|blockquote|section|article|header|footer)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Converts a real Date or ISO date string into an ISO-8601 timestamp.
 * Never fabricates a date if input is missing or invalid.
 */
export function toIsoDateString(value?: Date | string | null): string | undefined {
  if (!value) return undefined
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  return date.toISOString()
}

/**
 * Strictly checks whether a post is published and eligible for public structured data.
 */
export function isPublishedPost(post?: { status?: string | null } | null): boolean {
  return Boolean(post && post.status === "PUBLISHED")
}

/**
 * Builds a clean, URL-safe slug from a name when an explicit slug is absent.
 */
export function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/**
 * Serializes JSON-LD safely for embedding inside a <script type="application/ld+json"> tag.
 * Prevents HTML/script injection and line-separator issues.
 */
export function safeSerializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029")
}

/**
 * Helper to check if a canonical base URL is valid HTTPS.
 */
export function getSafeCanonicalBase(siteUrl?: string): string {
  return getSiteUrl(siteUrl || DEFAULT_SITE_URL)
}
