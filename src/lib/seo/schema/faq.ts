import { getFaqId, getSiteUrl } from "./constants"
import { FAQInput, SchemaNode } from "./types"
import { stripHtml, toCanonicalUrl } from "./utils"

/**
 * Builds a Schema.org FAQPage entity strictly from visible, non-empty Q&A pairs.
 * Returns null if there are no valid visible FAQs.
 */
export function buildFAQSchema(
  faqs?: FAQInput[] | null,
  options: { siteUrl?: string; pageUrl?: string } = {}
): SchemaNode | null {
  if (!Array.isArray(faqs) || faqs.length === 0) {
    return null
  }

  const seenQuestions = new Set<string>()
  const mainEntity: SchemaNode[] = []

  for (const faq of faqs) {
    const question = stripHtml(faq?.question)
    const answer = stripHtml(faq?.answer)
    if (!question || !answer) continue

    const normalizedKey = question.toLowerCase()
    if (seenQuestions.has(normalizedKey)) continue
    seenQuestions.add(normalizedKey)

    mainEntity.push({
      "@type": "Question",
      name: question,
      acceptedAnswer: {
        "@type": "Answer",
        text: answer,
      },
    })
  }

  if (mainEntity.length === 0) {
    return null
  }

  const siteUrl = getSiteUrl(options.siteUrl)
  const faqId = options.pageUrl
    ? getFaqId(toCanonicalUrl(options.pageUrl, siteUrl))
    : undefined

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    ...(faqId ? { "@id": faqId } : {}),
    mainEntity,
  }
}
