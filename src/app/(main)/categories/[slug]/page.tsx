import React from 'react';
import { prisma } from '@/lib/prisma';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { PostCardItem } from '@/components/blog/PostCardItem';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildSchemaGraph,
  buildWebPageSchema,
  buildWebsiteSchema,
  getBreadcrumbId,
  getSiteUrl,
  toCanonicalUrl,
} from '@/lib/seo/schema';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const resolvedParams = await params;
  const category = await prisma.category.findUnique({
    where: { slug: resolvedParams.slug },
  });

  if (!category) return { title: 'Category Not Found' };

  return {
    title: `${category.name} - I Sports Game Guide`,
    description: category.description || `Browse all posts in the ${category.name} category.`,
    alternates: {
      canonical: `/categories/${category.slug}`,
    },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const [category, settings] = await Promise.all([
    prisma.category.findUnique({
      where: { slug: resolvedParams.slug },
      include: {
        posts: {
          where: { status: 'PUBLISHED' },
          orderBy: { createdAt: 'desc' },
          include: { categories: true },
        },
      },
    }),
    prisma.globalSettings.findUnique({ where: { id: 'global' } }).catch(() => null),
  ]);

  if (!category) {
    notFound();
  }

  const posts = category.posts;
  const siteUrl = getSiteUrl();
  const categoryPath = `/categories/${category.slug}`;
  const categoryUrl = toCanonicalUrl(categoryPath, siteUrl);

  const breadcrumb = buildBreadcrumbSchema(
    [
      { name: 'Home', url: '/' },
      { name: 'Categories', url: '/categories' },
      { name: category.name, url: categoryPath },
    ],
    { siteUrl, pageUrl: categoryUrl }
  );

  const categorySchemaGraph = buildSchemaGraph([
    buildOrganizationSchema({ siteUrl, settings }),
    buildWebsiteSchema({ siteUrl, settings }),
    buildWebPageSchema({
      type: 'CollectionPage',
      url: categoryPath,
      name: `${category.name} - I Sports Game Guide`,
      description: category.description || `Explore our latest articles and updates in ${category.name}.`,
      siteUrl,
      breadcrumbId: getBreadcrumbId(categoryUrl),
    }),
    breadcrumb,
  ]);

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      <JsonLd id="schema-category" data={categorySchemaGraph} />
      {/* 3D ambient backgrounds */}
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/20 blur-[150px] rounded-full -z-10" />
      <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-blue-500/20 blur-[150px] rounded-full -z-10" />
      
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="text-center mb-10 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary mb-3 sm:mb-4 text-xs sm:text-sm font-medium">
            Category
          </div>
          <h1 className="text-3xl sm:text-5xl md:text-7xl font-extrabold tracking-tight mb-3 sm:mb-4 bg-gradient-to-br from-foreground to-foreground/50 bg-clip-text text-transparent break-words">
            {category.name}
          </h1>
          <p className="text-base sm:text-xl text-muted-foreground max-w-2xl mx-auto px-2">
            {category.description || `Explore our latest articles and updates in ${category.name}.`}
          </p>
        </div>
        
        {posts.length === 0 ? (
          <div className="text-center py-16 sm:py-20 glass-card rounded-2xl sm:rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl bg-background/60 p-6">
            <p className="text-xl sm:text-2xl text-muted-foreground font-semibold">
              No posts found in this category yet.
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
