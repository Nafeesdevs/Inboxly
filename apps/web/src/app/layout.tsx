import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Inboxly AI: write emails in any language, send them with proof", template: "%s | Inboxly AI" },
  description:
    "Type in Tanglish, Hinglish, Tamil, Hindi, Spanish or English. Inboxly writes a professional email, proves every fact came from you, checks it with a code-only Send Firewall, and lets you undo.",
};

export const viewport: Viewport = { themeColor: "#f6f7f9" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
