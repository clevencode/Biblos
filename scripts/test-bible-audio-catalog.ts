/**
 * Catálogo de áudio S21 (api/bible-audio.mjs): RSS → episódios tocáveis.
 * Uso: `npm run test:bible-audio`.
 */
// @ts-expect-error — módulo .mjs da API (Vercel) sem tipos
import { buildCatalog, directAudioUrl, parseRssItems } from "../api/bible-audio.mjs";

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) fails += 1;
}

const CDN = "https://d3ctxlq1ktw2nl.cloudfront.net/staging/2023-1-1/abc.mp3";
const wrapped = `https://anchor.fm/s/1123d1c98/podcast/play/12345/${encodeURIComponent(CDN)}`;

check("desembrulha o redirecionamento do Anchor para o CDN", directAudioUrl(wrapped) === CDN, directAudioUrl(wrapped));
check("força HTTPS", directAudioUrl("http://cdn.example/a.mp3") === "https://cdn.example/a.mp3");
check("URL direto fica igual", directAudioUrl(CDN) === CDN);
check("&amp; do XML é descodificado", directAudioUrl("https://cdn.example/a.mp3?x=1&amp;y=2") === "https://cdn.example/a.mp3?x=1&y=2");

const xml = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[Jean]]></title><enclosure url="${wrapped}" type="audio/mpeg"/><itunes:duration>01:52:10</itunes:duration><guid>g1</guid></item>
<item><title>Génèse</title><enclosure url="http://cdn.example/gen.mp3" type="audio/mpeg"/></item>
<item><title>1 Corinthiens</title><enclosure url="${CDN}"/></item>
<item><title>Bonus hors livre</title><enclosure url="${CDN}"/></item>
<item><title>Sans fichier</title></item>
</channel></rss>`;
const books = buildCatalog(parseRssItems(xml)) as Record<string, { audioUrl: string; duration: string | null }>;
check("livros reconhecidos", Object.keys(books).sort().join(",") === "1CO,GEN,JHN", Object.keys(books).join(","));
check("Jean toca do CDN direto", books.JHN?.audioUrl === CDN);
check("Genèse em HTTPS", books.GEN?.audioUrl === "https://cdn.example/gen.mp3");
check("duração preservada", books.JHN?.duration === "01:52:10");

console.log(fails ? `\n${fails} FAIL` : "\nTODOS OK");
process.exit(fails ? 1 : 0);
