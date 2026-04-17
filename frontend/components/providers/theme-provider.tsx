"use client";

import dynamic from "next/dynamic";
import { ThemeProvider as NextThemesProvider } from "next-themes";

function ThemeProviderInner({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      storageKey="dataagentx-theme"
      themes={["light", "dark"]}
    >
      {children}
    </NextThemesProvider>
  );
}

export const ThemeProvider = dynamic(
  () => Promise.resolve(ThemeProviderInner),
  { ssr: false }
);
