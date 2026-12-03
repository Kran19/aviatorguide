import { buildEditorialSchemaCore } from "./article"
import { PostSchemaInput, SchemaNode } from "./types"

/**
 * Builds a Schema.org BlogPosting entity for published blog posts.
 * Returns null for drafts, pending, rejected, or unpublished posts.
 */
export function buildBlogPostingSchema(
  post: PostSchemaInput,
  options: {
    siteUrl?: string
    inLanguage?: string
    authorRef?: SchemaNode
    canonicalPath?: string
  } = {}
): SchemaNode | null {
  return buildEditorialSchemaCore("BlogPosting", post, options)
}
