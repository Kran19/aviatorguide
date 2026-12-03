import { SchemaNode } from "./types"

const PRIMARY_EDITORIAL_TYPES = new Set(["Article", "BlogPosting", "NewsArticle"])

/**
 * Composes multiple Schema.org entities into a single unified `@graph` document.
 *
 * Guarantees:
 * - Single root `@context: "https://schema.org"` (stripped from child nodes).
 * - Deduplicates nodes with identical `@id`.
 * - Prevents duplicate primary editorial entities (e.g., Article + BlogPosting) for the same URL.
 */
export function buildSchemaGraph(
  nodes: Array<SchemaNode | null | undefined>
): SchemaNode | null {
  const seenIds = new Set<string>()
  const seenEditorialUrls = new Set<string>()
  const graph: SchemaNode[] = []

  for (const node of nodes) {
    if (!node || typeof node !== "object") continue

    const { ["@context"]: _context, ...rest } = node
    const nodeId = typeof rest["@id"] === "string" ? rest["@id"] : null
    const nodeType = typeof rest["@type"] === "string" ? rest["@type"] : null
    const nodeUrl = typeof rest["url"] === "string" ? rest["url"] : null

    if (nodeId) {
      if (seenIds.has(nodeId)) continue
      seenIds.add(nodeId)
    }

    if (nodeType && PRIMARY_EDITORIAL_TYPES.has(nodeType) && nodeUrl) {
      if (seenEditorialUrls.has(nodeUrl)) continue
      seenEditorialUrls.add(nodeUrl)
    }

    graph.push(rest)
  }

  if (graph.length === 0) {
    return null
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  }
}
