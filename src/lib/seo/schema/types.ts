export type SchemaNode = Record<string, unknown>

export interface SiteSettingsInput {
  siteName?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
  seoKeywords?: string | null
}

export interface OrganizationSchemaOptions {
  siteUrl?: string
  settings?: SiteSettingsInput | null
  name?: string
  description?: string
  logoPath?: string
  logoWidth?: number
  logoHeight?: number
  sameAs?: string[]
  contactEmail?: string | null
  contactUrl?: string
}

export interface WebsiteSchemaOptions {
  siteUrl?: string
  settings?: SiteSettingsInput | null
  name?: string
  description?: string
  inLanguage?: string
}

export interface AuthorInput {
  name?: string | null
  slug?: string | null
  designation?: string | null
  bio?: string | null
  image?: string | null
  socialLinks?: unknown
  expertise?: string[] | null
}

export interface CategoryInput {
  name: string
  slug: string
  description?: string | null
}

export interface TagInput {
  name: string
  slug?: string | null
}

export interface PostSchemaInput {
  id?: string
  title: string
  slug: string
  status?: string | null
  content?: string | null
  excerpt?: string | null
  metaTitle?: string | null
  metaDescription?: string | null
  focusKeyword?: string | null
  featuredImage?: string | null
  featuredImageAlt?: string | null
  createdAt?: Date | string | null
  updatedAt?: Date | string | null
  authorProfile?: AuthorInput | null
  author?: AuthorInput | null
  categories?: CategoryInput[] | null
  tags?: TagInput[] | null
}

export interface BreadcrumbItemInput {
  name: string
  url: string
}

export type WebPageSchemaType =
  | "WebPage"
  | "AboutPage"
  | "ContactPage"
  | "CollectionPage"
  | "ProfilePage"

export interface WebPageSchemaInput {
  type?: WebPageSchemaType
  url: string
  name: string
  description?: string | null
  siteUrl?: string
  inLanguage?: string
  datePublished?: Date | string | null
  dateModified?: Date | string | null
  breadcrumbId?: string
  aboutId?: string
  mainEntityId?: string
  primaryImageUrl?: string | null
  hasPart?: SchemaNode[]
}

export interface FAQInput {
  question: string
  answer: string
}
