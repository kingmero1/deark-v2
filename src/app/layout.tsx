import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/manrope/800.css";
import "@fontsource/source-serif-4/400.css";
import "@fontsource/source-serif-4/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "DEARK AI", template: "%s · DEARK AI" },
  description: "Win more work. Proposals, quotes, plans and tenders drafted by AI from your own facts.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
