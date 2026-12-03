import assert from "node:assert/strict"
import {
  DEFAULT_SITE_URL,
  buildArticleSchema,
  buildAuthorSchema,
  buildBlogCollectionSchema,
  buildBlogPostingSchema,
  buildBreadcrumbSchema,
  buildFAQSchema,
  buildOrganizationSchema,
  buildSchemaGraph,
  buildWebPageSchema,
  buildWebsiteSchema,
  determinePrimaryArticleType,
  getAuthorId,
  getBreadcrumbId,
  getOrganizationId,
  getWebPageId,
  getWebsiteId,
  resolvePostAuthor,
  safeSerializeJsonLd,
  toAbsoluteImageUrl,
  toCanonicalUrl,
} from "../index"

let passed = 0
let failed = 0

function test(name: string, fn: () => void) {
  try {
    fn()
    passed++
    console.log(`  PASS: ${name}`)
  } catch (err) {
    failed++
    console.error(`  FAIL: ${name}`)
    console.error(err)
  }
}

console.log("Running Aviator Game Guide SEO Schema Test Suite...\n")

const SITE_URL = DEFAULT_SITE_URL

test("Canonical URL normalization handles root, relative paths, and trailing slashes", () => {
  assert.equal(toCanonicalUrl("/", SITE_URL), "https://aviatorgameguide.com")
  assert.equal(toCanonicalUrl("/blog/", SITE_URL), "https://aviatorgameguide.com/blog")
  assert.equal(toCanonicalUrl("categories/guides/", SITE_URL), "https://aviatorgameguide.com/categories/guides")
  assert.equal(
    toCanonicalUrl("https://aviatorgameguide.com/blog/test-post/", SITE_URL),
    "https://aviatorgameguide.com/blog/test-post"
  )
})

test("Image URL normalization resolves relative paths and rejects unsafe protocols", () => {
  assert.equal(
    toAbsoluteImageUrl("/media/banner.png", null, SITE_URL),
    "https://aviatorgameguide.com/media/banner.png"
  )
  assert.equal(
    toAbsoluteImageUrl("https://cdn.example.com/img.webp", null, SITE_URL),
    "https://cdn.example.com/img.webp"
  )
  assert.equal(toAbsoluteImageUrl("javascript:alert(1)", null, SITE_URL), undefined)
  assert.equal(toAbsoluteImageUrl("data:image/png;base64,abc", null, SITE_URL), undefined)
})

test("Organization schema uses verified identity, stable @id, and omits unverified address/sameAs", () => {
  const org = buildOrganizationSchema({ siteUrl: SITE_URL })
  assert.equal(org["@context"], "https://schema.org")
  assert.equal(org["@type"], "Organization")
  assert.equal(org["@id"], getOrganizationId(SITE_URL))
  assert.equal(org.url, SITE_URL)
  assert.equal(org.name, "I Sports Game Guide")
  assert.ok(org.logo && typeof org.logo === "object")
  assert.equal((org.logo as Record<string, unknown>).url, `${SITE_URL}/icon.png`)
  assert.equal(org.sameAs, undefined)
  assert.equal(org.address, undefined)
  assert.ok(Array.isArray(org.contactPoint))
})

test("WebSite schema links publisher to Organization @id and does not fabricate SearchAction", () => {
  const website = buildWebsiteSchema({ siteUrl: SITE_URL })
  assert.equal(website["@context"], "https://schema.org")
  assert.equal(website["@type"], "WebSite")
  assert.equal(website["@id"], getWebsiteId(SITE_URL))
  assert.equal(website.url, SITE_URL)
  assert.deepEqual(website.publisher, { "@id": getOrganizationId(SITE_URL) })
  assert.equal(website.inLanguage, "en-US")
  assert.equal(website.potentialAction, undefined)
})

test("Author Person schema uses public fields only and NEVER leaks sensitive User fields", () => {
  const rawDbUser = {
    id: "internal_cuid_123",
    name: "Alex Mercer",
    slug: "alex-mercer",
    email: "private-admin@internal.local",
    passwordHash: "$2a$10$secretpasswordhash",
    role: "ADMIN",
    status: "ACTIVE",
    permissions: ["ALL"],
    designation: "Senior Gaming Analyst",
    bio: "<p>Covers crash game mechanics and <strong>esports analytics</strong>.</p>",
    image: "/media/alex.jpg",
    socialLinks: {
      twitter: "https://twitter.com/alexmercer",
      invalid: "javascript:alert(1)",
      empty: "",
      linkedin: "https://www.linkedin.com/in/alexmercer",
    },
    expertise: ["Crash Games", "Esports Analytics"],
  }

  const person = buildAuthorSchema(rawDbUser, { siteUrl: SITE_URL })
  assert.ok(person)
  assert.equal(person["@type"], "Person")
  assert.equal(person["@id"], getAuthorId("alex-mercer", SITE_URL))
  assert.equal(person.name, "Alex Mercer")
  assert.equal(person.url, `${SITE_URL}/author/alex-mercer`)
  assert.equal(person.image, `${SITE_URL}/media/alex.jpg`)
  assert.equal(person.description, "Covers crash game mechanics and esports analytics.")
  assert.deepEqual(person.sameAs, [
    "https://twitter.com/alexmercer",
    "https://www.linkedin.com/in/alexmercer",
  ])

  const serialized = JSON.stringify(person)
  assert.equal(serialized.includes("private-admin@internal.local"), false)
  assert.equal(serialized.includes("secretpasswordhash"), false)
  assert.equal(serialized.includes("internal_cuid_123"), false)
  assert.equal(serialized.includes("permissions"), false)
  assert.equal(serialized.includes("javascript:"), false)
})

