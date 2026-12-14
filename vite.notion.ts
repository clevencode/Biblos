import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin } from "vite";
import { handleYouVersion } from "./api/youversion.mjs";
import { handleBibleAudio } from "./api/bible-audio.mjs";

/**
 * Dev/preview middleware for local Bible APIs (S21 + audio catalog + estudo IA).
 * Kept filename `vite.notion.ts` for import stability in vite.config.
 */
export function notionFlashcardPlugin(mode: string): Plugin {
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
    server.middlewares.use("/api/youversion", (req, res) => {
      void handleYouVersion(req, res);
    });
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
  };
  return {
    name: "bible-dev-api",
    configureServer: mount(true),
    configurePreviewServer: mount(false),
  };
}
