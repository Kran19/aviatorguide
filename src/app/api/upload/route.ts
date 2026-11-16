import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { writeFile, mkdir } from "fs/promises"
import { join } from "path"
import { existsSync } from "fs"

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024 // 15 MB
const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "svg"])
const ALLOWED_MIME_PREFIXES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"]

export async function POST(req: NextRequest) {
  try {
    const session = await auth()

    // Check if user is logged in and authorized
    if (!session?.user?.id || (session.user.role !== "ADMIN" && session.user.role !== "AUTHOR")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get("file") as File

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 })
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "File exceeds maximum allowed size (15 MB)" }, { status: 413 })
    }

    const ext = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "")
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: "Unsupported file format. Allowed: JPG, PNG, WEBP, GIF, AVIF, SVG." },
        { status: 400 }
      )
    }

    if (file.type && !ALLOWED_MIME_PREFIXES.some((m) => file.type.toLowerCase().startsWith(m))) {
      return NextResponse.json({ error: "Invalid image MIME type" }, { status: 400 })
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Ensure uploads directory exists
    const uploadDir = join(process.cwd(), "public", "uploads")
    if (!existsSync(uploadDir)) {
      await mkdir(uploadDir, { recursive: true })
    }

    // Preserve readable filename while sanitizing unsafe characters
    const originalName =
      file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-zA-Z0-9_\- ]/g, "")
        .trim()
        .slice(0, 100) || "image"
    const filename = `${originalName}.${ext}`

    const filepath = join(uploadDir, filename)

    await writeFile(filepath, buffer)

    return NextResponse.json({
      success: true,
      url: `/media/${filename}`,
    })
  } catch (error: any) {
    console.error("Upload error:", error)
    return NextResponse.json({ error: error?.message || "Upload failed" }, { status: 500 })
  }
}