test("Generic or missing author resolves cleanly to Organization @id without fake Person", () => {
  assert.equal(buildAuthorSchema({ name: "Editorial Team" }, { siteUrl: SITE_URL }), null)
  assert.equal(buildAuthorSchema({ name: "Admin" }, { siteUrl: SITE_URL }), null)
  assert.equal(buildAuthorSchema(null, { siteUrl: SITE_URL }), null)

  const resolved = resolvePostAuthor({ author: { name: "Admin" } }, SITE_URL)
  assert.equal(resolved.authorNode, null)
  assert.deepEqual(resolved.authorRef, { "@id": getOrganizationId(SITE_URL) })
})

test("Unpublished posts (DRAFT, PENDING_APPROVAL, REJECTED) generate NO Article or BlogPosting schema", () => {
  for (const status of ["DRAFT", "PENDING_APPROVAL", "REJECTED", "", null, undefined]) {
    const draft = {
      title: "Unpublished Draft",
      slug: "unpublished-draft",
      status,
      createdAt: new Date("2026-06-01T00:00:00Z"),
    }
    assert.equal(buildBlogPostingSchema(draft, { siteUrl: SITE_URL }), null)
    assert.equal(buildArticleSchema(draft, { siteUrl: SITE_URL }), null)
  }
})

test("Published blog post generates valid BlogPosting schema with real timestamps and canonical URLs", () => {
  const createdAt = new Date("2026-08-15T10:30:00.000Z")
  const updatedAt = new Date("2026-08-20T14:45:00.000Z")
  const post = {
    title: "The Importance of Cybersecurity in Online Gaming",
    slug: "importance-of-cybersecurity-in-online-gaming",
    status: "PUBLISHED",
    excerpt: "Learn how modern platforms protect players online.",
    featuredImage: "/media/cybersecurity.png",
    focusKeyword: "online gaming cybersecurity",
    createdAt,
    updatedAt,
    categories: [{ name: "News", slug: "news" }],
    tags: [{ name: "Security", slug: "security" }],
    authorProfile: {
      name: "Jordan Lee",
      slug: "jordan-lee",
      bio: "Security writer.",
    },
  }

  assert.equal(determinePrimaryArticleType(post), "BlogPosting")
  const { authorRef, authorNode } = resolvePostAuthor(post, SITE_URL)
  const schema = buildBlogPostingSchema(post, { siteUrl: SITE_URL, authorRef })
  assert.ok(schema)
  assert.ok(authorNode)
  assert.equal(schema["@type"], "BlogPosting")
  assert.equal(schema.headline, post.title)
  assert.equal(schema.url, `${SITE_URL}/blog/${post.slug}`)
  assert.deepEqual(schema.image, [`${SITE_URL}/media/cybersecurity.png`])
  assert.equal(schema.datePublished, createdAt.toISOString())
  assert.equal(schema.dateModified, updatedAt.toISOString())
  assert.deepEqual(schema.author, { "@id": getAuthorId("jordan-lee", SITE_URL) })
  assert.deepEqual(schema.publisher, { "@id": getOrganizationId(SITE_URL) })
  assert.equal(schema.articleSection, "News")
  assert.equal(schema.inLanguage, "en-US")
})

test("Guide category post selects Article (not BlogPosting) and never fabricates missing timestamps", () => {
  const guidePost = {
    title: "Aviator Strategy Basics",
    slug: "aviator-strategy-basics",
    status: "PUBLISHED",
    categories: [{ name: "Guides", slug: "guides" }],
    createdAt: null,
    updatedAt: null,
  }

  assert.equal(determinePrimaryArticleType(guidePost), "Article")
  const article = buildArticleSchema(guidePost, { siteUrl: SITE_URL })
  assert.ok(article)
  assert.equal(article["@type"], "Article")
  assert.equal(article.datePublished, undefined)
  assert.equal(article.dateModified, undefined)
})

