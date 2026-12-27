import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/layout/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "AMC Tracker — Equipment & Maintenance Management",
  description: "Multi-workspace Annual Maintenance Contract, equipment register, and safety compliance tracker.",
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
