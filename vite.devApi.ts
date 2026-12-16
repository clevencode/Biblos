import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin } from "vite";
import { handleBibleAudio } from "./api/bible-audio.mjs";

/**
 * Middleware de dev/preview para as funções `api/` (catálogo de áudio, estudo IA,
 * voz da IA).
 * O texto bíblico vem dos assets estáticos — sem API.
 */
export function devApiPlugin(mode: string): Plugin {
  /* Prefixo "" = lê também XAI_API_KEY de .env.local SÓ no servidor de dev
     (não entra no bundle: o cliente só vê variáveis VITE_). */
  const serverEnv = loadEnv(mode, process.cwd(), "");
  const mount = (devAuthBypass: boolean) => (server: {
    middlewares: {
      use: (
        path: string,
        fn: (req: IncomingMessage, res: ServerResponse) => void,
      ) => void;
    };
  }) => {
    server.middlewares.use("/api/bible-audio", (req, res) => {
      void handleBibleAudio(req, res);
    });
    server.middlewares.use("/api/bible-study", (req, res) => {
      /* `vite dev` local: IA aberta para testar; preview/deploy exigem admin.
         Import sob pedido: o SDK openai + jose não atrasam o arranque do Vite. */
      void import("./api/bible-study.mjs").then(({ handleBibleStudy }) =>
        handleBibleStudy(req, res, { env: serverEnv, devAuthBypass }),
      );
    });
    server.middlewares.use("/api/voice", (req, res) => {
      /* Voz da IA (ditar / ouvir): mesmas regras de acesso que o estudo. */
      void import("./api/voice.mjs").then(({ handleVoice }) =>
        handleVoice(req, res, { env: serverEnv, devAuthBypass }),
      );
    });
  };
  return {
    name: "bible-dev-api",
    configureServer: mount(true),
    configurePreviewServer: mount(false),
  };
}
