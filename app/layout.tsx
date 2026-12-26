import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "all ai",
  description: "한 번 묻고 ChatGPT와 Claude의 답을 나란히 봅니다.",
  appleWebApp: { capable: true, title: "all ai" },
  robots: { index: false },
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#121212" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
