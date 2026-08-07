import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { DealProvider } from "@/components/DealProvider";
import { Shell } from "@/components/Shell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Acquired — AI Deal Engine",
  description:
    "Mandate to bank-grade model, one thread, five layers. Prototype.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-AU" className={inter.variable}>
      <body>
        <DealProvider>
          <Shell>{children}</Shell>
        </DealProvider>
      </body>
    </html>
  );
}
