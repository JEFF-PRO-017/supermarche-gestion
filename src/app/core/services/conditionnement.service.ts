// conditionnement.service.ts — lecture, calcul, validation, création
import { Injectable, inject } from '@angular/core';
import { CacheService } from './cache.service';
import { DataService } from './data.service';
import { AuthService } from './auth.service';
import { PrixService } from './prix.service';
import { Article, Conditionnement } from '../models/supermarche.models';

@Injectable({ providedIn: 'root' })
export class ConditionnementService {
  private cache = inject(CacheService);
  private data = inject(DataService);
  private auth = inject(AuthService);
  private prix = inject(PrixService);

  actifs(code: string): Conditionnement[] {
    return this.cache.getConditionnementsArticle(code).filter(c => c.statut !== 'INACTIF');
  }
  pourVente(code: string) { return this.actifs(code).filter(c => c.usage !== 'ACHAT'); }
  pourAchat(code: string) { return this.actifs(code).filter(c => c.usage !== 'VENTE'); }
  defaut(code: string)    { return this.actifs(code).find(c => c.facteur_conversion === 1); }

  /** quantite_stock = quantité vendue × facteur (sans conditionnement : facteur 1) */
  quantiteStock(qte: number, cond?: Conditionnement): number {
    return qte * (cond?.facteur_conversion ?? 1);
  }

  valider(list: Conditionnement[]): string {
    const actifs = list.filter(c => c.statut !== 'INACTIF');
    if (!actifs.length) return 'Au moins un conditionnement est requis.';
    if (actifs[0].facteur_conversion !== 1) return "Le premier conditionnement doit avoir le facteur 1.";
    for (const c of actifs) {
      if (!c.nom?.trim()) return 'Chaque conditionnement doit avoir un nom.';
      if (!(c.facteur_conversion > 0)) return `Facteur invalide pour « ${c.nom} ».`;
    }
    return '';
  }

  /** Attribue les ids manquants et calcule les prix depuis l'article (non modifiables à la main). */
  completer(article: Article, liste: Conditionnement[]): Conditionnement[] {
    const code = article.code_article;
    const deja = this.cache.getConditionnementsArticle(code);
    const ids = new Set(deja.map(c => c.id));
    let n = Math.max(0, ...deja.map(c => +(c.id.split('-').pop() ?? 0) || 0));
    return liste.map((c, i) => {
      const fac = i === 0 ? 1 : +c.facteur_conversion;
      const p = this.prix.prixConditionnement(article, fac);
      return {
        ...c, id: c.id && ids.has(c.id) ? c.id : `CND-${code}-${++n}`,
        code_article: code, nom: c.nom.trim(), facteur_conversion: fac,
        usage: c.usage ?? 'ACHAT_VENTE', statut: c.statut ?? 'ACTIF',
        prix_achat: Math.round((+article.prix_achat || 0) * fac), ...p,
      };
    });
  }

  /** Création à la caisse : gérant/admin seulement. Prix calculés depuis l'article. */
  creerDepuisCaisse(code: string, nom: string, facteur: number): Conditionnement {
    if (!this.auth.isGerant()) throw new Error('Action réservée au gérant ou à l’administrateur.');
    const art = this.cache.getArticles().find(a => a.code_article === code);
    if (!art) throw new Error(`Article introuvable : ${code}`);
    if (!nom.trim()) throw new Error('Le nom est requis.');
    if (!(facteur > 0)) throw new Error('Le facteur doit être supérieur à 0.');
    if (facteur === 1) throw new Error("Le facteur 1 correspond à l'unité de base.");
    if (this.actifs(code).some(c => +c.facteur_conversion === facteur && c.usage !== 'ACHAT'))
      throw new Error('Un conditionnement de vente avec ce facteur existe déjà.');

    let n = Math.max(0, ...this.cache.getConditionnementsArticle(code).map(c => +(c.id.split('-').pop() ?? 0) || 0));
    const modele = (nomC: string, fac: number, usage: Conditionnement['usage']): Conditionnement => ({
      id: `CND-${code}-${++n}`, code_article: code, nom: nomC, facteur_conversion: fac,
      usage, statut: 'ACTIF', prix_achat: Math.round((+art.prix_achat || 0) * fac),
      ...this.prix.prixConditionnement(art, fac),
    });

    const aCreer: Conditionnement[] = [];
    if (!this.defaut(code)) aCreer.push(modele('Unité', 1, 'ACHAT_VENTE'));   // ancien article : unité de base d'abord
    const c = modele(nom.trim(), facteur, 'VENTE');
    aCreer.push(c);
    this.data.saveConditionnements(aCreer);
    this.data.journaliser('CONDITIONNEMENT_CREE', 'CONDITIONNEMENT', c.id, `${c.nom} ×${c.facteur_conversion} · ${art.nom}`);
    return c;
  }
}