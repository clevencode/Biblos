/**
 * Marcas (surlignages) são guardadas por livro / capítulo / versículo, sem a
 * versão. Regra única para as mostrar e abrir — cada marca na sua versão e na
 * língua dessa versão:
 *  - a versão actual, se tiver o livro (S21 e HT98 partilham os ids);
 *  - senão os Apócrifos, se o livro for de lá (ex.: Hénoch);
 *  - senão a S21.
 */
import type { BibleTextVersionId } from "./bibleVersions";
import { localBooksForVersion } from "./passageForVersion";

type BookRef = { id: string };

function hasBook(books: readonly BookRef[], bookId: string): boolean {
  const id = bookId.toUpperCase();
  return books.some((b) => b.id.toUpperCase() === id);
}

export async function versionForMarkedBook(
  bookId: string,
  currentVersion: BibleTextVersionId,
  currentBooks: readonly BookRef[],
): Promise<BibleTextVersionId> {
  if (hasBook(currentBooks, bookId)) return currentVersion;
  const apoc = await localBooksForVersion("apoc").catch(() => [] as BookRef[]);
  if (hasBook(apoc, bookId)) return "apoc";
  return "s21";
}
