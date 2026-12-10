// The page frame for the whole system.

import Providers from "./providers";
import "@/client/index.css";
import "@/client/App.css";
import "@/client/pages/AdminLogin.css";
import "@/client/pages/AdminDashboard.css";

export const metadata = {
  title: "University Procurement System",
  description: "Procurement management system for Wayamba University of Sri Lanka.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
