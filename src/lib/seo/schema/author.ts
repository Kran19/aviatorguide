import { getAuthorId, getOrganizationId, getSiteUrl } from "./constants"
import { AuthorInput, SchemaNode } from "./types"
import { extractSameAsUrls, stripHtml, toAbsoluteImageUrl, toCanonicalUrl, toSlug } from "./utils"

const GENERIC_ORG_AUTHOR_NAMES = new Set([
  "editorial",
  "editorial team",
  "admin",
  "administrator",
  "staff",
  "i sports game guide",
  "aviator game guide",
])

/**
 * Resolves whether an author input represents a genuine individual Person
 * rather than a generic organizational/editorial placeholder.
 */
export function isIndividualAuthor(author?: AuthorInput | null): author is AuthorInput & { name: string } {
  if (!author || typeof author.name !== "string") return false
  const cleaned = author.name.trim()
  if (!cleaned) return false
  return !GENERIC_ORG_AUTHOR_NAMES.has(cleaned.toLowerCase())
}

/**
 * Builds a Schema.org Person entity strictly from public, non-sensitive author fields.
 * Never reads or exposes passwords, emails, roles, permissions, or internal database IDs.
 * Returns null if the author is missing or represents the editorial organization instead of a Person.
 */
export function buildAuthorSchema(
  author?: AuthorInput | null,
  options: { siteUrl?: string; includeWorksFor?: boolean } = {}
): SchemaNode | null {
  if (!isIndividualAuthor(author)) {
    return null
  }

  const siteUrl = getSiteUrl(options.siteUrl)
  const name = author.name.trim()
  const resolvedSlug = author.slug?.trim() || toSlug(name)
  const profileUrl = resolvedSlug
    ? toCanonicalUrl(`/author/${encodeURIComponent(resolvedSlug)}`, siteUrl)
    : undefined
  const personId = resolvedSlug
    ? getAuthorId(resolvedSlug, siteUrl)
    : `${siteUrl}/#author-${toSlug(name)}`

  const imageUrl = toAbsoluteImageUrl(author.image, null, siteUrl)
  const description = stripHtml(author.bio)
  const jobTitle = author.designation?.trim()
  const sameAs = extractSameAsUrls(author.socialLinks)
  const knowsAbout = Array.isArray(author.expertise)
    ? author.expertise
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
    : []

  const schema: SchemaNode = {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": personId,
    name,
  }

  if (profileUrl) {
    schema.url = profileUrl
  }
  if (imageUrl) {
    schema.image = imageUrl
  }
  if (description) {
    schema.description = description
  }
  if (jobTitle) {
    schema.jobTitle = jobTitle
  }
  if (knowsAbout.length > 0) {
    schema.knowsAbout = Array.from(new Set(knowsAbout))
  }
  if (sameAs.length > 0) {
    schema.sameAs = sameAs
  }
  if (options.includeWorksFor !== false) {
    schema.worksFor = {
      "@id": getOrganizationId(siteUrl),
    }
  }

  return schema
}

/**
 * Resolves the author reference for an Article or BlogPosting:
 * links to the Person `@id` if a real individual author exists, or falls back to Organization `@id`.
 */
export function resolvePostAuthor(
  post: { authorProfile?: AuthorInput | null; author?: AuthorInput | null },
  siteUrl = getSiteUrl()
): { authorRef: SchemaNode; authorNode: SchemaNode | null } {
  const candidate = post.authorProfile || post.author || null
  const authorNode = buildAuthorSchema(candidate, { siteUrl })

  if (authorNode && typeof authorNode["@id"] === "string") {
    return {
      authorRef: { "@id": authorNode["@id"] },
      authorNode,
    }
  }

  return {
    authorRef: { "@id": getOrganizationId(siteUrl) },
    authorNode: null,
  }
}
