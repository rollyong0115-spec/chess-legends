import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chess Legends | Play. Compete. Rise.",
  description: "Challenge players, build your clan, and become a Chess Legend."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}