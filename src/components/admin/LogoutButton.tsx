"use client"

import * as React from "react"
import { signOut } from "next-auth/react"
import { LogOut, Loader2 } from "lucide-react"

interface LogoutButtonProps {
  variant?: "sidebar" | "mobile"
}

export function LogoutButton({ variant = "sidebar" }: LogoutButtonProps) {
  const [isLoggingOut, setIsLoggingOut] = React.useState(false)

  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try {
      await signOut({ redirect: false })
    } catch {
      // Proceed to login screen even if network hiccups
    } finally {
      window.location.replace("/admin/login")
    }
  }

  if (variant === "mobile") {
    return (
      <button
        type="button"
        onClick={handleLogout}
        disabled={isLoggingOut}
        className="flex flex-col items-center gap-1 p-2 text-destructive hover:text-destructive/80 transition-colors disabled:opacity-60 cursor-pointer"
      >
        {isLoggingOut ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <LogOut className="h-5 w-5" />
        )}
        <span className="text-[10px] font-medium">
          {isLoggingOut ? "Exiting..." : "Logout"}
        </span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isLoggingOut}
      className="flex w-full items-center gap-3 rounded-lg px-4 py-2 hover:bg-destructive/10 text-destructive text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
    >
      {isLoggingOut ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <LogOut className="h-4 w-4" />
      )}
      {isLoggingOut ? "Logging out..." : "Logout"}
    </button>
  )
}
