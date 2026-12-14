/**
 * Tipografia auto-hospedada (OFL) — alinhada à marca e ao chrome coolicons.
 * UI géometrica + Inter; Source Serif (partilha); Literata = default leitura.
 * Fraunces (peso + tamanho óptico) = respostas da IA (--font-ai); o ficheiro
 * só é descarregado quando há texto nessa fonte no ecrã.
 * Restantes famílias bíblicas: lazy em `bibleFonts.ensureBibleFontLoaded`.
 */
/* UI (Activ Grotesk / Hanken Grotesk): @font-face no index.html a partir de public/fonts —
 * pré-carregada para o logo do arranque; não importar o pacote aqui
 * (duplicaria o download com outro URL). */
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import "@fontsource-variable/fraunces/opsz.css";
