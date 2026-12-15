import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./ui-polish.css";
import "./logging-polish.css";
import "./training-upgrades.css";
import "./lifestyle-tools.css";
import "./mobile-polish.css";
import "./overview-session.css";
import "./clean-layout.css";
import "./step-trends.css";
import "./muscle-map.css";
import "./phone-workout.css";
import "./focus-insights.css";
import "./workout-detail.css";
import "./account-avatar.css";
import "./personal-training.css";
import "./muscle-balance.css";
import "./workout-layout.css";
import "./theme.css";
import "./calendar-actions.css";
import "./exercise-picker.css";
import "./phone-refinements.css";
import "./bodyweight-strength.css";
import "./refined-experience.css";
import "./polished-ui.css";
import "./home-dashboard.css";
import "./density.css";
import "./interaction-refinements.css";
import "./visual-system.css";
import "./live-session.css";
import "./finishing-polish.css";
import "./history-refinement.css";
import "./visual-progress.css";
import "./workspace-layout.css";
import "./paired-trend.css";
import "./workspace.css";
import "./home-recap.css";
import { APP_NAME, APP_DESCRIPTION } from "@/lib/brand";
export const metadata: Metadata = {
  title: `${APP_NAME} — Workout Tracker`,
  description: APP_DESCRIPTION,
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icon-180.png?v=2" },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#191a1e",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta
          name="replog-release"
          content={process.env.NEXT_PUBLIC_REPLOG_RELEASE}
        />
        <script
          id="replog-theme"
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('replog-theme')||'system';document.documentElement.dataset.theme=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch(e){document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
