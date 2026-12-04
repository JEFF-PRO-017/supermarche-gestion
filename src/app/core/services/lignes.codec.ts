// Tableaux stockés sur une cellule : "code=00142:qte=2|code=00150:qte=1"
// | sépare les lignes, : les champs, = la clé de la valeur. Pas de noms libres dedans.
const L = '|', C = ':', E = '=';
const LIMITE = 45000; // une cellule Sheets accepte 50 000 caractères

const propre = (v: string | number) => String(v).replace(/[|:=]/g, ' ').trim();

export function encodeLignes(lignes: Record<string, string | number | undefined>[]): string {
  const txt = lignes
    .map(l => Object.entries(l)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${k}${E}${propre(v!)}`)
      .join(C))
    .join(L);
  if (txt.length > LIMITE) throw new Error('Trop de lignes pour une seule cellule.');
  return txt;
}

export function decodeLignes(txt: string): Record<string, string>[] {
  if (!txt) return [];
  return String(txt).split(L).filter(Boolean).map(seg =>
    Object.fromEntries(seg.split(C).map(p => {
      const i = p.indexOf(E);
      return [p.slice(0, i), p.slice(i + 1)];
    })));
}