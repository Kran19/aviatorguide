import { cache } from "react"
import { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { ClothingBrandsContent } from "@/components/blog/ClothingBrandsContent"
import { TimedRedirectBanner } from "@/components/blog/TimedRedirectBanner"
import { PlayNowBanner } from "@/components/blog/PlayNowBanner"
import { AuthorCard } from "@/components/blog/AuthorCard"
import { FaqAccordion } from "@/components/blog/FaqAccordion"
import { SafeImage } from "@/components/ui/SafeImage"
import { MetaPixel } from "@/components/analytics/MetaPixel"
import { JsonLd } from "@/components/seo/JsonLd"
import {
  DEFAULT_BANNER_PATH,
  buildArticleSchema,
  buildBlogPostingSchema,
  buildBreadcrumbSchema,
  buildFAQSchema,
  buildOrganizationSchema,
  buildSchemaGraph,
  buildWebPageSchema,
  buildWebsiteSchema,
  determinePrimaryArticleType,
  getArticleId,
  getBlogPostingId,
  getBreadcrumbId,
  getSiteUrl,
  resolvePostAuthor,
  toAbsoluteImageUrl,
  toCanonicalUrl,
} from "@/lib/seo/schema"
import Link from "next/link"
import { Calendar, Clock } from "lucide-react"
import { stripDarkColorsFromHtmlString } from "@/lib/editor-color"

export const dynamic = "force-dynamic"

interface BlogPageProps {
  params: Promise<{ slug: string }>
}

const getPublishedPostBySlug = cache(async (slug: string) => {
  try {
    return await prisma.post.findFirst({
      where: {
        slug,
        status: "PUBLISHED",
      },
      include: {
        categories: true,
        tags: true,
        author: true,
        authorProfile: true,
        faqs: {
          orderBy: { sortOrder: "asc" },
        },
      },
    })
  } catch (err) {
    console.warn("Database unreachable during blog lookup.", err)
    return null
  }
})

export async function generateMetadata({ params }: BlogPageProps): Promise<Metadata> {
  const { slug } = await params
  const post: any = await getPublishedPostBySlug(slug)

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://aviatorgameguide.com"

  if (!post) {
    return { title: "Blog Post | I Sports Game Guide" }
  }

  const title = post.metaTitle || post.title
  const description = post.metaDescription || post.excerpt || "Read our latest guide on I Sports Game Guide."
  const canonicalUrl = `${siteUrl}/blog/${post.slug}`
  const bannerImage = post.featuredImage || `${siteUrl}/images/default-blog-banner.svg`

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "article",
      images: [{ url: bannerImage }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [bannerImage],
    },
    robots: {
      index: true,
      follow: true,
    },
  }
}

