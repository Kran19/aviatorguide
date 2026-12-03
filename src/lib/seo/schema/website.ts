import {
  DEFAULT_LANGUAGE,
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_NAME,
  getOrganizationId,
  getSiteUrl,
  getWebsiteId,
} from "./constants"
import { SchemaNode, WebsiteSchemaOptions } from "./types"

/**
 * Builds a Schema.org WebSite entity linked to the Organization `@id`.
 * Intentionally omits SearchAction because no public internal search route exists.
 */
export function buildWebsiteSchema(options: WebsiteSchemaOptions = {}): SchemaNode {
  const siteUrl = getSiteUrl(options.siteUrl)
  const name = (options.name || options.settings?.siteName || DEFAULT_SITE_NAME).trim()
  const description = (
    options.description ||
    options.settings?.seoDescription ||
    DEFAULT_SITE_DESCRIPTION
  ).trim()

  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": getWebsiteId(siteUrl),
    url: siteUrl,
    name,
    description,
    publisher: {
      "@id": getOrganizationId(siteUrl),
    },
    inLanguage: options.inLanguage || DEFAULT_LANGUAGE,
  }
}
