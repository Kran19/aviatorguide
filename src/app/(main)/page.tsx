import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Hero } from "@/components/home/hero/Hero"
import { prisma } from "@/lib/prisma"
import { Gamepad2 } from 'lucide-react'
import { PostCardItem } from "@/components/blog/PostCardItem"
import { PlayNowBanner } from "@/components/blog/PlayNowBanner"
import { ServiceProviderSection } from "@/components/home/ServiceProviderSection"
import { JsonLd } from "@/components/seo/JsonLd"
import {
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_NAME,
  buildOrganizationSchema,
  buildSchemaGraph,
  buildWebPageSchema,
  buildWebsiteSchema,
  getOrganizationId,
  getSiteUrl,
} from "@/lib/seo/schema"

export const dynamic = "force-dynamic";
export const revalidate = 60; // Revalidate page every 60 seconds (ISR)

export default async function Home() {
  let settings = null;
  let latestPosts: any[] = [];

  try {
    settings = await prisma.globalSettings.findUnique({
      where: { id: "global" }
    })
    
    latestPosts = await prisma.post.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        categories: true,
        author: true
      }
    })
  } catch (error) {
    console.warn("Database unreachable during build time. Falling back to empty state for prerendering.", error);
  }

  const siteUrl = getSiteUrl();
  const siteName = settings?.siteName || DEFAULT_SITE_NAME;
  const siteDescription = settings?.seoDescription || DEFAULT_SITE_DESCRIPTION;

  const homeSchemaGraph = buildSchemaGraph([
    buildOrganizationSchema({ siteUrl, settings }),
    buildWebsiteSchema({ siteUrl, settings }),
    buildWebPageSchema({
      type: "WebPage",
      url: "/",
      name: settings?.seoTitle || `${siteName} - Premier Esports & Crash Game Guides`,
      description: siteDescription,
      siteUrl,
      aboutId: getOrganizationId(siteUrl),
    }),
  ]);

  return (
    <div className="flex flex-col w-full min-h-screen">
      <JsonLd id="schema-home" data={homeSchemaGraph} />
      {/* Hero Section with 3D Cinematic Vibe */}
      <Hero />

      {/* Service Provider Section */}
      <ServiceProviderSection />

      {/* Dynamic Featured Gaming Portal CTA Banner (Home) */}
      {settings?.featuredPortalEnabled !== false && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full -mt-6 sm:-mt-10 mb-8 relative z-20">
          <PlayNowBanner
            postId="homepage"
            slug="homepage"
            title={settings?.featuredPortalTitle || "Featured Gaming Portal"}
            settings={settings}
          />
        </div>
      )}

      {/* Latest Posts Section */}
      <section className="py-12 sm:py-16 md:py-20 bg-muted/30 border-t border-border/50 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4 mb-8 sm:mb-12">
            <div>
              <h2 className="text-2xl sm:text-3xl md:text-5xl font-bold tracking-tight mb-2 sm:mb-4">Latest Drops</h2>
              <p className="text-muted-foreground text-sm sm:text-base md:text-lg">Fresh content straight from the servers.</p>
            </div>
            <Button variant="ghost" className="hidden sm:flex" asChild>
              <Link href="/blog">View All Posts →</Link>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {latestPosts.map((post: any) => (
              <PostCardItem key={post.id} post={post} />
            ))}
          </div>
          
          <div className="mt-8 sm:mt-10 flex justify-center sm:hidden">
            <Button variant="outline" size="lg" className="w-full rounded-full h-12 font-bold text-sm" asChild>
              <Link href="/blog">View All Posts</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Floating Action Button */}
      <a 
        href={settings?.featuredPortalCtaUrl || "https://rocky11.club/?refercode=SEO"} 
        target="_blank" 
        rel={settings?.featuredPortalRelFollow ? "noopener noreferrer" : "nofollow noopener noreferrer"}
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 group flex items-center gap-2 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 text-slate-950 p-2 sm:p-2.5 sm:pr-4 rounded-full shadow-[0_0_20px_rgba(0,208,156,0.5)] hover:shadow-[0_0_30px_rgba(0,208,156,0.8)] transition-all duration-300 hover:scale-105 active:scale-95"
        aria-label="Join our games"
      >
        <div className="flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-slate-950/10 text-slate-950 shrink-0">
          <Gamepad2 className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
        <span className="hidden sm:inline font-extrabold text-xs sm:text-sm tracking-wide whitespace-nowrap">
          Join our games
        </span>
      </a>
    </div>
  )
}
