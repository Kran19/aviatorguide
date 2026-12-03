import {
  DEFAULT_LANGUAGE,
  getBlogId,
  getOrganizationId,
  getSiteUrl,
  getWebPageId,
  getWebsiteId,
} from "./constants"
import { SchemaNode, WebPageSchemaInput } from "./types"
import { toAbsoluteImageUrl, toCanonicalUrl, toIsoDateString } from "./utils"

/**
 * Builds a Schema.org WebPage (or subtype: AboutPage, ContactPage, CollectionPage, ProfilePage).
 */
export function buildWebPageSchema(input: WebPageSchemaInput): SchemaNode {
  const siteUrl = getSiteUrl(input.siteUrl)
  const canonicalUrl = toCanonicalUrl(input.url, siteUrl)
  const type = input.type || "WebPage"

  const datePublished = toIsoDateString(input.datePublished)
  const dateModified = toIsoDateString(input.dateModified)
  const primaryImage = toAbsoluteImageUrl(input.primaryImageUrl, null, siteUrl)

  const schema: SchemaNode = {
    "@context": "https://schema.org",
    "@type": type,
    "@id": getWebPageId(canonicalUrl),
    url: canonicalUrl,
    name: input.name.trim(),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    isPartOf: {
      "@id": getWebsiteId(siteUrl),
    },
    inLanguage: input.inLanguage || DEFAULT_LANGUAGE,
  }

  if (input.breadcrumbId) {
    schema.breadcrumb = { "@id": input.breadcrumbId }
  }
  if (input.aboutId) {
    schema.about = { "@id": input.aboutId }
  }
  if (input.mainEntityId) {
    schema.mainEntity = { "@id": input.mainEntityId }
  }
  if (primaryImage) {
    schema.primaryImageOfPage = {
      "@type": "ImageObject",
      url: primaryImage,
    }
  }
  if (datePublished) {
    schema.datePublished = datePublished
  }
  if (dateModified) {
    schema.dateModified = dateModified
  }
  if (input.hasPart && input.hasPart.length > 0) {
    schema.hasPart = input.hasPart
  }

  return schema
}

/**
 * Builds a Schema.org Blog entity for the Blog listing page (`/blog`).
 */
export function buildBlogCollectionSchema(options: {
  siteUrl?: string
  name: string
  description?: string | null
  inLanguage?: string
  posts?: Array<{ title: string; slug: string; status?: string | null; createdAt?: Date | string | null }>
}): SchemaNode {
  const siteUrl = getSiteUrl(options.siteUrl)
  const blogUrl = toCanonicalUrl("/blog", siteUrl)

  const publishedPostRefs = (options.posts || [])
    .filter((p) => p.status === "PUBLISHED" || p.status === undefined)
    .filter((p) => p.title && p.slug)
    .map((p) => {
      const postUrl = toCanonicalUrl(`/blog/${p.slug}`, siteUrl)
      const datePublished = toIsoDateString(p.createdAt)
      return {
        "@type": "BlogPosting",
        headline: p.title.trim(),
        url: postUrl,
        ...(datePublished ? { datePublished } : {}),
      }
    })

  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": getBlogId(siteUrl),
    url: blogUrl,
    name: options.name.trim(),
    ...(options.description?.trim() ? { description: options.description.trim() } : {}),
    publisher: {
      "@id": getOrganizationId(siteUrl),
    },
    inLanguage: options.inLanguage || DEFAULT_LANGUAGE,
    ...(publishedPostRefs.length > 0 ? { blogPost: publishedPostRefs } : {}),
  }
}