test("BreadcrumbList starts at position 1, uses canonical URLs, and deduplicates", () => {
  const crumb = buildBreadcrumbSchema(
    [
      { name: "Home", url: "/" },
      { name: "Blog", url: "/blog/" },
      { name: "Blog Duplicate", url: "/blog" },
      { name: "Guides", url: "/categories/guides" },
      { name: "Aviator Strategy", url: "/blog/aviator-strategy" },
    ],
    { siteUrl: SITE_URL }
  )

  assert.ok(crumb)
  assert.equal(crumb["@type"], "BreadcrumbList")
  const items = crumb.itemListElement as Array<{ position: number; name: string; item: string }>
  assert.equal(items.length, 4)
  assert.deepEqual(
    items.map((i) => i.position),
    [1, 2, 3, 4]
  )
  assert.equal(items[0].item, SITE_URL)
  assert.equal(items[1].item, `${SITE_URL}/blog`)
  assert.equal(items[2].item, `${SITE_URL}/categories/guides`)
  assert.equal(items[3].item, `${SITE_URL}/blog/aviator-strategy`)
})

test("FAQPage schema only emits for valid non-empty FAQs and strips HTML", () => {
  assert.equal(buildFAQSchema([], { siteUrl: SITE_URL }), null)
  assert.equal(buildFAQSchema([{ question: "  ", answer: "No question" }], { siteUrl: SITE_URL }), null)

  const faq = buildFAQSchema(
    [
      { question: "What is Aviator?", answer: "<p>A multiplier crash game.</p>" },
      { question: "What is Aviator?", answer: "Duplicate question ignored" },
      { question: "Is it provably fair?", answer: "Yes, cryptographic hashes verify rounds." },
    ],
    { siteUrl: SITE_URL, pageUrl: "/blog/aviator-guide" }
  )

  assert.ok(faq)
  assert.equal(faq["@type"], "FAQPage")
  const entities = faq.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>
  assert.equal(entities.length, 2)
  assert.equal(entities[0].acceptedAnswer.text, "A multiplier crash game.")
})

test("buildSchemaGraph unifies @context, deduplicates @id, and prevents duplicate Article+BlogPosting on same URL", () => {
  const post = {
    title: "Test Post",
    slug: "test-post",
    status: "PUBLISHED",
    createdAt: new Date("2026-09-01T00:00:00Z"),
  }
  const canonicalUrl = toCanonicalUrl("/blog/test-post", SITE_URL)

  const graph = buildSchemaGraph([
    buildOrganizationSchema({ siteUrl: SITE_URL }),
    buildOrganizationSchema({ siteUrl: SITE_URL }), // duplicate @id
    buildWebsiteSchema({ siteUrl: SITE_URL }),
    buildWebPageSchema({
      type: "WebPage",
      url: "/blog/test-post",
      name: "Test Post",
      siteUrl: SITE_URL,
      breadcrumbId: getBreadcrumbId(canonicalUrl),
    }),
    buildBlogPostingSchema(post, { siteUrl: SITE_URL }),
    buildArticleSchema(post, { siteUrl: SITE_URL }), // duplicate editorial entity for same URL!
  ])

  assert.ok(graph)
  assert.equal(graph["@context"], "https://schema.org")
  const nodes = graph["@graph"] as Array<Record<string, unknown>>
  assert.equal(nodes.filter((n) => n["@type"] === "Organization").length, 1)
  assert.equal(
    nodes.filter((n) => n["@type"] === "Article" || n["@type"] === "BlogPosting").length,
    1
  )
  assert.equal(
    nodes.every((n) => !("@context" in n)),
    true
  )
  assert.equal(nodes.find((n) => n["@type"] === "WebPage")?.["@id"], getWebPageId(canonicalUrl))
})

test("safeSerializeJsonLd escapes script breakout characters and produces valid JSON", () => {
  const raw = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "</script><script>alert('xss')</script> & more",
  }
  const serialized = safeSerializeJsonLd(raw)
  assert.equal(serialized.includes("</script>"), false)
  assert.equal(serialized.includes("<"), false)
  assert.equal(serialized.includes(">"), false)
  assert.equal(serialized.includes("&"), false)
  const parsed = JSON.parse(serialized)
  assert.equal(parsed.name, raw.name)
})

test("Blog collection schema includes only published posts", () => {
  const blog = buildBlogCollectionSchema({
    siteUrl: SITE_URL,
    name: "I Sports Game Guide Blog",
    posts: [
      { title: "Published One", slug: "published-one", status: "PUBLISHED" },
      { title: "Secret Draft", slug: "secret-draft", status: "DRAFT" },
    ],
  })
  assert.equal(blog["@type"], "Blog")
  const blogPosts = blog.blogPost as Array<{ headline: string }>
  assert.equal(blogPosts.length, 1)
  assert.equal(blogPosts[0].headline, "Published One")
})

console.log(`\nSchema Test Results: ${passed} passed, ${failed} failed`)
if (failed > 0) {
  process.exit(1)
}
