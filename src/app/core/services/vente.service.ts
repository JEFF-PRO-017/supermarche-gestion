// vente.service.ts — du panier au ticket (prix recalculés, jamais repris tels quels du panier)
import { Injectable, inject } from '@angular/core';
import { CacheService } from './cache.service';
import { DataService } from './data.service';
import { AuthService } from './auth.service';
import { PrixService } from './prix.service';
import { Article, Conditionnement, LignePanier, LigneVente, Ticket, TypeVente } from '../models/supermarche.models';

@Injectable({ providedIn: 'root' })
export class VenteService {
  private cache = inject(CacheService);
  private data = inject(DataService);
  private auth = inject(AuthService);
  private prix = inject(PrixService);

  /** Quantités décimales acceptées (vrac) : arrondi à 3 décimales */
  arrondirQte(q: number): number { return Math.round(q * 1000) / 1000; }

  /** Quantité retirée du stock = quantité vendue × facteur (facteur 1 sans conditionnement) */
  quantiteStock(l: Pick<LignePanier, 'quantite' | 'conditionnement'>): number {
    return this.arrondirQte(l.quantite * (+(l.conditionnement?.facteur_conversion ?? 1) || 1));
  }

  ligne(article: Article, quantite: number, typeVente: TypeVente, cond?: Conditionnement, codeScanne?: string): LignePanier {
    const q = this.arrondirQte(quantite);
    const { prix, tarif } = this.prix.calculer(article, q, typeVente, cond);
    return {
      article, quantite: q, prix_unitaire: prix, tarif, sous_total: Math.round(prix * q),
      conditionnement: cond, code_barre_scanne: codeScanne,
    };
  }

  recalculer(panier: LignePanier[], typeVente: TypeVente): LignePanier[] {
    return panier.map(l => this.ligne(l.article, l.quantite, typeVente, l.conditionnement, l.code_barre_scanne));
  }

  total(panier: LignePanier[]): number {
    return panier.reduce((s, l) => s + l.sous_total, 0);
  }

  async valider(panier: LignePanier[], typeVente: TypeVente, montantRecu: number): Promise<Ticket> {
    const user = this.auth.user();
    if (!user) throw new Error('Non connecté.');
    if (!panier.length) throw new Error('Le panier est vide.');

    // Articles et conditionnements relus dans le cache : le panier ne fait pas autorité
    const relus = panier.map(l => {
      const article = this.cache.getArticles().find(a => a.code_article === l.article.code_article);
      if (!article) throw new Error(`Article introuvable : ${l.article.nom}`);
      const condId = l.conditionnement?.id;
      let cond: Conditionnement | undefined;
      if (condId) {
        cond = this.cache.getConditionnements().find(c => c.id === condId);
        if (!cond || cond.statut === 'INACTIF' || cond.usage === 'ACHAT')
          throw new Error(`Conditionnement indisponible : ${l.conditionnement!.nom}`);
      }
      return { ...l, article, conditionnement: cond };
    });
    const frais = this.recalculer(relus, typeVente);

    const total = this.total(frais);
    if (!(montantRecu >= total)) throw new Error('Montant reçu insuffisant.');

    const id = `TK-${Date.now()}`;
    const ticket: Ticket = {
      id_ticket: id, date_heure: new Date().toISOString(), type_vente: typeVente,
      montant_total: total, montant_recu: montantRecu, monnaie_rendue: montantRecu - total,
      id_caissier: user.id, nom_caissier: user.nom,
    };
    const lignes: LigneVente[] = frais.map((l, i) => ({
      id_ligne: `${id}-${i + 1}`, id_ticket: id, code_article: l.article.code_article,
      nom_article: l.article.nom, quantite: l.quantite, prix_unitaire_applique: l.prix_unitaire,
      tarif_applique: l.tarif, sous_total: l.sous_total,
      conditionnement_id: l.conditionnement?.id || undefined,
      nom_conditionnement: l.conditionnement?.nom,
      facteur_conversion: +(l.conditionnement?.facteur_conversion ?? 1) || 1,
      quantite_stock: this.quantiteStock(l),
      code_barre_scanne: l.code_barre_scanne,
    }));
    await this.data.enregistrerVente(ticket, lignes);
    return ticket;
  }
    /** Annulation d'un ticket avec retour en stock : gérant et administrateur uniquement. */
  async annuler(ticket: Ticket, lignes: LigneVente[], motif: string) {
    const user = this.auth.user();
    if (!user || !this.auth.isGerant()) throw new Error('Action réservée au gérant ou à l’administrateur.');
    if (motif.trim().length < 3) throw new Error("Indiquez le motif de l'annulation (3 caractères minimum).");
    return this.data.annulerTicket(ticket, lignes, motif, user.id);
  }
}