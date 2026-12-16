import type { Metadata } from "next";
import { MortgageMatchFlow } from "@/components/mortgage-match-flow";
import { siteName } from "@/lib/site";

const title = "Find Your Best-Fit Mortgage Lender in 60 Seconds";
const description =
  "Answer six quick questions about your goal, loan amount, income, credit, timing, and ZIP code, and a team member will reach out with the best fit for you.";

export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: true },
  alternates: { canonical: "/mortgages/match" },
  openGraph: {
    siteName,
    type: "website",
    title: `${title} | ${siteName}`,
    description,
    url: "/mortgages/match",
    images: ["/opengraph-image"],
  },
  twitter: {
    card: "summary_large_image",
    title: `${title} | ${siteName}`,
    description,
    images: ["/opengraph-image"],
  },
};

export default function MortgageMatchPage() {
  return (
    <main id="main-content">
      <MortgageMatchFlow />
    </main>
  );
}
