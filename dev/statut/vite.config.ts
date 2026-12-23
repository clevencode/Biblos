/**
 * Servidor só do editor « texto em estatuto » (`npm run dev:statut`, porta
 * 5174): abre logo o editor, sem o arranque da Biblos. Usa os ficheiros reais
 * de `src/`, portanto o que se muda aqui muda na app. Não entra no build.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = fileURLToPath(new URL("../../", import.meta.url));

/** As mesmas fontes de UI da app: o 1.º `<style>` do index.html dela. */
function appHeadStylePlugin(): Plugin {
  return {
    name: "statut-head-style",
    transformIndexHtml() {
      const html = readFileSync(`${repo}index.html`, "utf8");
      const css = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1];
      if (!css) throw new Error("index.html da app sem <style> com as fontes");
      return [{ tag: "style", children: css, injectTo: "head-prepend" }];
    },
  };
}

export default defineConfig({
  root: here,
  publicDir: `${repo}public`,
  /* À parte: não invalida a cache do servidor da app quando correm os dois. */
  cacheDir: `${repo}node_modules/.vite-statut`,
  plugins: [react(), appHeadStylePlugin()],
  server: {
    /* Como o da app: também no telemóvel, pela mesma Wi-Fi. */
    host: "0.0.0.0",
    port: 5174,
    strictPort: true,
    fs: { allow: [repo] },
    /* Editor pronto antes de o browser o pedir. */
    warmup: { clientFiles: ["./main.tsx"] },
  },
});
