// prix.service.ts — règles tarifaires centralisées
import { Injectable } from '@angular/core';
import { Article, Conditionnement, TarifApplique, TypeVente } from '../models/supermarche.models';

@Injectable({ providedIn: 'root' })
export class PrixService {

  /** Prix d'un conditionnement de facteur F, calculés depuis les prix d'1 unité de stock. */
  prixConditionnement(
    a: Pick<Article, 'prix_detail' | 'prix_grossiste' | 'qte_min_grossiste'>,
    facteur: number
  ) {
    const f = facteur > 0 ? facteur : 1;
    return {
      prix_detail: Math.round(+a.prix_detail * f),
      prix_grossiste: Math.round(+a.prix_grossiste * f),
      qte_min_grossiste: Math.max(1, Math.ceil((+a.qte_min_grossiste || 1) / f)),
    };
  }

  /**
   * Calcule le prix unitaire et le tarif appliqué.
   * Sans conditionnement : comportement historique inchangé.
   * Avec conditionnement : ses prix, ou à défaut ceux calculés depuis l'article.
   *   DETAIL                     → prix détail
   *   GROSSISTE + qte >= seuil   → prix gros
   *   GROSSISTE + qte <  seuil   → prix détail (seuil non atteint)
   */
  calculer(article: Article, qte: number, typeVente: TypeVente, cond?: Conditionnement): {
    prix: number;
    tarif: TarifApplique;
  } {
    const base = this.prixConditionnement(article, cond?.facteur_conversion ?? 1);
    const pd = (cond?.prix_detail || 0) > 0 ? cond!.prix_detail! : base.prix_detail;
    const pg = (cond?.prix_grossiste || 0) > 0 ? cond!.prix_grossiste! : base.prix_grossiste;
    const qm = (cond?.qte_min_grossiste || 0) > 0 ? cond!.qte_min_grossiste! : base.qte_min_grossiste;

    if (typeVente === 'DETAIL') return { prix: pd, tarif: 'DETAIL' };
    if (qte >= qm) return { prix: pg, tarif: 'GROSSISTE' };
    return { prix: pd, tarif: 'GROSSISTE_SEUIL_QTE' };
  }

  /** Marge brute en valeur */
  margeValeur(prixVente: number, prixAchat: number): number {
    return prixVente - prixAchat;
  }

  /** Taux de marge en % */
  margePct(prixVente: number, prixAchat: number): number {
    if (!prixVente) return 0;
    return Math.round((this.margeValeur(prixVente, prixAchat) / prixVente) * 1000) / 10;
  }
}