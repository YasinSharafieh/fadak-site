import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./fadak-redesign.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { VideoPlayerProvider } from "@/context/VideoPlayerContext";
import GlobalVideoPlayer from "@/components/GlobalVideoPlayer";
import ScrollToTop from "@/components/ScrollToTop";
import ScrollProgress from "@/components/ScrollProgress";
import { ThemeProvider } from "@/context/ThemeContext";
import PageLoader from "@/components/PageLoader";
import ScrollStage from "@/components/ScrollStage";

export const metadata: Metadata = {
  title: "فدک | پایگاه حفظ و نشر آثار کربلایی حسین طاهری",
  description: "آرشیو زنده و مرجع دیجیتال آثار کربلایی حسین طاهری و هیأت فدائیان حضرت زهرا (س) — صوت، ویدیو، نماهنگ، ریلز، عکس و اشعار",
  manifest: "/manifest.json",
  openGraph: {
    title: "فدک | پایگاه حفظ و نشر آثار کربلایی حسین طاهری",
    description: "آرشیو زنده و مرجع دیجیتال آثار کربلایی حسین طاهری",
    type: "website",
    locale: "fa_IR",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark">
      <body className="min-h-screen bg-[#0a0a0a] font-sans text-white antialiased pb-20">
        <VideoPlayerProvider>
          <ThemeProvider>
            <ScrollToTop />
            <PageLoader />
            <ScrollStage />
            <div className="site-shell">
              <ScrollProgress />
              <Header />
              <main>{children}</main>
              <Footer />
            </div>
            <GlobalVideoPlayer />
          </ThemeProvider>
        </VideoPlayerProvider>
      </body>
    </html>
  );
}
