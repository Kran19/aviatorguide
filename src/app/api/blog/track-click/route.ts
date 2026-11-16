import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { checkRateLimit, clampStr, extractClientIp } from "@/lib/rate-limit"

export async function POST(req: NextRequest) {
  try {
    const ipAddress = extractClientIp(req.headers)
    const rl = checkRateLimit(`click:${ipAddress}`, 30, 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 })
    }

    const body = await req.json()
    const postId = clampStr(body?.postId, 64)
    const slug = clampStr(body?.slug, 160)

    if (!postId && !slug) {
      return NextResponse.json({ error: "Missing post identifier" }, { status: 400 })
    }

    const post = await prisma.post.findFirst({
      where: postId ? { id: postId } : { slug },
      select: {
        id: true,
        title: true,
        redirectEnabled: true,
        redirectUrl: true,
      },
    })

    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 })
    }

    const country = clampStr(
      req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country"),
      64,
      "United States"
    )
    const state = clampStr(req.headers.get("x-vercel-ip-country-region"), 64, "California")
    const city = clampStr(req.headers.get("x-vercel-ip-city"), 64, "San Francisco")

    const safeClickedUrl = clampStr(body?.clickedUrl, 512) || post.redirectUrl || "Primary CTA"
    const safeUserAgent = clampStr(body?.userAgent, 512) || null

    await prisma.blogClick.create({
      data: {
        postId: post.id,
        blogTitle: post.title,
        clickedUrl: safeClickedUrl,
        ipAddress,
        country,
        state,
        city,
        browser: clampStr(body?.browser, 80, "Unknown Browser"),
        os: clampStr(body?.os, 80, "Unknown OS"),
        device: clampStr(body?.device, 40, "Desktop"),
        userAgent: safeUserAgent,
        referrer: clampStr(body?.referrer, 512) || null,
        sessionId: clampStr(body?.sessionId, 128) || null,
        visitorId: clampStr(body?.visitorId, 128) || null,
        userId: clampStr(body?.userId, 64) || null,
        ctaButton: clampStr(body?.ctaButton, 120, "Primary CTA"),
        utmSource: clampStr(body?.utmSource, 120) || null,
        utmMedium: clampStr(body?.utmMedium, 120) || null,
        utmCampaign: clampStr(body?.utmCampaign, 120) || null,
        utmTerm: clampStr(body?.utmTerm, 120) || null,
        utmContent: clampStr(body?.utmContent, 120) || null,
      },
    })

    if (post.redirectEnabled && post.redirectUrl) {
      await prisma.blogRedirectLog.create({
        data: {
          postId: post.id,
          clickedUrl: safeClickedUrl,
          redirectedTo: post.redirectUrl,
          isSuccessful: true,
          ipAddress,
          userAgent: safeUserAgent,
        },
      })

      return NextResponse.json({
        shouldRedirect: true,
        redirectUrl: post.redirectUrl,
      })
    }

    return NextResponse.json({
      shouldRedirect: false,
      redirectUrl: null,
    })
  } catch (error: any) {
    console.error("Track click error:", error)
    return NextResponse.json({ error: "Failed to log click" }, { status: 500 })
  }
}
