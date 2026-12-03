export const DEFAULT_SITE_URL = "https://aviatorgameguide.com"
export const DEFAULT_SITE_NAME = "I Sports Game Guide"
export const DEFAULT_SITE_DESCRIPTION =
  "Your premier destination for i-sports guides, crash game mechanics, sports analytics, and competitive gameplay intelligence."
export const DEFAULT_LANGUAGE = "en-US"
export const VERIFIED_CONTACT_EMAIL = "support@aviatorgameguide.com"
export const DEFAULT_LOGO_PATH = "/icon.png"
export const DEFAULT_LOGO_WIDTH = 512
export const DEFAULT_LOGO_HEIGHT = 512
export const DEFAULT_BANNER_PATH = "/images/default-blog-banner.svg"

export function getSiteUrl(overrideUrl?: string): string {
  const raw =
    overrideUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    DEFAULT_SITE_URL
  return raw.trim().replace(/\/+$/, "") || DEFAULT_SITE_URL
}

export function getOrganizationId(siteUrl = getSiteUrl()): string {
  return `${getSiteUrl(siteUrl)}/#organization`
}

export function getLogoId(siteUrl = getSiteUrl()): string {
  return `${getSiteUrl(siteUrl)}/#logo`
}

export function getWebsiteId(siteUrl = getSiteUrl()): string {
  return `${getSiteUrl(siteUrl)}/#website`
}

export function getAuthorId(slug: string, siteUrl = getSiteUrl()): string {
  const cleanSlug = encodeURIComponent(slug.trim())
  return `${getSiteUrl(siteUrl)}/author/${cleanSlug}#person`
}

function normalizeFragmentBase(canonicalUrl: string): string {
  const trimmed = canonicalUrl.trim().replace(/\/+$/, "")
  try {
    const parsed = new URL(trimmed)
    if (parsed.pathname === "/" || parsed.pathname === "") {
      return `${parsed.origin}/`
    }
  } catch {
    // Fallback to trimmed string
  }
  return trimmed || canonicalUrl
}

export function getWebPageId(canonicalUrl: string): string {
  return `${normalizeFragmentBase(canonicalUrl)}#webpage`
}

export function getBreadcrumbId(canonicalUrl: string): string {
  return `${normalizeFragmentBase(canonicalUrl)}#breadcrumb`
}

export function getArticleId(canonicalUrl: string): string {
  return `${normalizeFragmentBase(canonicalUrl)}#article`
}

export function getBlogPostingId(canonicalUrl: string): string {
  return `${normalizeFragmentBase(canonicalUrl)}#blogposting`
}

export function getBlogId(siteUrl = getSiteUrl()): string {
  return `${getSiteUrl(siteUrl)}/blog#blog`
}

export function getFaqId(canonicalUrl: string): string {
  return `${normalizeFragmentBase(canonicalUrl)}#faq`
}
