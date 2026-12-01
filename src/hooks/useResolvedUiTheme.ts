import { useEffect, useState } from "react";
import { resolveTheme, type ResolvedTheme } from "../theme";

/**
 * Tema resolvido (claro/escuro) que está aplicado no `<html>`.
 * Segue o `data-theme` (preferência do perfil ou do sistema) sem depender de
 * props — quem aplica o tema continua a ser o App (`applyTheme`).
 */
export function useResolvedUiTheme(): ResolvedTheme {
  const [uiTheme, setUiTheme] = useState<ResolvedTheme>(() => resolveTheme());

  useEffect(() => {
    const sync = () => setUiTheme(resolveTheme());
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);

  return uiTheme;
}
