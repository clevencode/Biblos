/**
 * Foto do texto em estatuto: lida e usada só no aparelho (nunca é enviada).
 * Medidas em shareStatusLayout.ts.
 */

export type StatusPhoto = {
  image: HTMLImageElement;
  /** blob: para o editor; quem deixa de usar a foto chama URL.revokeObjectURL. */
  url: string;
};

/** Abre a foto escolhida; rejeita se o aparelho não souber ler o formato. */
export async function loadStatusPhoto(file: Blob): Promise<StatusPhoto> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { image, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
