// suggestion.service.ts — propositions pour nom / description
import { Injectable, inject } from '@angular/core';
import { CacheService } from './cache.service';

export interface Suggestion {
  texte: string;
  source: 'catalogue' | 'web';
  detail?: string;
  description?: string;   // description associée (web)
}

const MAX_APPELS_PAR_MIN = 5;   // la limite du service est de 10/min par IP
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

@Injectable({ providedIn: 'root' })
export class SuggestionService {
  private cache = inject(CacheService);
  private memo = new Map<string, Suggestion[]>();
  private appels: number[] = [];
  private descriptionWeb = '';

  retenirDescription(d?: string) { this.descriptionWeb = d ?? ''; }

  /** Majuscule initiale, espaces nettoyés */
  formater(t: string): string {
    const s = (t ?? '').replace(/\s+/g, ' ').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }

  nomsCatalogue(q: string, max = 5): Suggestion[] {
    const t = norm(q);
    if (t.length < 2) return [];
    const vus = new Set<string>();
    const res: Suggestion[] = [];
    for (const a of this.cache.getArticles()) {
      const n = norm(a.nom);
      if (!n.includes(t) || vus.has(n)) continue;
      vus.add(n);
      res.push({ texte: a.nom, source: 'catalogue', detail: `Déjà au catalogue (${a.code_article})` });
      if (res.length >= max) break;
    }
    return res;
  }

  descriptions(q: string, categorieId?: string, max = 5): Suggestion[] {
    const t = norm(q);
    const vus = new Set<string>();
    const res: Suggestion[] = [];
    const ajouter = (texte: string, detail: string, source: Suggestion['source']) => {
      const k = norm(texte);
      if (!k || vus.has(k) || (t && !k.includes(t))) return;
      vus.add(k);
      res.push({ texte, source, detail });
    };
    if (this.descriptionWeb) ajouter(this.descriptionWeb, 'Proposée par Open Food Facts', 'web');
    const articles = this.cache.getArticles();
    const liste = categorieId ? articles.filter(a => a.categorie_id === categorieId) : articles;
    for (const a of liste) {
      if (a.description) ajouter(a.description, 'Déjà utilisée', 'catalogue');
      if (res.length >= max) break;
    }
    return res.slice(0, max);
  }

  /** Recherche en ligne (Open Food Facts), déclenchée à la demande uniquement */
  async nomsWeb(q: string): Promise<{ items: Suggestion[]; erreur?: string }> {
    const t = q.trim();
    if (!navigator.onLine) return { items: [], erreur: 'Hors ligne : propositions locales uniquement.' };
    const cle = norm(t);
    const m = this.memo.get(cle);
    if (m) return { items: m };

    const now = Date.now();
    this.appels = this.appels.filter(x => now - x < 60_000);
    if (this.appels.length >= MAX_APPELS_PAR_MIN)
      return { items: [], erreur: 'Trop de recherches. Réessayez dans une minute.' };
    this.appels.push(now);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const params = new URLSearchParams({ q: t, page_size: '8', fields: 'product_name,brands,quantity' });
      const res = await fetch(`https://search.openfoodfacts.org/search?${params}`, { signal: ctrl.signal });
      if (!res.ok) return { items: [], erreur: 'Service en ligne indisponible.' };
      const json = await res.json();

      const vus = new Set<string>();
      const items: Suggestion[] = [];
      for (const p of json?.hits ?? json?.products ?? []) {
        const nom = String(p.product_name ?? '').trim();
        if (nom.length < 3 || vus.has(norm(nom))) continue;
        vus.add(norm(nom));
        const b = Array.isArray(p.brands) ? p.brands[0] : String(p.brands ?? '').split(',')[0];
        const marque = String(b ?? '').trim();
        const qte = String(p.quantity ?? '').trim();
        items.push({
          texte: qte && !norm(nom).includes(norm(qte)) ? `${nom} ${qte}` : nom,
          source: 'web',
          detail: `Open Food Facts${marque ? ' · ' + marque : ''}`,
          description: [marque && `Marque ${marque}`, qte && `Contenance ${qte}`].filter(Boolean).join(' · ') || undefined,
        });
      }
      this.memo.set(cle, items);
      return { items };
    } catch {
      return { items: [], erreur: 'Service en ligne indisponible.' };
    } finally {
      clearTimeout(timer);
    }
  }
}