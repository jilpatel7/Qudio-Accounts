import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Qudio Accounts | A clearer day for your practice",
  description:
    "Meet Qudio Accounts: a connected practice management platform for Indian CA firms, bringing clients, work, documents, and professional fees together.",
  icons: { icon: "/icon.svg" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
