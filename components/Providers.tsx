"use client";

import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import koKR from "@astryxdesign/core/locales/ko-KR.generated.js";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { useSyncExternalStore, type ReactNode } from "react";
import { currentTheme, onThemeChange } from "@/lib/theme";

const MESSAGES = { "ko-KR": koKR };

/** Astryx 컴포넌트에 테마와 한국어를 넘깁니다. 색은 app/globals.css에서 바꿉니다. */
export function Providers({ children }: { children: ReactNode }) {
  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => "dark" as const);
  return (
    <InternationalizationProvider locale="ko-KR" messages={MESSAGES}>
      <Theme theme={neutralTheme} mode={mode}>
        {children}
      </Theme>
    </InternationalizationProvider>
  );
}
