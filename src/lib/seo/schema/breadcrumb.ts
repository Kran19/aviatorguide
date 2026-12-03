import { getBreadcrumbId, getSiteUrl } from "./constants"
import { BreadcrumbItemInput, SchemaNode } from "./types"
import { toCanonicalUrl } from "./utils"

/**
 * Builds a Schema.org BreadcrumbList entity with sequential 1-based positions,
 * canonical URLs, and automatic deduplication.
 */
export function buildBreadcrumbSchema(
  items: BreadcrumbItemInput[],
  options: { siteUrl?: string; pageUrl?: string } = {}
): SchemaNode | null {
  if (!Array.isArray(items) || items.length === 0) {
    return null
  }

  const siteUrl = getSiteUrl(options.siteUrl)
  const seenUrls = new Set<string>()
  const itemListElement: SchemaNode[] = []

  for (const entry of items) {
    const name = (entry.name || "").trim()
    if (!name || !entry.url) continue
    const canonicalItemUrl = toCanonicalUrl(entry.url, siteUrl)
    if (seenUrls.has(canonicalItemUrl)) continue
    seenUrls.add(canonicalItemUrl)

    itemListElement.push({
      "@type": "ListItem",
      position: itemListElement.length + 1,
      name,
      item: canonicalItemUrl,
    })
  }

  if (itemListElement.length === 0) {
    return null
  }

  const lastItemUrl = itemListElement[itemListElement.length - 1].item as string
  const breadcrumbUrl = options.pageUrl
    ? toCanonicalUrl(options.pageUrl, siteUrl)
    : lastItemUrl

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": getBreadcrumbId(breadcrumbUrl),
    itemListElement,
  }
}
