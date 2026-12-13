import "@fontsource/orbitron/latin-900.css";
import "@fontsource/rajdhani/latin-600.css";
import "./globals.css";
import type { ReactNode } from "react";
export const metadata = { title: "KAIRO • 500 stolen relics. One promise." };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
