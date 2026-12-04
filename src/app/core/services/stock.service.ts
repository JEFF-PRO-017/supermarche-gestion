// stock.service.ts — approvisionnement, fournisseurs, corrections, inventaire
import { Injectable, inject } from '@angular/core';
import { CacheService } from './cache.service';
import { DataService } from './data.service';
import { AuthService } from './auth.service';
import { Approvisionnement, Conditionnement, Fournisseur, Inventaire } from '../models/supermarche.models';

export interface SaisieAppro {
  code_article: string;
  conditionnement: Conditionnement;   // conditionnement reçu
  quantite: number;                   // en nb de conditionnements
  prix_achat_cond: number;            // prix d'un conditionnement
  fournisseur_id?: string;
  reference?: string;
  numero_lot?: string;
  date_peremption?: string;
}

@Injectable({ providedIn: 'root' })
export class StockService {
  private cache = inject(CacheService);
  private data = inject(DataService);
  private auth = inject(AuthService);

  private exigerGerant() {
    if (!this.auth.isGerant()) throw new Error('Action réservée au gérant ou à l’administrateur.');
  }

  // ── Approvisionnement ──────────────────────────────────────────
  construireAppro(s: SaisieAppro): Approvisionnement {
    const f = s.conditionnement?.facteur_conversion;
    if (!(s.quantite > 0)) throw new Error('Indiquez la quantité reçue.');
    if (!(f > 0)) throw new Error('Conditionnement invalide.');
    if (!(s.prix_achat_cond > 0)) throw new Error("Indiquez le prix d'achat.");
    if (s.conditionnement.usage === 'VENTE') throw new Error('Ce conditionnement est réservé à la vente.');
    return {
      id: `APP-${Date.now()}`, date: new Date().toISOString(),
      reference: s.reference || undefined, fournisseur_id: s.fournisseur_id || undefined,
      code_article: s.code_article, conditionnement_id: s.conditionnement.id,
      quantite: s.quantite, quantite_initiale: s.quantite * f,
      prix_achat_unitaire: Math.round((s.prix_achat_cond / f) * 100) / 100,
      montant_total: Math.round(s.quantite * s.prix_achat_cond),
      numero_lot: s.numero_lot || undefined, date_peremption: s.date_peremption || undefined,
      statut: 'VALIDE', id_utilisateur: this.auth.user()?.id ?? '',
    };
  }

  async approvisionner(s: SaisieAppro): Promise<Approvisionnement> {
    this.exigerGerant();
    const appro = this.construireAppro(s);
    await this.data.approvisionner(appro);
    return appro;
  }

  // ── Fournisseurs (utilisé par le modal réutilisable) ───────────
  creerFournisseur(nom: string, telephone?: string, adresse?: string): Fournisseur {
    this.exigerGerant();
    const n = nom.trim();
    if (!n) throw new Error('Le nom est requis.');
    const liste = this.cache.getFournisseurs();
    if (liste.some(f => f.nom.toLowerCase() === n.toLowerCase())) throw new Error('Ce fournisseur existe déjà.');
    const num = Math.max(0, ...liste.map(f => +(f.id.split('-').pop() ?? 0) || 0)) + 1;
    const f: Fournisseur = { id: `FRN-${String(num).padStart(3, '0')}`, nom: n, telephone, adresse };
    this.data.addFournisseur(f);
    return f;
  }

  // ── Correction de stock ────────────────────────────────────────
  async corriger(code: string, nouveauStock: number, motif: string): Promise<void> {
    this.exigerGerant();
    if (!motif.trim()) throw new Error('Le motif est requis.');
    const art = this.cache.getArticles().find(a => a.code_article === code);
    if (!art) throw new Error(`Article introuvable : ${code}`);
    const delta = nouveauStock - +art.stock_actuel;
    if (delta === 0) return;
    await this.data.ajusterStock(code, delta, motif.trim(), this.auth.user()?.id ?? '', 'CORRECTION');
  }

  // ── Inventaire ─────────────────────────────────────────────────
  ouvrirInventaire(): Inventaire {
    this.exigerGerant();
    return {
      id: `INV-${Date.now()}`, date: new Date().toISOString(), statut: 'EN_COURS',
      id_utilisateur: this.auth.user()?.id ?? '',
      lignes: this.cache.getArticles().map(a => ({
        code_article: a.code_article, stock_theorique: +a.stock_actuel, stock_compte: +a.stock_actuel,
      })),
    };
  }

  // L'écart (compté − théorique) est appliqué au stock COURANT : les ventes faites pendant le comptage ne sont pas écrasées.
  async validerInventaire(inv: Inventaire): Promise<number> {
    this.exigerGerant();
    if (inv.statut === 'VALIDE') throw new Error('Inventaire déjà validé.');
    const idUser = this.auth.user()?.id ?? '';
    let corrections = 0;
    for (const l of inv.lignes) {
      const ecart = l.stock_compte - l.stock_theorique;
      if (ecart === 0) continue;
      await this.data.ajusterStock(l.code_article, ecart, 'INVENTAIRE', idUser, inv.id);
      corrections++;
    }
    this.data.enregistrerInventaire({ ...inv, statut: 'VALIDE' });
    return corrections;
  }
}