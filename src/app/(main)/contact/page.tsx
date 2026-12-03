import type { Metadata } from "next"
import { ContactForm } from "./ContactForm"
import { JsonLd } from "@/components/seo/JsonLd"
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildSchemaGraph,
  buildWebPageSchema,
  buildWebsiteSchema,
  getBreadcrumbId,
  getOrganizationId,
  getSiteUrl,
  toCanonicalUrl,
} from "@/lib/seo/schema"

export const metadata: Metadata = {
  title: "Contact Us - I Sports Game Guide",
  description: "Have a question, partnership inquiry, or feedback for I Sports Game Guide? Reach out to our team directly.",
  alternates: {
    canonical: "/contact",
  },
}

export default function ContactPage() {
  const siteUrl = getSiteUrl()
  const contactUrl = toCanonicalUrl("/contact", siteUrl)
  const breadcrumb = buildBreadcrumbSchema(
    [
      { name: "Home", url: "/" },
      { name: "Contact Us", url: "/contact" },
    ],
    { siteUrl, pageUrl: contactUrl }
  )

  const contactSchemaGraph = buildSchemaGraph([
    buildOrganizationSchema({ siteUrl }),
    buildWebsiteSchema({ siteUrl }),
    buildWebPageSchema({
      type: "ContactPage",
      url: "/contact",
      name: "Contact Us - I Sports Game Guide",
      description: "Have a question, partnership inquiry, or feedback for I Sports Game Guide? Reach out to our team directly.",
      siteUrl,
      aboutId: getOrganizationId(siteUrl),
      breadcrumbId: getBreadcrumbId(contactUrl),
    }),
    breadcrumb,
  ])

  return (
    <div className="min-h-screen bg-background relative overflow-hidden flex items-center justify-center">
      <JsonLd id="schema-contact" data={contactSchemaGraph} />
      {/* 3D ambient backgrounds */}
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/20 blur-[150px] rounded-full -z-10" />
      <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-purple-500/20 blur-[150px] rounded-full -z-10" />

      <div className="container mx-auto max-w-4xl px-4 py-10 sm:py-16 md:py-24 relative z-10">
        <div className="text-center mb-8 sm:mb-12">
          <h1 className="text-3xl sm:text-5xl md:text-7xl font-extrabold tracking-tight mb-3 sm:mb-4 bg-gradient-to-br from-foreground to-foreground/50 bg-clip-text text-transparent break-words">
            Get in Touch
          </h1>
          <p className="text-base sm:text-xl text-muted-foreground max-w-2xl mx-auto px-2">
            Have a question, partnership inquiry, or just want to say hi? Drop us a line below.
          </p>
        </div>

        <ContactForm />
      </div>
    </div>
  )
}
