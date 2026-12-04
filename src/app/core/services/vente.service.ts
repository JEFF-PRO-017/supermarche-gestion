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

  ligne(article: Article, quantite: number, typeVente: TypeVente, cond?: Conditionnement): LignePanier {
    const { prix, tarif } = this.prix.calculer(article, quantite, typeVente, cond);
    return { article, quantite, prix_unitaire: prix, tarif, sous_total: Math.round(prix * quantite), conditionnement: cond };
  }

  recalculer(panier: LignePanier[], typeVente: TypeVente): LignePanier[] {
    return panier.map(l => this.ligne(l.article, l.quantite, typeVente, l.conditionnement));
  }

  total(panier: LignePanier[]): number {
    return panier.reduce((s, l) => s + l.sous_total, 0);
  }

  private nouvelId(): string {
    const d = new Date();
    const pref = `TK-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-`;
    const n = this.cache.getTickets().filter(t => t.id_ticket.startsWith(pref)).length + 1;
    return pref + String(n).padStart(3, '0');
  }

  async valider(panier: LignePanier[], typeVente: TypeVente, montantRecu: number): Promise<Ticket> {
    const user = this.auth.user();
    if (!user) throw new Error('Non connecté.');
    if (!panier.length) throw new Error('Le panier est vide.');

    // Les articles sont relus dans le cache : le panier ne fait pas autorité
    const frais = this.recalculer(
      panier.map(l => ({ ...l, article: this.cache.getArticles().find(a => a.code_article === l.article.code_article) ?? l.article })),
      typeVente);
    const total = this.total(frais);
    if (!(montantRecu >= total)) throw new Error('Montant reçu insuffisant.');

    const id = this.nouvelId();
    const ticket: Ticket = {
      id_ticket: id, date_heure: new Date().toISOString(), type_vente: typeVente,
      montant_total: total, montant_recu: montantRecu, monnaie_rendue: montantRecu - total,
      id_caissier: user.id, nom_caissier: user.nom,
    };
    const lignes: LigneVente[] = frais.map((l, i) => {
      const f = l.conditionnement?.facteur_conversion ?? 1;
      return {
        id_ligne: `${id}-${i + 1}`, id_ticket: id, code_article: l.article.code_article,
        nom_article: l.article.nom, quantite: l.quantite, prix_unitaire_applique: l.prix_unitaire,
        tarif_applique: l.tarif, sous_total: l.sous_total,
        conditionnement_id: l.conditionnement?.id, nom_conditionnement: l.conditionnement?.nom,
        facteur_conversion: f, quantite_stock: l.quantite * f,
      };
    });
    await this.data.enregistrerVente(ticket, lignes);
    return ticket;
  }
}