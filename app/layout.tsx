import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Pilot Dispatch Dashboard",
  description: "Interactive SimBrief pilot dashboard for upcoming flights."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
