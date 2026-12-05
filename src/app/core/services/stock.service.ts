// stock.service.ts — approvisionnement, fournisseurs, corrections, inventaire
import { Injectable, inject } from '@angular/core';
import { CacheService } from './cache.service';
import { DataService } from './data.service';
import { AuthService } from './auth.service';
import { Approvisionnement, Article, Conditionnement, Fournisseur, Inventaire, LigneInventaire } from '../models/supermarche.models';
import { UNITES } from '../models/referentiels.constants';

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

// Ligne d'un inventaire en cours de saisie (stock_compte vide tant que l'article n'est pas compté)
export interface LigneInventaireSaisie {
  code_article: string;
  stock_theorique: number;            // stock système au moment de la saisie du comptage
  stock_compte: number | null;
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

@Injectable({ providedIn: 'root' })
export class StockService {
  private cache = inject(CacheService);
  private data = inject(DataService);
  private auth = inject(AuthService);

  private exigerGerant() {
    if (!this.auth.isGerant()) throw new Error('Action réservée au gérant ou à l’administrateur.');
  }
  private exigerAdmin() {
    if (!this.auth.isAdmin()) throw new Error('Action réservée à l’administrateur.');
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
      quantite: s.quantite, quantite_initiale: round3(s.quantite * f),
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

  // ── Fournisseurs ───────────────────────────────────────────────
  private numeroFournisseur(): string {
    const num = Math.max(0, ...this.cache.getFournisseurs().map(f => +(f.id.split('-').pop() ?? 0) || 0)) + 1;
    return `FRN-${String(num).padStart(3, '0')}`;
  }

  creerFournisseur(nom: string, telephone?: string, adresse?: string): Fournisseur {
    this.exigerGerant();
    const n = nom.trim();
    if (!n) throw new Error('Le nom est requis.');
    if (this.cache.getFournisseurs().some(f => f.nom.toLowerCase() === n.toLowerCase())) throw new Error('Ce fournisseur existe déjà.');
    const f: Fournisseur = { id: this.numeroFournisseur(), nom: n, telephone, adresse };
    this.data.addFournisseur(f);
    return f;
  }

  async modifierFournisseur(f: Fournisseur): Promise<Fournisseur> {
    this.exigerGerant();
    const n = f.nom.trim();
    if (!n) throw new Error('Le nom est requis.');
    if (this.cache.getFournisseurs().some(x => x.id !== f.id && x.nom.toLowerCase() === n.toLowerCase()))
      throw new Error('Un autre fournisseur porte déjà ce nom.');
    const maj: Fournisseur = { ...f, nom: n };
    await this.data.updateFournisseur(maj);
    return maj;
  }

  // Un fournisseur utilisé dans un approvisionnement ne peut pas être supprimé (l'historique perdrait son nom)
  async supprimerFournisseur(id: string): Promise<void> {
    this.exigerAdmin();
    await this.data.chargerAppros();
    const n = this.cache.getAppros().filter(p => p.fournisseur_id === id).length;
    if (n > 0) throw new Error(`Suppression impossible : ce fournisseur apparaît dans ${n} approvisionnement(s).`);
    await this.data.deleteFournisseur(id);
  }

  // ── Correction de stock ────────────────────────────────────────
  async corriger(code: string, nouveauStock: number, motif: string): Promise<void> {
    this.exigerGerant();
    if (!motif.trim()) throw new Error('Le motif est requis.');
    const art = this.cache.getArticles().find(a => a.code_article === code);
    if (!art) throw new Error(`Article introuvable : ${code}`);
    const delta = round3(nouveauStock - +art.stock_actuel);
    if (delta === 0) return;
    await this.data.ajusterStock(code, delta, motif.trim(), this.auth.user()?.id ?? '', 'CORRECTION');
  }

  // ── Inventaire ─────────────────────────────────────────────────
  private decimalOk(a: Article): boolean {
    const t = UNITES.find(u => u.id === a.unite_stock_id)?.type;
    return t === 'POIDS' || t === 'VOLUME';
  }

  /**
   * Valide un inventaire. Pour chaque article compté : stock = stock courant + (compté − stock système saisi).
   * Les ventes faites entre la saisie du comptage et la validation ne sont donc pas écrasées.
   * Tout est contrôlé AVANT la première écriture ; l'inventaire est enregistré avant les corrections.
   */
  async validerInventaire(saisies: LigneInventaireSaisie[]): Promise<{ id: string; corrections: number }> {
    this.exigerGerant();
    const idUser = this.auth.user()?.id ?? '';
    const comptees = saisies.filter(l => l.stock_compte !== null && l.stock_compte !== undefined);
    if (!comptees.length) throw new Error('Aucun article compté.');

    const vus = new Set<string>();
    const lignes: LigneInventaire[] = [];
    for (const l of comptees) {
      const compte = +l.stock_compte!;
      const art = this.cache.getArticles().find(a => a.code_article === l.code_article);
      if (!art) throw new Error(`Article introuvable : ${l.code_article}`);
      if (vus.has(l.code_article)) throw new Error(`Article en double : ${art.nom}`);
      vus.add(l.code_article);
      if (!Number.isFinite(compte) || compte < 0) throw new Error(`Quantité invalide pour « ${art.nom} ».`);
      if (!this.decimalOk(art) && !Number.isInteger(compte)) throw new Error(`Quantité entière requise pour « ${art.nom} ».`);
      if (+art.stock_actuel + round3(compte - l.stock_theorique) < -1e-9)
        throw new Error(`Stock négatif impossible pour « ${art.nom} » : des ventes ont eu lieu depuis le comptage. Recomptez cet article.`);
      lignes.push({ code_article: l.code_article, stock_theorique: l.stock_theorique, stock_compte: compte });
    }

    const inv: Inventaire = { id: `INV-${Date.now()}`, date: new Date().toISOString(), statut: 'VALIDE', id_utilisateur: idUser, lignes };
    this.data.enregistrerInventaire(inv);      // lève une erreur si trop de lignes : rien n'a encore été modifié

    let corrections = 0;
    for (const l of lignes) {
      const ecart = round3(l.stock_compte - l.stock_theorique);
      if (ecart === 0) continue;
      try {
        await this.data.ajusterStock(l.code_article, ecart, 'INVENTAIRE', idUser, inv.id);
        corrections++;
      } catch (e: any) {
        throw Object.assign(new Error(
          `Inventaire ${inv.id} enregistré, mais les corrections de stock se sont arrêtées à l'article ${l.code_article} ` +
          `(${corrections} faite(s)) : ${e?.message ?? e}. Corrigez les articles restants manuellement.`), { enregistre: true });
      }
    }
    return { id: inv.id, corrections };
  }

  /** Inventaire d'un seul article : le stock devient la quantité comptée. Retourne l'écart. */
  async inventorierArticle(code: string, compte: number): Promise<number> {
    const art = this.cache.getArticles().find(a => a.code_article === code);
    if (!art) throw new Error(`Article introuvable : ${code}`);
    const theo = +art.stock_actuel;
    await this.validerInventaire([{ code_article: code, stock_theorique: theo, stock_compte: compte }]);
    return round3(compte - theo);
  }
}