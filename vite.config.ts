import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";
import os from "node:os";
import { notionFlashcardPlugin } from "./vite.notion.ts";

const pkg = JSON.parse(readFileSync("./package.json", "utf8")) as {
  version: string;
};

const isCapacitorBuild = process.env.CAPACITOR === "1";
/** Web-only: SharedArrayBuffer / OPFS sync — nunca no build Capacitor. */
const crossOriginIsolation =
  !isCapacitorBuild && process.env.BIBLOS_CROSS_ORIGIN_ISOLATION === "1";

const coopCoepHeaders: Record<string, string> = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  /* Assets sob COEP precisam de CORP para o browser aceitar o WASM. */
  "Cross-Origin-Resource-Policy": "same-origin",
};

/** Interfaces virtuais/VPN que o Vite lista como "Network" mas o celular não alcança. */
const SKIP_IFACE =
  /loopback|virtual|vethernet|hyper-v|topaz|vpn|tun|tap|bluetooth|km-test/i;

/** Primeiro IPv4 privado (RFC1918) numa interface real — típico Wi‑Fi/Ethernet. */
function privateLanIPv4(): string | null {
  const nets = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    if (SKIP_IFACE.test(name)) continue;
    for (const net of addrs ?? []) {
      const v4 = net.family === "IPv4" || (net.family as unknown) === 4;
      if (!v4 || net.internal) continue;
      if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(net.address)) {
        return net.address;
      }
    }
  }
  return null;
}

/** Destaca o URL Wi‑Fi correcto (evita IP do Topaz Loopback / VPN). */
function lanUrlHintPlugin(): Plugin {
  const lan = privateLanIPv4();
  const logUrl = (
    logger: { info: (msg: string) => void; warn: (msg: string) => void },
    port: number,
  ) => {
    if (lan) {
      logger.info(
        `\n  \u001b[32mCelular (mesma Wi‑Fi):\u001b[0m http://${lan}:${port}/\n`,
      );
    } else {
      logger.warn(
        "\n  Nenhum IPv4 privado encontrado — o celular pode não alcançar este PC.\n",
      );
    }
  };

  return {
    name: "biblos-lan-url",
    configureServer(server) {
      server.httpServer?.once("listening", () => {
        const addr = server.httpServer?.address();
        const port = addr && typeof addr === "object" ? addr.port : 5173;
        logUrl(server.config.logger, port);
      });
    },
    configurePreviewServer(server) {
      server.httpServer?.once("listening", () => {
        const addr = server.httpServer?.address();
        const port = addr && typeof addr === "object" ? addr.port : 4173;
        logUrl(server.config.logger, port);
      });
    },
  };
}

/** Stub do virtual module quando VitePWA está desligado (build Capacitor). */
function stubPwaRegisterPlugin(): Plugin {
  const id = "virtual:pwa-register";
  return {
    name: "biblos-stub-pwa-register",
    resolveId(source) {
      if (source === id) return id;
      return undefined;
    },
    load(source) {
      if (source !== id) return undefined;
      return "export function registerSW() { return async () => {}; }\n";
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "/",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  optimizeDeps: {
    exclude: ["@sqlite.org/sqlite-wasm"],
  },
  worker: {
    format: "es" as const,
  },
  plugins: [
    react(),
    notionFlashcardPlugin(mode),
    lanUrlHintPlugin(),
    // PWA / SW só na web — Capacitor usa assets nativos.
    isCapacitorBuild ? stubPwaRegisterPlugin() : null,
    !isCapacitorBuild
      ? VitePWA({
          registerType: "prompt",
          injectRegister: false,
          includeAssets: [
            "favicon.svg",
            "favicon.png",
            "apple-touch-icon.png",
            "icon-192.png",
            "icon-512.png",
          ],
          manifest: {
            name: "Biblos",
            short_name: "Biblos",
            description: "Lecture biblique offline-first",
            theme_color: "#0D1117",
            background_color: "#0D1117",
            display: "standalone",
            start_url: "/",
            icons: [
              {
                src: "icon-192.png",
                sizes: "192x192",
                type: "image/png",
                purpose: "any",
              },
              {
                src: "icon-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "any",
              },
              {
                src: "icon-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "maskable",
              },
            ],
          },
          workbox: {
            globPatterns: ["**/*.{js,css,html,ico,svg,woff2,png,webp}"],
            /*
             * Imagens de cabeçalho (~750 KB): fora do precache — só quem usa a
             * tela cheia as descarrega; guardadas à 1.ª vez (CacheFirst abaixo)
             * e pré-carregadas em idle para o livro aberto (bookHero).
             */
            globIgnores: ["**/hero/**"],
            navigateFallback: "/index.html",
            // Assets bíblicos: CacheFirst sob demanda (não precache ~39 Mo).
            navigateFallbackDenylist: [/^\/api\//, /^\/bibles\//, /^\/bible\//],
            runtimeCaching: [
              {
                urlPattern: ({ url }) => url.pathname.startsWith("/hero/"),
                handler: "CacheFirst",
                options: {
                  cacheName: "biblos-hero",
                  expiration: {
                    maxEntries: 16,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: { statuses: [0, 200] },
                },
              },
              {
                urlPattern: ({ url }) =>
                  url.pathname.startsWith("/bible/s21/"),
                handler: "CacheFirst",
                options: {
                  cacheName: "biblos-s21-json",
                  expiration: {
                    maxEntries: 100,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: ({ url }) =>
                  url.pathname.startsWith("/bibles/"),
                handler: "CacheFirst",
                options: {
                  cacheName: "biblos-ht98-json",
                  expiration: {
                    maxEntries: 4,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                // Versão « Apocryphes » (um JSON por livro) — offline após 1.º uso.
                urlPattern: ({ url }) =>
                  url.pathname.startsWith("/bible/apocrypha/"),
                handler: "CacheFirst",
                options: {
                  cacheName: "biblos-apocrypha-json",
                  expiration: {
                    maxEntries: 16,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                // Refs croisées TSKE — CacheFirst após 1.ª visita (PWA offline).
                urlPattern: ({ url }) =>
                  url.pathname.startsWith("/bible/study/tske/"),
                handler: "CacheFirst",
                options: {
                  cacheName: "biblos-tske-json",
                  expiration: {
                    maxEntries: 2000,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
            ],
          },
          devOptions: {
            enabled: false,
          },
        })
      : null,
  ].filter(Boolean),
  // 0.0.0.0 = localhost + LAN (celular). Evita host só em 127.0.0.1.
  server: {
    host: "0.0.0.0",
    port: 5173,
    ...(crossOriginIsolation ? { headers: coopCoepHeaders } : {}),
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    ...(crossOriginIsolation ? { headers: coopCoepHeaders } : {}),
  },
}));
