import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { checkRateLimit, clampStr, extractClientIp } from "@/lib/rate-limit"

export async function POST(req: NextRequest) {
  try {
    const ipAddress = extractClientIp(req.headers)
    const rl = checkRateLimit(`visit:${ipAddress}`, 30, 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 })
    }

    const body = await req.json()
    const postId = clampStr(body?.postId, 64)
    const visitorId = clampStr(body?.visitorId, 128)
    const sessionId = clampStr(body?.sessionId, 128)

    if (!postId || !visitorId || !sessionId) {
      return NextResponse.json({ error: "Missing required parameters" }, { status: 400 })
    }

    const country = clampStr(
      req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country"),
      64,
      "United States"
    )
    const state = clampStr(req.headers.get("x-vercel-ip-country-region"), 64, "California")
    const city = clampStr(req.headers.get("x-vercel-ip-city"), 64, "San Francisco")

    const previousVisit = await prisma.blogVisitor.findFirst({
      where: { postId, visitorId },
      select: { id: true },
    })

    const isUnique = !previousVisit
    const isReturning = !!previousVisit

    const visitorRecord = await prisma.blogVisitor.create({
      data: {
        postId,
        visitorId,
        sessionId,
        ipAddress,
        country,
        state,
        city,
        browser: clampStr(body?.browser, 80, "Unknown Browser"),
        os: clampStr(body?.os, 80, "Unknown OS"),
        device: clampStr(body?.device, 40, "Desktop"),
        screenResolution: clampStr(body?.screenResolution, 32) || null,
        language: clampStr(body?.language, 32, "en-US"),
        timezone: clampStr(body?.timezone, 64) || null,
        userAgent: clampStr(body?.userAgent, 512) || null,
        referrer: clampStr(body?.referrer, 512) || null,
        landingPage: clampStr(body?.landingPage, 256, `/blog/${postId}`),
        isUnique,
        isReturning,
        userId: clampStr(body?.userId, 64) || null,
      },
    })

    await prisma.blogSession.upsert({
      where: { sessionId },
      create: {
        sessionId,
        visitorId,
        startTime: new Date(),
        landingPage: clampStr(body?.landingPage, 256, `/blog/${postId}`),
      },
      update: {
        endTime: new Date(),
      },
    })

    await prisma.post.update({
      where: { id: postId },
      data: { viewCount: { increment: 1 } },
    })

    return NextResponse.json({ success: true, visitorId: visitorRecord.id })
  } catch (error: any) {
    console.error("Track visit error:", error)
    return NextResponse.json({ error: "Failed to log visit" }, { status: 500 })
  }
}
