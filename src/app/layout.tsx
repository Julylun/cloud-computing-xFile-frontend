import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";
import "@/styles/auth.css";
import "@/styles/workspace.css";
import "@/styles/sharing.css";
import { AppProvider } from "@/components/app-provider";
import { Background, Navigation } from "@/components/ui";

export const metadata: Metadata = {
  title: { default: "xFile — Your files. Connected everywhere.", template: "%s | xFile" },
  description: "Share files quickly, privately, and with complete control. The xFile Prism interface.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-theme="dark" suppressHydrationWarning><body><AppProvider><div className="app-frame"><Background /><Navigation />{children}</div></AppProvider></body></html>;
}
