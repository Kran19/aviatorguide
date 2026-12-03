import React from 'react';
import { prisma } from '@/lib/prisma';
import { PostCardItem } from '@/components/blog/PostCardItem';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBlogCollectionSchema,
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildSchemaGraph,
  buildWebPageSchema,
  buildWebsiteSchema,
  getBlogId,
  getBreadcrumbId,
  getSiteUrl,
  toCanonicalUrl,
} from '@/lib/seo/schema';

export const dynamic = "force-dynamic";
export const revalidate = 60; // ISR
export const metadata = {
  title: 'Blog - I Sports Game Guide',
  description: 'Read our latest i-sports and gaming guides, crash game mechanics, and esports strategies.',
  alternates: {
    canonical: '/blog',
  },
};

export default async function BlogPage() {
  let posts: any[] = [];
  let settings: any = null;
  try {
    const [fetchedPosts, fetchedSettings] = await Promise.all([
      prisma.post.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { createdAt: 'desc' },
        include: { categories: true },
      }),
      prisma.globalSettings.findUnique({ where: { id: 'global' } }),
    ]);
    posts = fetchedPosts;
    settings = fetchedSettings;
  } catch (e) {
    console.warn("Database unreachable during build time for blog page.", e);
  }

  const siteUrl = getSiteUrl();
  const blogUrl = toCanonicalUrl('/blog', siteUrl);
  const breadcrumb = buildBreadcrumbSchema(
    [
      { name: 'Home', url: '/' },
      { name: 'Blog', url: '/blog' },
    ],
    { siteUrl, pageUrl: blogUrl }
  );

  const blogSchemaGraph = buildSchemaGraph([
    buildOrganizationSchema({ siteUrl, settings }),
    buildWebsiteSchema({ siteUrl, settings }),
    buildWebPageSchema({
      type: 'CollectionPage',
      url: '/blog',
      name: 'Blog - I Sports Game Guide',
      description: 'Read our latest i-sports and gaming guides, crash game mechanics, and esports strategies.',
      siteUrl,
      breadcrumbId: getBreadcrumbId(blogUrl),
      mainEntityId: getBlogId(siteUrl),
    }),
    buildBlogCollectionSchema({
      siteUrl,
      name: `${settings?.siteName || 'I Sports Game Guide'} Blog`,
      description: 'Read our latest i-sports and gaming guides, crash game mechanics, and esports strategies.',
      posts,
    }),
    breadcrumb,
  ]);

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <JsonLd id="schema-blog-index" data={blogSchemaGraph} />
      {/* Ambient background glow */}
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/20 blur-[150px] rounded-full -z-10" />
      <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-blue-500/20 blur-[150px] rounded-full -z-10" />
      
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="text-center mb-10 sm:mb-16">
          <h1 className="text-3xl sm:text-5xl md:text-7xl font-extrabold tracking-tight mb-3 sm:mb-4 bg-gradient-to-br from-foreground to-foreground/50 bg-clip-text text-transparent break-words">
            Latest Posts
          </h1>
          <p className="text-base sm:text-xl text-muted-foreground max-w-2xl mx-auto px-2">
            Dive into the latest insights, strategies, and updates from the gaming world.
          </p>
        </div>
        
        {posts.length === 0 ? (
          <div className="text-center py-16 sm:py-20 glass-card rounded-2xl sm:rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl bg-background/60 p-6">
            <p className="text-xl sm:text-2xl text-muted-foreground font-semibold">
              Content is coming soon! Check back later.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post: any) => (
              <PostCardItem key={post.id} post={post} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
