import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/layout/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "OCLP AMC Tracker — Fire Safety Maintenance",
  description: "Multi-warehouse Annual Maintenance Contract and fire safety compliance tracker for Orange City Logistic Park, Nagpur.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-color-mode="light" suppressHydrationWarning>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
