import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { hideAppSplash, releaseBootSplash } from "../boot/hideSplash";
import { readBrowserOffline } from "../bible/bibleCatalogRepository";
import { syncNativeChrome } from "../nativeChrome";
import { isPrefsMirrorReady } from "../services/storage/StorageAdapter";
import { applyTheme, themeChromeColor } from "../theme";

/**
 * Boot leve: prefs + shell.
 * Splash nativa só esconde após shell estável (2 rAF) — evita CLS empty→chrome.
 * Loading de conteúdo fica por ecrã (skeleton / barra / stale).
 */
export type AppLifecyclePhase = "hydrating" | "local_ready";

type AppReadinessContextValue = {
  phase: AppLifecyclePhase;
  /** Shell montado (Plan / Bible / account). Preferir useLayoutEffect. */
  markShellReady: () => void;
  /** Prefs reader/tema já espelhadas no boot. */
  markPrefsHydrated: () => void;
  /**
   * 1.º ecrã com conteúdo (texto, gate offline, erro, ou ecrã sem carga
   * própria). Retira o logo de arranque — até lá ele cobre o ecrã vazio.
   */
  markContentReady: () => void;
};

const AppReadinessContext = createContext<AppReadinessContextValue | null>(null);

/**
 * Teto da splash: se o shell nunca ficar pronto (bug, render bloqueado), a
 * splash sai na mesma — melhor UI incompleta do que um ecrã sólido preso.
 */
const SPLASH_MAX_MS = 5000;

/**
 * Teto do logo de arranque à espera do 1.º conteúdo (rede lenta): depois
 * disto sai na mesma e o ecrã segue o seu próprio estado de carga.
 */
const BOOT_CONTENT_MAX_MS = 10000;

export function AppReadinessProvider({ children }: { children: ReactNode }) {
  const [shellReady, setShellReady] = useState(false);
  const [prefsHydrated, setPrefsHydrated] = useState(isPrefsMirrorReady);
  const [, setBrowserOffline] = useState(readBrowserOffline);
  const splashHiddenRef = useRef(false);

  const markShellReady = useCallback(() => setShellReady(true), []);
  const markPrefsHydrated = useCallback(() => setPrefsHydrated(true), []);
  const [contentReady, setContentReady] = useState(false);
  const markContentReady = useCallback(() => setContentReady(true), []);

  const phase: AppLifecyclePhase =
    prefsHydrated && shellReady ? "local_ready" : "hydrating";

  const value = useMemo<AppReadinessContextValue>(
    () => ({
      phase,
      markShellReady,
      markPrefsHydrated,
      markContentReady,
    }),
    [phase, markShellReady, markPrefsHydrated, markContentReady],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (splashHiddenRef.current) return;
      splashHiddenRef.current = true;
      console.warn("[splash] shell não ficou pronto a tempo — splash escondida");
      void hideAppSplash();
    }, SPLASH_MAX_MS);
    const content = window.setTimeout(releaseBootSplash, BOOT_CONTENT_MAX_MS);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(content);
    };
  }, []);

  /* Logo sai só com shell estável E conteúdo — nunca antes da splash nativa. */
  useEffect(() => {
    if (phase === "local_ready" && contentReady) releaseBootSplash();
  }, [phase, contentReady]);

  useEffect(() => {
    const onOffline = () => setBrowserOffline(true);
    const onOnline = () => setBrowserOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  /**
   * Padrão anti-CLS definitivo:
   * 1) sync chrome nativo na cor do tema
   * 2) 2 rAF (layout + paint do shell)
   * 3) hide splash (fundo sólido → UI já estável)
   */
  useLayoutEffect(() => {
    if (phase !== "local_ready" || splashHiddenRef.current) return;
    let cancelled = false;

    const reveal = async () => {
      try {
        await syncNativeChrome(applyTheme(), themeChromeColor());
      } catch {
        /* ignore */
      }
      if (cancelled || splashHiddenRef.current) return;

      try {
        if (typeof document !== "undefined" && document.fonts?.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise<void>((resolve) => {
              window.setTimeout(resolve, 120);
            }),
          ]);
        }
      } catch {
        /* ignore */
      }
      if (cancelled || splashHiddenRef.current) return;

      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => resolve());
        });
      });
      if (cancelled || splashHiddenRef.current) return;

      splashHiddenRef.current = true;
      void hideAppSplash();
    };

    void reveal();
    return () => {
      cancelled = true;
    };
  }, [phase]);

  return (
    <AppReadinessContext.Provider value={value}>{children}</AppReadinessContext.Provider>
  );
}

export function useAppReadiness(): AppReadinessContextValue {
  const ctx = useContext(AppReadinessContext);
  if (!ctx) {
    throw new Error("useAppReadiness must be used within AppReadinessProvider");
  }
  return ctx;
}

export function useAppReadinessOptional(): AppReadinessContextValue | null {
  return useContext(AppReadinessContext);
}
