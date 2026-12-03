import {
  DEFAULT_BANNER_PATH,
  DEFAULT_LANGUAGE,
  getArticleId,
  getBlogPostingId,
  getOrganizationId,
  getSiteUrl,
  getWebPageId,
} from "./constants"
import { resolvePostAuthor } from "./author"
import { PostSchemaInput, SchemaNode } from "./types"
import {
  isPublishedPost,
  stripHtml,
  toAbsoluteImageUrl,
  toCanonicalUrl,
  toIsoDateString,
} from "./utils"

export type PrimaryArticleType = "Article" | "BlogPosting"

/**
 * Determines the single most appropriate primary Schema.org type for a post so
 * Article and BlogPosting are never duplicated on the same URL.
 *
 * - Posts in guide/editorial categories -> "Article"
 * - General blog posts -> "BlogPosting"
 */
export function determinePrimaryArticleType(post: PostSchemaInput): PrimaryArticleType {
  const categories = post.categories || []
  const isGuideCategory = categories.some((cat) => {
    const slug = (cat.slug || "").trim().toLowerCase()
    const name = (cat.name || "").trim().toLowerCase()
    return (
      slug === "guides" ||
      slug === "guide" ||
      slug.endsWith("-guides") ||
      slug.endsWith("-guide") ||
      name === "guides" ||
      name === "guide" ||
      name.includes("guide")
    )
  })

  return isGuideCategory ? "Article" : "BlogPosting"
}

export function buildEditorialSchemaCore(
  type: PrimaryArticleType,
  post: PostSchemaInput,
  options: {
    siteUrl?: string
    inLanguage?: string
    authorRef?: SchemaNode
    canonicalPath?: string
  } = {}
): SchemaNode | null {
  // Never emit structured data for drafts, pending, rejected, or unpublished posts
  if (!isPublishedPost(post)) {
    return null
  }

  const headline = (post.title || "").trim()
  const slug = (post.slug || "").trim()
  if (!headline || !slug) {
    return null
  }

  const siteUrl = getSiteUrl(options.siteUrl)
  const canonicalUrl = toCanonicalUrl(options.canonicalPath || `/blog/${slug}`, siteUrl)
  const entityId =
    type === "Article" ? getArticleId(canonicalUrl) : getBlogPostingId(canonicalUrl)
  const webPageId = getWebPageId(canonicalUrl)

  const rawDescription =
    post.metaDescription?.trim() ||
    stripHtml(post.excerpt) ||
    stripHtml(post.content).slice(0, 160).trim()

  const imageUrl = toAbsoluteImageUrl(post.featuredImage, DEFAULT_BANNER_PATH, siteUrl)
  const datePublished = toIsoDateString(post.createdAt)
  const dateModified = toIsoDateString(post.updatedAt) || datePublished

  const authorRef = options.authorRef || resolvePostAuthor(post, siteUrl).authorRef

  const primaryCategory = post.categories?.[0]?.name?.trim()

  const keywordSet = new Set<string>()
  if (post.focusKeyword) {
    for (const kw of post.focusKeyword.split(",")) {
      const cleaned = kw.trim()
      if (cleaned) keywordSet.add(cleaned)
    }
  }
  for (const tag of post.tags || []) {
    const cleaned = tag.name?.trim()
    if (cleaned) keywordSet.add(cleaned)
  }
  for (const cat of post.categories || []) {
    const cleaned = cat.name?.trim()
    if (cleaned) keywordSet.add(cleaned)
  }
  const keywords = Array.from(keywordSet)

  const schema: SchemaNode = {
    "@context": "https://schema.org",
    "@type": type,
    "@id": entityId,
    headline,
    ...(rawDescription ? { description: rawDescription } : {}),
    ...(imageUrl ? { image: [imageUrl] } : {}),
    author: authorRef,
    publisher: {
      "@id": getOrganizationId(siteUrl),
    },
    ...(datePublished ? { datePublished } : {}),
    ...(dateModified ? { dateModified } : {}),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": webPageId,
    },
    isPartOf: {
      "@id": webPageId,
    },
    url: canonicalUrl,
    ...(primaryCategory ? { articleSection: primaryCategory } : {}),
    ...(keywords.length > 0 ? { keywords } : {}),
    inLanguage: options.inLanguage || DEFAULT_LANGUAGE,
  }

  return schema
}

/**
 * Builds a Schema.org Article entity for published guides and general informational articles.
 * Returns null for drafts or unpublished posts.
 */
export function buildArticleSchema(
  post: PostSchemaInput,
  options: {
    siteUrl?: string
    inLanguage?: string
    authorRef?: SchemaNode
    canonicalPath?: string
  } = {}
): SchemaNode | null {
  return buildEditorialSchemaCore("Article", post, options)
}
