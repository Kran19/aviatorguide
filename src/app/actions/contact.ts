"use server"

import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { checkRateLimit, clampStr, extractClientIp } from "@/lib/rate-limit"

export async function submitContactMessage(formData: FormData) {
  try {
    const reqHeaders = await headers()
    const ip = extractClientIp(reqHeaders)
    const rl = checkRateLimit(`contact:${ip}`, 5, 10 * 60 * 1000)
    if (!rl.allowed) {
      return { success: false, error: "Too many submissions. Please try again later." }
    }

    const name = clampStr(formData.get("name"), 120)
    const email = clampStr(formData.get("email"), 160)
    const subject = clampStr(formData.get("subject"), 200)
    const message = clampStr(formData.get("message"), 4000)

    if (!name || !email || !subject || !message) {
      throw new Error("All fields are required")
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      throw new Error("Invalid email address")
    }

    await prisma.contactMessage.create({
      data: {
        name,
        email,
        subject,
        message,
      },
    })

    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message || "Failed to submit message" }
  }
}
