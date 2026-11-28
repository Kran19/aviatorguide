import Link from "next/link";
import Image from "next/image";

export function Footer() {
  const currentYear = new Date().getFullYear();
  
  return (
    <footer className="border-t border-border/50 bg-muted/20 mt-12 sm:mt-20 transition-colors duration-300">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 mb-8">
          <div className="sm:col-span-2 space-y-4">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="relative w-9 h-9 rounded-full overflow-hidden border border-emerald-500/30 shadow-md group-hover:scale-105 transition-transform shrink-0">
                <Image
                  src="/logo.png"
                  alt="I Sports Game Guide Logo"
                  fill
                  sizes="36px"
                  className="object-cover"
                />
              </div>
              <span className="font-black text-xl tracking-tight group-hover:text-primary transition-colors duration-300">
                I Sports Game Guide
              </span>
            </Link>
            <p className="text-muted-foreground text-sm max-w-sm leading-relaxed">
              Your premier destination for i-sports news, crash game mechanics, esports analytics, and competitive strategy guides. Elevate your play with data-driven insights.
            </p>
          </div>
          
          <div>
            <h3 className="font-semibold mb-4 text-foreground">Explore</h3>
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li>
                <Link href="/blog" className="hover:text-primary transition-colors duration-300">Latest Drops</Link>
              </li>
              <li>
                <Link href="/categories" className="hover:text-primary transition-colors duration-300">Categories</Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-primary transition-colors duration-300">About Us</Link>
              </li>
            </ul>
          </div>
          
          <div>
            <h3 className="font-semibold mb-4 text-foreground">Legal</h3>
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li>
                <Link href="/privacy" className="hover:text-primary transition-colors duration-300">Privacy Policy</Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-primary transition-colors duration-300">Terms of Service</Link>
              </li>
              <li>
                <Link href="/disclaimer" className="hover:text-primary transition-colors duration-300">Disclaimer</Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-primary transition-colors duration-300">Contact Us</Link>
              </li>
            </ul>
          </div>
        </div>
        
        <div className="pt-8 border-t border-border/50 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <p>© {currentYear} I Sports Game Guide. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span>Powered by I Sports Game Guide</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
