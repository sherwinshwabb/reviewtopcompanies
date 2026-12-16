import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import Script from "next/script";
import { Header, Footer } from "@/components/navigation";
import { ComparisonProvider } from "@/components/comparison-context";
import { PrivacyConsentProvider } from "@/components/privacy-consent";
import { consentBootstrapScript } from "@/lib/privacy-consent";
import "./globals.css";
import { StructuredData } from "@/components/structured-data";
import { siteName, siteOrigin, siteTagline } from "@/lib/site";
import { organizationSchema, websiteSchema, staticSeo } from "@/lib/seo";
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});
const serif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});
const gtmIds = ["GTM-K3X7CB5X", "GTM-PVVT547G", "GTM-MNFC339G", "GTM-KLHWQ3ZC"];
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f5ef",
};
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  applicationName: siteName,
  title: {
    default: staticSeo["/"].title,
    template: `%s | ${siteName}`,
  },
  description: staticSeo["/"].description,
  keywords: [
    "company reviews",
    "compare companies",
    "best gold IRA companies",
    "best mortgage lenders",
    "best credit cards",
    "best banks",
    "student loan refinance",
    "debt relief companies",
    "credit repair companies",
    "investment companies",
    "personal injury lawyers",
    "lemon law lawyers",
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  referrer: "strict-origin-when-cross-origin",
  formatDetection: { telephone: false },
  alternates: { canonical: "/" },
  openGraph: {
    siteName,
    type: "website",
    locale: "en_US",
    url: "/",
    title: staticSeo["/"].title,
    description: staticSeo["/"].description,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: `${siteName}: ${siteTagline}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: staticSeo["/"].title,
    description: staticSeo["/"].description,
    images: ["/opengraph-image"],
  },
  icons: {
    icon: [
      { url: "/brand/mark.svg", type: "image/svg+xml" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/brand/apple-touch-icon.png",
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${serif.variable}`}
    >
      <body>
        <StructuredData data={organizationSchema()} />
        <StructuredData data={websiteSchema()} />
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <PrivacyConsentProvider>
          <ComparisonProvider>
            <Header />
            {children}
            <Footer />
          </ComparisonProvider>
        </PrivacyConsentProvider>
        {/* Consent Mode defaults: must run before any GTM container loads. */}
        <Script id="tpp-consent-defaults" strategy="beforeInteractive">
          {consentBootstrapScript}
        </Script>
        <Script id="gtm-init">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
        </Script>
        {gtmIds.map((id) => (
          <Script
            key={id}
            id={`gtm-loader-${id}`}
            src={`https://www.googletagmanager.com/gtm.js?id=${id}`}
          />
        ))}
      </body>
    </html>
  );
}
