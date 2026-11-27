import Image from "next/image"
import { CheckCircle2, Play } from "lucide-react"

export function ServiceProviderSection() {
  return (
    <section className="bg-[#050505] text-white py-12 sm:py-16 md:py-24 relative overflow-hidden border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-16 items-center relative z-10">

        {/* Left side: Video and overlays */}
        <div className="relative w-full aspect-video max-w-sm sm:max-w-md md:max-w-none mx-auto rounded-2xl overflow-hidden border border-white/10 shadow-2xl group bg-black flex items-center justify-center">
          <video
            src="/videos/rockybook.mp4"
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-contain md:object-cover"
          />
          {/* Subtle gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />

          {/* Central Play Button overlay */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-14 h-14 sm:w-20 sm:h-20 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-110 shadow-lg">
              <Play className="w-6 h-6 sm:w-10 sm:h-10 text-white fill-white ml-0.5 sm:ml-1" />
            </div>
          </div>
        </div>

        {/* Right side: Text Content */}
        <div className="flex flex-col justify-center space-y-6 sm:space-y-8 text-center md:text-left items-center md:items-start">
          <div className="space-y-2">
            <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black uppercase leading-tight tracking-tight">
              WE'RE THE BEST<br />
              SERVICE<br />
              <span className="text-[#FFB800]">PROVIDER</span>
            </h2>
            {/* Decorative line/brush stroke representation */}
            <div className="w-24 sm:w-32 h-1.5 sm:h-2 bg-[#FFB800] rounded-full mt-3 sm:mt-4 mx-auto md:mx-0" style={{ filter: "drop-shadow(0 0 8px rgba(255, 184, 0, 0.5))" }}></div>
          </div>

          <div className="space-y-3 sm:space-y-4 pt-2 sm:pt-4">
            <h3 className="text-lg sm:text-2xl italic font-semibold text-white/90">
              KHELO DUM PAR, JEETO BUMPER
            </h3>
            <p className="text-white/70 text-sm sm:text-base md:text-lg leading-relaxed max-w-xl">
              Welcome to Rocky Book - the world's biggest betting exchange. We offer a wide range of options to bet on including sportsbook, live cards & live casino
            </p>
          </div>

          <ul className="space-y-3 sm:space-y-4 pt-2 sm:pt-4 text-left">
            {[
              "Instant Withdrawal & Deposit",
              "24 /7 Customer Service",
              "Referral Bonus"
            ].map((feature, i) => (
              <li key={i} className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#FFB800] shrink-0" />
                <span className="text-sm sm:text-base md:text-lg font-medium text-white/90">{feature}</span>
              </li>
            ))}
          </ul>

          <div className="pt-4 sm:pt-6 w-full sm:w-auto">
            <a
              href="https://rocky11.club/?refercode=SEO"
              rel="nofollow"
              target="_blank"
              className="inline-flex items-center justify-center w-full sm:w-auto h-12 sm:h-14 px-8 sm:px-10 border-2 border-[#FFB800] rounded-xl text-[#FFB800] font-bold text-base sm:text-lg hover:bg-[#FFB800] hover:text-black transition-all duration-300 shadow-[0_0_15px_rgba(255,184,0,0.2)] hover:shadow-[0_0_30px_rgba(255,184,0,0.5)] active:scale-95"
            >
              READ MORE
            </a>
          </div>
        </div>

      </div>
    </section>
  )
}
