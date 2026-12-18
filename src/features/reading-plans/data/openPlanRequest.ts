/**
 * Pedido « abrir este plano » vindo de fora do ecrã de planos (cartão
 * « Plan créé » numa resposta da IA — ecrã IA ou aba Étude do versículo).
 * A App escuta e abre o separador Plans no plano pedido; evita passar a
 * ação por todos os componentes intermédios.
 */
type Listener = (planId: string) => void;

const listeners = new Set<Listener>();

export function requestOpenPlan(planId: string): void {
  listeners.forEach((listener) => listener(planId));
}

export function onOpenPlanRequest(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
