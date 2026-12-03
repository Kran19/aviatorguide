import React from "react"
import { safeSerializeJsonLd } from "@/lib/seo/schema/utils"

interface JsonLdProps {
  data: Record<string, unknown> | null | undefined
  id?: string
}

/**
 * Server-safe JSON-LD script component.
 * Renders directly in SSR HTML with zero client hydration mismatch and safe XSS escaping.
 */
export function JsonLd({ data, id }: JsonLdProps) {
  if (!data || typeof data !== "object") {
    return null
  }

  if (Array.isArray(data["@graph"]) && data["@graph"].length === 0) {
    return null
  }

  return (
    <script
      id={id}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeSerializeJsonLd(data) }}
    />
  )
}
