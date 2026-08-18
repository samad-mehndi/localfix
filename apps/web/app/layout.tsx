import type { ReactNode } from "react";

export const metadata = {
  title: "LocalFix",
  description: "IT operations platform for small businesses",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
