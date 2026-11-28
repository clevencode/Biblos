/**
 * Chave de comparação de lemas do Diksyonè Vilsen (alinhar entradas
 * reconstruídas com as atuais, ordem alfabética, eco do lema).
 */

/** Minúsculas, sem acentos nem parênteses, só letras/algarismos/espaços. */
export function foldKey(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
