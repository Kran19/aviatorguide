"use client"

import React, { useState, useTransition } from "react"
import { submitContactMessage } from "@/app/actions/contact"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Loader2, Send } from "lucide-react"

export function ContactForm() {
  const [isPending, startTransition] = useTransition()
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  })

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    startTransition(async () => {
      const data = new FormData()
      data.set("name", formData.name)
      data.set("email", formData.email)
      data.set("subject", formData.subject)
      data.set("message", formData.message)

      const res = await submitContactMessage(data)
      if (res.success) {
        toast.success("Message sent successfully! We will get back to you soon.")
        setFormData({ name: "", email: "", subject: "", message: "" })
      } else {
        toast.error(res.error || "Failed to send message.")
      }
    })
  }

  return (
    <div className="glass-card rounded-2xl sm:rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl bg-background/60 p-5 sm:p-8 md:p-12 mx-auto max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label htmlFor="name" className="text-foreground/80 font-medium">Name</Label>
            <Input
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              placeholder="John Doe"
              className="bg-background/40 border-white/10 focus-visible:ring-primary/50 transition-colors"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email" className="text-foreground/80 font-medium">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              required
              placeholder="john@example.com"
              className="bg-background/40 border-white/10 focus-visible:ring-primary/50 transition-colors"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="subject" className="text-foreground/80 font-medium">Subject</Label>
          <Input
            id="subject"
            name="subject"
            value={formData.subject}
            onChange={handleChange}
            required
            placeholder="How can we help you?"
            className="bg-background/40 border-white/10 focus-visible:ring-primary/50 transition-colors"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="message" className="text-foreground/80 font-medium">Message</Label>
          <Textarea
            id="message"
            name="message"
            value={formData.message}
            onChange={handleChange}
            required
            placeholder="Write your message here..."
            rows={6}
            className="bg-background/40 border-white/10 focus-visible:ring-primary/50 transition-colors resize-none"
          />
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="w-full h-12 text-lg font-semibold rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground transition-all duration-300 shadow-[0_0_20px_rgba(var(--primary),0.3)] hover:shadow-[0_0_30px_rgba(var(--primary),0.5)]"
        >
          {isPending ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Sending...
            </>
          ) : (
            <>
              <Send className="mr-2 h-5 w-5" />
              Send Message
            </>
          )}
        </Button>
      </form>
    </div>
  )
}
