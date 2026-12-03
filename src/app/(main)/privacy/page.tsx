import { JsonLd } from '@/components/seo/JsonLd'
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildSchemaGraph,
  buildWebPageSchema,
  buildWebsiteSchema,
  getBreadcrumbId,
  getSiteUrl,
  toCanonicalUrl,
} from '@/lib/seo/schema'

export const metadata = {
  title: 'Privacy Policy | I Sports Game Guide',
  description: 'Privacy Policy and Terms for I Sports Game Guide (aviatorgameguide.com)',
  alternates: {
    canonical: '/privacy',
  },
}

export default function PrivacyPage() {
  const siteUrl = getSiteUrl()
  const privacyUrl = toCanonicalUrl('/privacy', siteUrl)
  const breadcrumb = buildBreadcrumbSchema(
    [
      { name: 'Home', url: '/' },
      { name: 'Privacy Policy', url: '/privacy' },
    ],
    { siteUrl, pageUrl: privacyUrl }
  )

  const privacySchemaGraph = buildSchemaGraph([
    buildOrganizationSchema({ siteUrl }),
    buildWebsiteSchema({ siteUrl }),
    buildWebPageSchema({
      type: 'WebPage',
      url: '/privacy',
      name: 'Privacy Policy | I Sports Game Guide',
      description: 'Privacy Policy and Terms for I Sports Game Guide (aviatorgameguide.com)',
      siteUrl,
      breadcrumbId: getBreadcrumbId(privacyUrl),
    }),
    breadcrumb,
  ])

  return (
    <div className="container mx-auto max-w-4xl px-4 py-10 sm:py-16 md:py-24">
      <JsonLd id="schema-privacy" data={privacySchemaGraph} />
      <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
        <div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight mb-3 sm:mb-4 break-words">Privacy Policy for I Sports Game Guide</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">Effective Date: {new Date().toLocaleDateString()}</p>
        </div>

        <div className="prose prose-neutral dark:prose-invert max-w-none">
          <h2>1. Introduction</h2>
          <p>
            Welcome to I Sports Game Guide ("we," "our," or "us"). We respect your privacy and are committed to protecting your personal data. This Privacy Policy explains how we collect, use, and safeguard your information when you visit our website (aviatorgameguide.com) and use our platform. 
          </p>
          <p>
            By accessing or using our website, you agree to the terms outlined in this Privacy Policy.
          </p>

          <h2>2. Information We Collect</h2>
          <p>
            We aim to collect only the essential information needed to provide you with our services. The information we collect includes:
          </p>
          <ul>
            <li><strong>Account Information:</strong> When you register, we collect your user credentials and related account data.</li>
            <li><strong>Usage Data:</strong> We automatically collect certain information about your device and how you interact with our platform (e.g., IP address, browser type, pages visited).</li>
          </ul>

          <h2>3. How We Use Your Information</h2>
          <p>
            We use the information we collect for the following purposes:
          </p>
          <ul>
            <li>To create and manage your I Sports Game Guide account.</li>
            <li>To process your activities on the platform.</li>
            <li>To analyze website traffic and improve our services.</li>
            <li>To deliver personalized content and relevant gaming guides.</li>
          </ul>

          <h2>4. Cookies and Tracking Technologies</h2>
          <p>
            We use cookies and similar tracking technologies to monitor activity on our website and store certain information. 
          </p>
          <ul>
            <li><strong>Tracking and Analytics:</strong> We use these technologies to track user behavior, analyze trends, and deliver optimized experiences that may be of interest to you.</li>
            <li><strong>Managing Cookies:</strong> You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent. However, if you do not accept cookies, you may not be able to use some portions of our website.</li>
          </ul>

          <h2>5. Age Restrictions &amp; Child Protection</h2>
          <p>
            <strong>Strict 18+ Policy:</strong> Our website is strictly intended for users who are at least 18 years of age (or the legal age of majority in your jurisdiction, whichever is higher). 
          </p>
          <p>
            <strong>Disclaimer of Responsibility:</strong> We do not knowingly collect personal information from minors. It is the sole responsibility of parents or legal guardians to monitor their children's internet usage. <strong>If a minor under the age of 18 accesses our platform, I Sports Game Guide accepts absolutely no liability or responsibility for their actions, financial losses, or data submission.</strong> If we become aware that a minor has provided us with personal data, we will take steps to remove that information and terminate the account immediately.
          </p>

          <h2>6. Third-Party Links &amp; External Websites</h2>
          <p>
            Our website may contain links to other websites, advertisements, or services that are not operated by us. 
          </p>
          <p>
            <strong>Disclaimer of Responsibility:</strong> If you click on a third-party link, you will be directed to that third party's site. <strong>We have no control over and assume absolutely no responsibility for the content, privacy policies, practices, or any damages/losses that occur as a result of visiting or using any third-party sites or services.</strong> We strongly advise you to review the Privacy Policy of every site you visit.
          </p>

          <h2>7. Data Security</h2>
          <p>
            The security of your data is important to us. We implement commercially acceptable security measures to prevent the loss, misuse, or alteration of your information. However, please remember that no method of transmission over the Internet or method of electronic storage is 100% secure, and we cannot guarantee its absolute security.
          </p>

          <h2>8. International Users</h2>
          <p>
            Our platform is accessible to users all over the world. Your information may be transferred to — and maintained on — computers located outside of your state, province, country, or other governmental jurisdiction where the data protection laws may differ from those from your jurisdiction. By using I Sports Game Guide, you consent to the transfer and processing of your data globally.
          </p>

          <h2>9. Changes to This Privacy Policy</h2>
          <p>
            We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page and updating the "Effective Date" at the top. You are advised to review this Privacy Policy periodically for any changes.
          </p>

          <h2>10. Contact Us</h2>
          <p>
            If you have any questions, concerns, or requests regarding this Privacy Policy or your data, please contact us at:
          </p>
          <ul>
            <li><strong>Email:</strong> support@aviatorgameguide.com</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
