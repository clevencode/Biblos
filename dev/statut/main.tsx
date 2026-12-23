/** Entrada do servidor à parte: só o editor, com um versículo de exemplo. */
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { ShareStatusEditor } from "../../src/components/ShareStatusEditor";
import { UiLocaleProvider } from "../../src/i18n/UiLocaleContext";
import { statusTextFromVerses } from "../../src/shareStatusLayout";
import { applyTheme } from "../../src/theme";
import "../../src/index.css";

const REF = "Jean 3.16";
const SAMPLE = statusTextFromVerses(
  [
    {
      text: "Car Dieu a tant aimé le monde qu’il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu’il ait la vie éternelle.",
    },
  ],
  REF,
);

/** ✕ volta a abrir o editor do início (não há app por trás). */
function StatutDev() {
  const [round, setRound] = useState(0);
  return (
    <ShareStatusEditor key={round} initialText={SAMPLE} title={REF} onClose={() => setRound((n) => n + 1)} />
  );
}

applyTheme();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <UiLocaleProvider>
      <StatutDev />
    </UiLocaleProvider>
  </StrictMode>,
);
