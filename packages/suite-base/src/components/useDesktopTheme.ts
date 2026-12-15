// SPDX-License-Identifier: MPL-2.0

import { useEffect, useState } from "react";
import { useMedia } from "react-use";

// Chrome runs in a different container and cannot see Plasma's settings bus.
export function useDesktopTheme(system: boolean): boolean {
  const browserDark = useMedia("(prefers-color-scheme: dark)");
  const [desktopDark, setDesktopDark] = useState<boolean>();
  useEffect(() => {
    if (!system) return;
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      try {
        const response = await fetch("/models/s1/desktop-theme.txt", {
          cache: "no-store", signal: controller.signal,
        });
        const mode = response.ok ? (await response.text()).trim() : "";
        setDesktopDark(mode === "dark" ? true : mode === "light" ? false : undefined);
      } catch {
        if (!controller.signal.aborted) setDesktopDark(undefined);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 3000);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [system]);
  return desktopDark ?? browserDark;
}
