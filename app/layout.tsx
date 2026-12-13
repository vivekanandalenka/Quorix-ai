import "./globals.css";
import type { Metadata, Viewport } from "next";
import AuthProvider from "@/components/AuthProvider";

export const metadata: Metadata = { title: "Quorix AI – Your Smart Assistant" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply saved theme before paint to avoid a flash */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("quorix:theme")!=="light")document.documentElement.classList.add("dark")}catch(e){}` }} />
      </head>
      <body className="bg-white text-gray-900 dark:bg-zinc-950 dark:text-zinc-100">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
