import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ListingCheck — Pre-Upload Listing Checker",
  description:
    "Single-operator pre-upload checklist for Amazon titles, five bullets, stored character limits, and literal keyword presence. Not connected to Amazon.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
