import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { PrismaAdapter } from "@auth/prisma-adapter"
import { prisma } from "./prisma"
import bcrypt from "bcryptjs"
import { authConfig } from "./auth.config"
import { checkRateLimit, resetRateLimit } from "./rate-limit"

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  trustHost: true,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "test@example.com" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null

        const normalizedEmail = String(credentials.email).trim().toLowerCase().slice(0, 160)
        const rlKey = `login:${normalizedEmail}`
        const rl = checkRateLimit(rlKey, 8, 10 * 60 * 1000)
        if (!rl.allowed) {
          throw new Error("Too many login attempts. Please wait a few minutes.")
        }

        const user = await prisma.user.findUnique({
          where: { email: normalizedEmail },
        })

        if (!user || !user.passwordHash) return null
        if (user.status === "BLOCKED") throw new Error("Your account has been blocked.")

        const passwordsMatch = await bcrypt.compare(
          String(credentials.password).slice(0, 128),
          user.passwordHash
        )

        if (passwordsMatch) {
          resetRateLimit(rlKey)
          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            status: user.status,
            permissions: user.permissions,
            image: user.image,
          }
        }

        return null
      },
    }),
  ],
})