export default async function DynamicBlogPage({ params }: BlogPageProps) {
  const { slug } = await params
  let post: any = null
  let settings: any = null

  try {
    const [fetchedPost, fetchedSettings] = await Promise.all([
      getPublishedPostBySlug(slug),
      prisma.globalSettings.findUnique({
        where: { id: "global" },
      }),
    ])

    post = fetchedPost
    settings = fetchedSettings
  } catch (err) {
    console.warn("Database unreachable during build time for blog page.", err)
  }

  if (!post) {
    notFound()
  }

  const effectiveAuthor = post.authorProfile || post.author || null
  const authorName = effectiveAuthor?.name || "Editorial Team"
  const authorSlug = effectiveAuthor?.slug || (effectiveAuthor?.name ? effectiveAuthor.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : "editorial")
  const authorImage = effectiveAuthor?.image || null
  const authorDesignation = effectiveAuthor?.designation || "Content Creator & Gaming Analyst"
  const authorBio = effectiveAuthor?.bio || null
  const authorSocialLinks = (effectiveAuthor as any)?.socialLinks || null

  const siteUrl = getSiteUrl()

  // Canonical post URL
  const postPath = `/blog/${post.slug}`
  const canonicalUrl = toCanonicalUrl(postPath, siteUrl)
  const bannerImage = toAbsoluteImageUrl(post.featuredImage, DEFAULT_BANNER_PATH, siteUrl)

  // Resolve primary editorial type (Article for Guides, BlogPosting for blog posts — NEVER both!)
  const primaryType = determinePrimaryArticleType(post)
  const { authorRef, authorNode } = resolvePostAuthor(post, siteUrl)
  const primaryPostSchema =
    primaryType === "Article"
      ? buildArticleSchema(post, { siteUrl, authorRef })
      : buildBlogPostingSchema(post, { siteUrl, authorRef })

  // Dynamic BreadcrumbList Schema (Reflecting visible page hierarchy)
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Blog", url: "/blog" },
    ...(post.categories?.[0]
      ? [{ name: post.categories[0].name, url: `/categories/${post.categories[0].slug}` }]
      : []),
    { name: post.title, url: postPath },
  ]
  const breadcrumbSchema = buildBreadcrumbSchema(breadcrumbItems, {
    siteUrl,
    pageUrl: canonicalUrl,
  })

  // Dynamic FAQPage Schema (ONLY generated if visible structured FAQs exist)
  const hasFaqs = Array.isArray(post.faqs) && post.faqs.length > 0
  const faqSchema = hasFaqs
    ? buildFAQSchema(post.faqs, { siteUrl, pageUrl: canonicalUrl })
    : null

  const primaryEntityId =
    primaryType === "Article"
      ? getArticleId(canonicalUrl)
      : getBlogPostingId(canonicalUrl)

  const postSchemaGraph = buildSchemaGraph([
    buildOrganizationSchema({ siteUrl, settings }),
    buildWebsiteSchema({ siteUrl, settings }),
    buildWebPageSchema({
      type: "WebPage",
      url: postPath,
      name: post.metaTitle || post.title,
      description: post.metaDescription || post.excerpt || undefined,
      siteUrl,
      breadcrumbId: getBreadcrumbId(canonicalUrl),
      mainEntityId: primaryEntityId,
      primaryImageUrl: bannerImage,
      datePublished: post.createdAt,
      dateModified: post.updatedAt || post.createdAt,
    }),
    primaryPostSchema,
    authorNode,
    breadcrumbSchema,
    // Only include FAQPage on the standard template where <FaqAccordion /> renders them visibly
    post.slug === "clothing-brands" ? null : faqSchema,
  ])

  // Special clothing-brands SEO template fallback
  if (post.slug === "clothing-brands") {
    return (
      <>
        <MetaPixel pixelId={(post as any).metaPixelId} />
        <JsonLd id="schema-blog-post" data={postSchemaGraph} />
        <ClothingBrandsContent
          post={{
            id: post.id,
            title: post.title,
            slug: post.slug,
            excerpt: post.excerpt,
            featuredImage: post.featuredImage,
            playImage: post.playImage,
            redirectUrl: post.redirectUrl,
            createdAt: post.createdAt,
            author: { name: authorName, image: authorImage, designation: authorDesignation, bio: authorBio },
          }}
        />
        <TimedRedirectBanner
          redirectEnabled={post.redirectEnabled}
          redirectUrl={post.redirectUrl}
          redirectDelay={(post as any).redirectDelay}
          postId={post.id}
          slug={post.slug}
        />
      </>
    )
  }

  return (
    <article className="min-h-screen bg-background text-foreground py-8 sm:py-12 px-4 sm:px-6 lg:px-8 relative overflow-x-hidden">
      <MetaPixel pixelId={(post as any).metaPixelId} />

      {/* Unified Dynamic Structured Data (JSON-LD @graph) */}
      <JsonLd id="schema-blog-post" data={postSchemaGraph} />

      {/* Semantic Breadcrumbs Navigation */}
      <nav aria-label="Breadcrumb" className="max-w-4xl mx-auto mb-6 sm:mb-8 flex flex-wrap items-center text-xs font-medium text-muted-foreground gap-1.5 min-w-0">
        <Link href="/" className="hover:text-primary transition-colors shrink-0">
          Home
        </Link>
        <span>/</span>
        <Link href="/blog" className="hover:text-primary transition-colors shrink-0">
          Blog
        </Link>
        {post.categories?.[0] && (
          <>
            <span>/</span>
            <Link href={`/categories/${post.categories[0].slug}`} className="hover:text-primary transition-colors shrink-0">
              {post.categories[0].name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-foreground truncate max-w-[180px] sm:max-w-xs md:max-w-none">{post.title}</span>
      </nav>

      {/* Article Header */}
      <header className="max-w-4xl mx-auto mb-8 sm:mb-10">
        {post.categories?.[0] && (
          <span className="inline-block px-3 py-1 bg-primary/10 border border-primary/20 text-primary text-xs font-bold uppercase rounded-full mb-3 sm:mb-4">
            {post.categories[0].name}
          </span>
        )}

        <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-4 sm:mb-6 leading-tight break-words">
          {post.title}
        </h1>

        <div className="flex flex-wrap items-center gap-y-2.5 gap-x-4 sm:gap-x-6 text-xs text-muted-foreground border-y border-border/50 py-3">
          <Link
            href={`/author/${authorSlug}`}
            className="flex items-center space-x-2 text-foreground font-semibold hover:text-primary transition-colors group shrink-0"
          >
            <div className="w-6 h-6 rounded-full overflow-hidden relative bg-muted border border-border shrink-0">
              {authorImage ? (
                <SafeImage
                  src={authorImage}
                  alt={authorName}
                  fill
                  className="object-cover"
                />
              ) : (
                <div className="w-full h-full bg-primary/20 flex items-center justify-center text-[10px] text-primary font-bold">
                  {authorName.substring(0, 2).toUpperCase()}
                </div>
              )}
            </div>
            <span className="group-hover:underline">By {authorName}</span>
          </Link>
          <span className="flex items-center space-x-1.5 shrink-0">
            <Calendar className="w-4 h-4 text-primary" />
            <span>{new Date(post.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
          </span>
          <span className="flex items-center space-x-1.5 shrink-0">
            <Clock className="w-4 h-4 text-primary" />
            <span>5 Min Read</span>
          </span>
        </div>
      </header>

      {/* Featured Banner */}
      <div className="max-w-4xl mx-auto mb-6 sm:mb-8 relative w-full rounded-xl sm:rounded-2xl overflow-hidden border border-border/50 shadow-xl bg-slate-950">
        <SafeImage
          src={post.featuredImage}
          fallbackSrc="/images/default-blog-banner.svg"
          alt={post.featuredImageAlt || post.title}
          width={1200}
          height={675}
          priority
          sizes="(max-width: 768px) 100vw, 1000px"
          className="w-full h-auto block"
        />
      </div>

      {/* Play Now CTA Callout Banner */}
      <div className="max-w-4xl mx-auto mb-6 sm:mb-8">
        <PlayNowBanner
          postId={post.id}
          slug={post.slug}
          title={post.title}
          image={post.playImage || post.featuredImage}
          redirectUrl={post.redirectUrl}
          settings={settings}
        />
      </div>

      {/* Article Content Body (Unmangled HTML, unreadable dark inline colors stripped safely) */}
      <main className="max-w-4xl mx-auto prose prose-invert prose-emerald lg:prose-lg leading-relaxed text-white [--tw-prose-body:#ffffff] [--tw-prose-invert-body:#ffffff] [--tw-prose-headings:#ffffff] [--tw-prose-invert-headings:#ffffff] [--tw-prose-bold:#ffffff] [--tw-prose-invert-bold:#ffffff] [--tw-prose-quotes:#ffffff] [--tw-prose-invert-quotes:#ffffff] [--tw-prose-counters:#ffffff] [--tw-prose-invert-counters:#ffffff] [--tw-prose-bullets:#ffffff] [--tw-prose-invert-bullets:#ffffff] w-full overflow-hidden">
        <div dangerouslySetInnerHTML={{ __html: stripDarkColorsFromHtmlString(post.content || "") }} />
      </main>

      {/* Author Profile Bio Card */}
      <div className="max-w-4xl mx-auto my-12">
        <AuthorCard
          name={authorName}
          slug={authorSlug}
          image={authorImage}
          designation={authorDesignation}
          bio={authorBio}
          socialLinks={authorSocialLinks}
        />
      </div>

      {/* CMS-Driven Accessible FAQ Accordion */}
      {hasFaqs && <FaqAccordion faqs={post.faqs} />}

      {/* Timed Client Redirect Toast */}
      <TimedRedirectBanner
        redirectEnabled={post.redirectEnabled}
        redirectUrl={post.redirectUrl}
        redirectDelay={(post as any).redirectDelay}
        postId={post.id}
        slug={post.slug}
      />
    </article>
  )
}
