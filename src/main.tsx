import "./typography/fonts";
import { Component, StrictMode, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AppReadinessProvider } from "./context/AppReadinessContext";
import { UiLocaleProvider } from "./i18n/UiLocaleContext";
import { bootReadingPlansFirestore } from "./features/reading-plans";
import { isFirebaseConfigured } from "./lib/firebase";
import { ConsumerAuthProvider } from "./features/consumer-auth";
import { ensureCleanSlate } from "./cleanSlate";
import { UI_FONT_STACK } from "./typography/uiFont";
import { applyTheme } from "./theme";
import { afterBootContent, hideAppSplash, releaseBootSplash } from "./boot/hideSplash";
import { bootPassageBarPanelLayout } from "./bible/passageBarPanelLayout";
import { bootPassagePillLayoutTest } from "./bible/passagePillLayout";
import { bootUiColortest } from "./ui/colortest";
import { bootKeyboardInsets } from "./ui/keyboardInsets";
import { requestPersistentStorage } from "./offlineStorageGuard";
import { bootSwUpdateManager } from "./swUpdateManager";
import {
  hydratePrefsMirror,
  markPrefsMirrorReady,
  STORAGE_PREF_KEY_LIST,
} from "./services/storage/StorageAdapter";
import "./editorial-admin.css";
import "./index.css";

bootUiColortest();
bootPassagePillLayoutTest();
bootPassageBarPanelLayout();
bootKeyboardInsets();

/**
 * Passo de arranque que não pode impedir o render: se falhar (ex. Cache API
 * ou Preferences indisponíveis no WebView), regista e segue — antes, um erro
 * aqui deixava o ecrã vazio (web) ou a splash nativa para sempre (APK).
 */
async function bootStep(name: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (error) {
    console.warn(`[boot] ${name} falhou`, error);
  }
}

async function boot() {
  /* Splash nativa fica até AppReadiness (shell + 2 rAF) — anti-CLS no relançamento. */
  await bootStep("clean-slate", ensureCleanSlate);
  await bootStep("prefs-mirror", () => hydratePrefsMirror(STORAGE_PREF_KEY_LIST));
  markPrefsMirrorReady();

  applyTheme();
  void requestPersistentStorage();
  void bootSwUpdateManager();

  if (isFirebaseConfigured()) {
    /* Planos (Firestore, chunk à parte): depois do 1.º capítulo visível. */
    afterBootContent(() => void bootReadingPlansFirestore());
  }

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BootErrorBoundary>
        <AppReadinessProvider>
          <ConsumerAuthProvider>
            <UiLocaleProvider>
              <App />
            </UiLocaleProvider>
          </ConsumerAuthProvider>
        </AppReadinessProvider>
      </BootErrorBoundary>
    </StrictMode>,
  );
}

class BootErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[biblos]", error, info.componentStack);
    /* O AppReadiness desmonta com o erro: sem isto a splash nativa tapava o
     * ecrã de erro (e o « Recharger ») para sempre. */
    void hideAppSplash();
    releaseBootSplash();
  }

  render() {
    if (this.state.error) {
      const dark =
        typeof document !== "undefined" &&
        document.documentElement.dataset.theme !== "light";
      return (
        <div
          role="alert"
          style={{
            margin: 0,
            minHeight: "100%",
            display: "grid",
            placeContent: "center",
            gap: 6,
            padding: 24,
            textAlign: "center",
            fontFamily: UI_FONT_STACK,
            background: dark ? "#000000" : "#ffffff",
            color: dark ? "#ffffff" : "#000000",
          }}
        >
          <p style={{ margin: 0, fontSize: "1.4rem", fontWeight: 700 }}>
            Biblos
          </p>
          <p
            style={{
              margin: 0,
              fontSize: "0.9rem",
              opacity: 0.7,
            }}
          >
            Une erreur est survenue
          </p>
          <p
            style={{
              maxWidth: "28rem",
              margin: "8px auto 0",
              fontSize: "0.85rem",
              opacity: 0.55,
            }}
          >
            {this.state.error.message}
          </p>
          <button
            type="button"
            style={{
              marginTop: 16,
              justifySelf: "center",
              padding: "10px 16px",
              borderRadius: 10,
              /* Paleta oficial (index.css): border / surface / text. */
              border: dark ? "1px solid #2a2a2a" : "1px solid #e0e0e0",
              background: dark ? "#121212" : "#f5f5f5",
              color: dark ? "#ffffff" : "#000000",
              font: "inherit",
              fontWeight: 600,
              cursor: "pointer",
            }}
            onClick={() => window.location.reload()}
          >
            Recharger
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

boot().catch((error) => {
  /* Último recurso: nada montou — mostrar a página (vazia) em vez da splash. */
  console.error("[boot]", error);
  void hideAppSplash();
  releaseBootSplash();
});
