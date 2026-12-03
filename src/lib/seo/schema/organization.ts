import {
  DEFAULT_LOGO_HEIGHT,
  DEFAULT_LOGO_PATH,
  DEFAULT_LOGO_WIDTH,
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_NAME,
  VERIFIED_CONTACT_EMAIL,
  getLogoId,
  getOrganizationId,
  getSiteUrl,
} from "./constants"
import { OrganizationSchemaOptions, SchemaNode } from "./types"
import { sanitizeExternalUrl, toAbsoluteImageUrl, toCanonicalUrl } from "./utils"

/**
 * Builds a Schema.org Organization entity using verified site details.
 * Reuses a stable `@id` (`{siteUrl}/#organization`) across the entire website.
 */
export function buildOrganizationSchema(
  options: OrganizationSchemaOptions = {}
): SchemaNode {
  const siteUrl = getSiteUrl(options.siteUrl)
  const name = (options.name || options.settings?.siteName || DEFAULT_SITE_NAME).trim()
  const description = (
    options.description ||
    options.settings?.seoDescription ||
    DEFAULT_SITE_DESCRIPTION
  ).trim()

  const logoUrl = toAbsoluteImageUrl(
    options.logoPath || DEFAULT_LOGO_PATH,
    DEFAULT_LOGO_PATH,
    siteUrl
  )
  const logoId = getLogoId(siteUrl)

  const verifiedSameAs = (options.sameAs || [])
    .map((url) => sanitizeExternalUrl(url))
    .filter((url): url is string => Boolean(url))

  const contactEmail =
    options.contactEmail === null
      ? undefined
      : (options.contactEmail || VERIFIED_CONTACT_EMAIL).trim()
  const contactUrl = toCanonicalUrl(options.contactUrl || "/contact", siteUrl)

  const schema: SchemaNode = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": getOrganizationId(siteUrl),
    name,
    url: siteUrl,
    description,
  }

  if (logoUrl) {
    schema.logo = {
      "@type": "ImageObject",
      "@id": logoId,
      url: logoUrl,
      contentUrl: logoUrl,
      width: options.logoWidth ?? DEFAULT_LOGO_WIDTH,
      height: options.logoHeight ?? DEFAULT_LOGO_HEIGHT,
      caption: name,
    }
    schema.image = { "@id": logoId }
  }

  if (verifiedSameAs.length > 0) {
    schema.sameAs = Array.from(new Set(verifiedSameAs))
  }

  if (contactEmail || contactUrl) {
    schema.contactPoint = [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        ...(contactEmail ? { email: contactEmail } : {}),
        ...(contactUrl ? { url: contactUrl } : {}),
        availableLanguage: ["English"],
      },
    ]
  }

  return schema
}
