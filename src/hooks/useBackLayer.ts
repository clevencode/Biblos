import { useEffect, useRef } from "react";
import { pushBackLayer } from "../shellBackStack";

/**
 * Regista uma camada na pilha de « voltar » enquanto `active`: Escape e o
 * voltar do Android / navegador fecham-na primeiro (LIFO), antes das camadas
 * de baixo. Usar em modais / passos abertos por cima de outra camada.
 */
export function useBackLayer(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return pushBackLayer(() => onBackRef.current());
  }, [active]);
}
