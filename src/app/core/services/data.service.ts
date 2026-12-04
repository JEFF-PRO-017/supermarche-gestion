// data.service.ts — supermarché : seul point d'écriture vers Sheets
import { Injectable, inject } from '@angular/core';
import { CacheService } from './cache.service';
import { SheetsQueueServiceService } from './sheets-queue.service';
import { GoogleSheetsService } from './@google-sheets/google-sheets.service';
import {
  Article, AppUser, Ticket, LigneVente, MouvementStock,
  Conditionnement, Fournisseur, Approvisionnement, Inventaire
} from '../models/supermarche.models';
import { ADMIN_TEST } from './auth.service';
import { encodeLignes } from './lignes.codec';

export const SHEET = {
  articles: 'SM_ARTICLES',
  users: 'SM_USERS',
  conditionnements: 'SM_CONDITIONNEMENTS',
  fournisseurs: 'SM_FOURNISSEURS',
  appros: 'SM_APPROS',
  inventaires: 'SM_INVENTAIRES',
} as const;

export function sheetMonth(prefix: string, date = new Date()): string {
  return `${prefix}_${date.getFullYear()}_${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// Les nouvelles colonnes sont toujours ajoutées EN FIN de liste
export const H = {
  articles: ['code_article', 'nom', 'description', 'prix_achat', 'prix_detail', 'prix_grossiste', 'qte_min_grossiste', 'stock_actuel', 'stock_maximum', 'seuil_alerte', 'categorie_id', 'unite_stock_id', 'version_modele'],
  users: ['id', 'username', 'mot_de_passe', 'nom', 'role'],
  tickets: ['id_ticket', 'date_heure', 'type_vente', 'montant_total', 'montant_recu', 'monnaie_rendue', 'id_caissier', 'nom_caissier'],
  lignes: ['id_ligne', 'id_ticket', 'code_article', 'nom_article', 'quantite', 'prix_unitaire_applique', 'tarif_applique', 'sous_total', 'conditionnement_id', 'nom_conditionnement', 'facteur_conversion', 'quantite_stock', 'code_barre_scanne'],
  mouvements: ['id', 'code_article', 'type_mouvement', 'quantite', 'date', 'id_utilisateur', 'reference', 'motif'],
  conditionnements: ['id', 'code_article', 'nom', 'facteur_conversion', 'usage', 'statut', 'prix_achat', 'prix_detail', 'prix_grossiste', 'qte_min_grossiste'],
  fournisseurs: ['id', 'nom', 'telephone', 'adresse'],
  appros: ['id', 'date', 'reference', 'fournisseur_id', 'code_article', 'conditionnement_id', 'quantite', 'quantite_initiale', 'prix_achat_unitaire', 'montant_total', 'numero_lot', 'date_peremption', 'statut', 'id_utilisateur'],
  inventaires: ['id', 'date', 'statut', 'id_utilisateur', 'lignes'],
} as const;

const BLOC = 100;

@Injectable({ providedIn: 'root' })
export class DataService {

  constructor() {
    this.ensureSheets().then(async () => {
      await this.chargerUsers();
      await this.ensureAdminTest();
    });
  }

  private cache = inject(CacheService);
  private queue = inject(SheetsQueueServiceService);
  private sheets = inject(GoogleSheetsService);
  private approsCharges = false;

  // ── Démarrage ──────────────────────────────────────────────────
  async initAppData(): Promise<void> {
    await this.chargerArticles();
    await this.chargerConditionnements();
    await this.chargerFournisseurs();
    // Arrière-plan : l'interface est déjà disponible
    this.chargerMois(sheetMonth('SM_TICKETS'), H.tickets, l => this.cache.setTickets(l));
    this.chargerMois(sheetMonth('SM_LIGNES'), H.lignes, l => this.cache.setLignes(l));
    this.chargerMois(sheetMonth('SM_MOUVEMENTS'), H.mouvements,
      l => this.cache.setMouvements(l.map((m: any) => ({ ...m, quantite: +m.quantite }))));
  }

    private async chargerEnArrierePlan(feuille: string, headers: readonly string[], onBloc: (rows: any[][]) => void): Promise<void> {
    let debut = 2;
    while (true) {
      const lignes = await this.sheets.getRange(`${feuille}!A${debut}:Z${debut + BLOC - 1}`);
      if (!lignes?.length) break;
      onBloc(lignes);
      if (lignes.length < BLOC) break;
      debut += BLOC;
    }
  }

  private async chargerMois(feuille: string, headers: readonly string[], setter: (l: any[]) => void): Promise<void> {
    const tous: any[] = [];
    try {
      await this.chargerEnArrierePlan(feuille, headers, rows => {
        tous.push(...this.parse<any>(rows, headers));
        setter([...tous]);
      });
    } catch (e) { console.warn('Chargement impossible :', feuille, e); }
  }

  private async chargerArticles(): Promise<void> {
    let tous: Article[] = [];
    await this.chargerEnArrierePlan(SHEET.articles, H.articles, rows => tous.push(...this.parse<Article>(rows, H.articles)));
    this.cache.setArticles(tous.map(a => ({
      ...a,
      prix_achat: +a.prix_achat, prix_detail: +a.prix_detail, prix_grossiste: +a.prix_grossiste,
      qte_min_grossiste: +a.qte_min_grossiste, stock_actuel: +a.stock_actuel,
      seuil_alerte: +a.seuil_alerte, stock_maximum: +a.stock_maximum,
      version_modele: a.version_modele ? (+a.version_modele as 1 | 2) : undefined,
    })));
  }

  private async chargerConditionnements(): Promise<void> {
    const tous: Conditionnement[] = [];
    await this.chargerEnArrierePlan(SHEET.conditionnements, H.conditionnements, rows => tous.push(...this.parse<Conditionnement>(rows, H.conditionnements)));
    this.cache.setConditionnements(tous.map(c => ({
      ...c,
      facteur_conversion: +c.facteur_conversion || 1,
      prix_achat: +(c.prix_achat ?? 0), prix_detail: +(c.prix_detail ?? 0),
      prix_grossiste: +(c.prix_grossiste ?? 0), qte_min_grossiste: +(c.qte_min_grossiste ?? 1),
    })));
  }

  private async chargerFournisseurs(): Promise<void> {
    const tous: Fournisseur[] = [];
    await this.chargerEnArrierePlan(SHEET.fournisseurs, H.fournisseurs, rows => tous.push(...this.parse<Fournisseur>(rows, H.fournisseurs)));
    this.cache.setFournisseurs(tous);
  }

  private async chargerUsers(): Promise<void> {
    const tous: AppUser[] = [];
    await this.chargerEnArrierePlan(SHEET.users, H.users, rows => tous.push(...this.parse<AppUser>(rows, H.users)));
    this.cache.setUsers(tous);
  }

  async loadMonth(year: number, month: number): Promise<{ tickets: Ticket[]; lignes: LigneVente[]; mouvements: MouvementStock[] }> {
    const d = new Date(year, month - 1);
    const tickets: Ticket[] = [], lignes: LigneVente[] = [], mouvements: MouvementStock[] = [];
    await this.chargerEnArrierePlan(sheetMonth('SM_TICKETS', d), H.tickets, r => tickets.push(...this.parse<Ticket>(r, H.tickets)));
    await this.chargerEnArrierePlan(sheetMonth('SM_LIGNES', d), H.lignes, r => lignes.push(...this.parse<LigneVente>(r, H.lignes)));
    await this.chargerEnArrierePlan(sheetMonth('SM_MOUVEMENTS', d), H.mouvements, r => mouvements.push(...this.parse<MouvementStock>(r, H.mouvements)));
    return { tickets, lignes, mouvements };
  }

    // Lecture unique de SM_APPROS (à la première ouverture d'une fiche article)
  async chargerAppros(): Promise<void> {
    if (this.approsCharges) return;
    const tous: Approvisionnement[] = [];
    await this.chargerEnArrierePlan(SHEET.appros, H.appros, rows => tous.push(...this.parse<Approvisionnement>(rows, H.appros)));
    this.cache.mergeAppros(tous.map(p => ({
      ...p,
      quantite: +(p.quantite ?? 0), quantite_initiale: +(p.quantite_initiale ?? 0),
      prix_achat_unitaire: +(p.prix_achat_unitaire ?? 0), montant_total: +(p.montant_total ?? 0),
    })));
    this.approsCharges = true;
  }

  // Mouvements d'un mois passé (uniquement à la demande)
  async loadMouvementsMois(year: number, month: number): Promise<MouvementStock[]> {
    const res: MouvementStock[] = [];
    await this.chargerEnArrierePlan(sheetMonth('SM_MOUVEMENTS', new Date(year, month - 1)), H.mouvements,
      rows => res.push(...this.parse<MouvementStock>(rows, H.mouvements)));
    return res.map(m => ({ ...m, quantite: +m.quantite }));
  }
  // ── Articles ───────────────────────────────────────────────────
  async addArticle(a: Article): Promise<void> {
    this.cache.upsertArticle(a);
    this.queue.enqueue({ sheetName: SHEET.articles, rowData: this.toRow(a, H.articles) }, 'addRow');
  }

  async updateArticle(a: Article): Promise<void> {
    // fusion : un formulaire qui ignore les nouveaux champs ne les efface pas
    a = { ...this.cache.getArticles().find(x => x.code_article === a.code_article), ...a };
    this.cache.upsertArticle(a);
    const row = await this.sheets.findRowById(SHEET.articles, a.code_article);
    if (row === -1) return this.addArticle(a);
    this.queue.enqueue({ sheetName: SHEET.articles, row, col: 1, values: this.toRow(a, H.articles) }, 'updateRow');
  }

  async deleteArticle(code: string): Promise<void> {
    this.cache.removeArticle(code);
    const row = await this.sheets.findRowById(SHEET.articles, code);
    if (row === -1) return;
    this.queue.enqueue({ sheetName: SHEET.articles, rowIndex: row - 1 }, 'deleteRow');
  }

  creerArticle(a: Article, conds: Conditionnement[], idUser: string, appro?: Approvisionnement): void {
    this.cache.upsertArticle(a);
    this.queue.enqueue({ sheetName: SHEET.articles, rowData: this.toRow(a, H.articles) }, 'addRow');
    this.saveConditionnements(conds);
    if (appro) this.enregistrerAppro(appro);
  }

  async modifierArticle(a: Article, conds: Conditionnement[]): Promise<void> {
    await this.updateArticle(a);
    this.saveConditionnements(conds);
  }

  // ── Conditionnements ───────────────────────────────────────────
  saveConditionnements(list: Conditionnement[]): void {
    for (const c of list) {
      const existe = this.cache.getConditionnements().some(x => x.id === c.id);
      this.cache.upsertConditionnement(c);
      const rowData = this.toRow(c, H.conditionnements);
      if (!existe) {
        this.queue.enqueue({ sheetName: SHEET.conditionnements, rowData }, 'addRow');
        continue;
      }
      this.sheets.findRowById(SHEET.conditionnements, c.id).then(row => {
        if (row === -1) this.queue.enqueue({ sheetName: SHEET.conditionnements, rowData }, 'addRow');
        else this.queue.enqueue({ sheetName: SHEET.conditionnements, row, col: 1, values: rowData }, 'updateRow');
      });
    }
  }

  // ── Fournisseurs ───────────────────────────────────────────────
  addFournisseur(f: Fournisseur): void {
    this.cache.upsertFournisseur(f);
    this.queue.enqueue({ sheetName: SHEET.fournisseurs, rowData: this.toRow(f, H.fournisseurs) }, 'addRow');
  }

  // ── Stock ──────────────────────────────────────────────────────
  async reapprovisionner(code: string, qte: number, idUser: string): Promise<void> {
    const article = this.cache.getArticles().find(a => a.code_article === code);
    if (!article) return;
    await this.updateArticle({ ...article, stock_actuel: +article.stock_actuel + qte });
    this.addMouvement({ id: `MV-${Date.now()}`, code_article: code, type_mouvement: 'ENTREE', quantite: qte, date: new Date().toISOString(), id_utilisateur: idUser, reference: 'REAPPRO' });
  }

  async approvisionner(appro: Approvisionnement): Promise<void> {
    const art = this.cache.getArticles().find(a => a.code_article === appro.code_article);
    if (!art) throw new Error(`Article introuvable : ${appro.code_article}`);
    await this.updateArticle({
      ...art,
      stock_actuel: +art.stock_actuel + appro.quantite_initiale,
      prix_achat: appro.prix_achat_unitaire ?? art.prix_achat,
    });
    this.enregistrerAppro(appro);
  }

  // delta positif ou négatif, toujours en unité de stock
  async ajusterStock(code: string, delta: number, motif: string, idUser: string, reference: string): Promise<void> {
    const art = this.cache.getArticles().find(a => a.code_article === code);
    if (!art) throw new Error(`Article introuvable : ${code}`);
    const nouveau = +art.stock_actuel + delta;
    if (nouveau < 0) throw new Error(`Stock négatif impossible : ${art.nom}`);
    await this.updateArticle({ ...art, stock_actuel: nouveau });
    this.addMouvement({
      id: `MV-${Date.now()}-${code}`, code_article: code, type_mouvement: 'CORRECTION',
      quantite: delta, date: new Date().toISOString(), id_utilisateur: idUser, reference, motif,
    });
  }

  enregistrerInventaire(inv: Inventaire): void {
    const ligne = {
      ...inv,
      lignes: encodeLignes(inv.lignes.map(l => ({ code: l.code_article, theo: l.stock_theorique, compte: l.stock_compte }))),
    };
    this.queue.enqueue({ sheetName: SHEET.inventaires, rowData: this.toRow(ligne, H.inventaires) }, 'addRow');
  }

  private enregistrerAppro(p: Approvisionnement): void {
    this.cache.addAppro(p);
    this.queue.enqueue({ sheetName: SHEET.appros, rowData: this.toRow(p, H.appros) }, 'addRow');
    this.addMouvement({
      id: `MV-${Date.now()}-${p.code_article}`, code_article: p.code_article, type_mouvement: 'ENTREE',
      quantite: p.quantite_initiale, date: p.date, id_utilisateur: p.id_utilisateur ?? '', reference: p.id,
    });
  }

  // ── Ventes ─────────────────────────────────────────────────────
  addLignes(l: LigneVente): void {
    this.cache.addLignes([l]);
    this.queue.enqueue({ sheetName: sheetMonth('SM_LIGNES'), rowData: this.toRow(l, H.lignes) }, 'addRow');
  }
  addTicket(t: Ticket): void {
    this.cache.addTicket(t);
    this.queue.enqueue({ sheetName: sheetMonth('SM_TICKETS'), rowData: this.toRow(t, H.tickets) }, 'addRow');
  }

  // quantite_stock (nouvelles ventes) sinon quantite (anciennes ventes, facteur 1)
  async enregistrerVente(ticket: Ticket, lignes: LigneVente[]): Promise<void> {
    // 1. Validation complète avant toute écriture
    const sortie = new Map<string, number>();
    for (const l of lignes) {
      if (!this.cache.getArticles().some(a => a.code_article === l.code_article))
        throw new Error(`Article introuvable : ${l.code_article}`);
      const q = +(l.quantite_stock ?? l.quantite);
      if (!(q > 0)) throw new Error(`Quantité invalide : ${l.code_article}`);
      sortie.set(l.code_article, (sortie.get(l.code_article) ?? 0) + q);
    }
    for (const [code, q] of sortie) {
      const art = this.cache.getArticles().find(a => a.code_article === code)!;
      if (+art.stock_actuel < q) throw new Error(`Stock insuffisant : ${art.nom} (${art.stock_actuel} disponible)`);
    }

    // 2. Commit : un seul décrément par article, même s'il est sur plusieurs lignes
    this.addTicket(ticket);
    lignes.forEach(l => this.addLignes(l));
    await Promise.all([...sortie].map(([code, q]) => {
      const art = this.cache.getArticles().find(a => a.code_article === code)!;
      return this.updateArticle({ ...art, stock_actuel: +art.stock_actuel - q });
    }));
    lignes.forEach((l, i) => this.addMouvement({
      id: `MV-${Date.now()}-${i}-${l.code_article}`, code_article: l.code_article,
      type_mouvement: 'SORTIE_VENTE', quantite: +(l.quantite_stock ?? l.quantite),
      date: ticket.date_heure, id_utilisateur: ticket.id_caissier, reference: ticket.id_ticket,
    }));
  }

  // ── Users ──────────────────────────────────────────────────────
  addUser(u: AppUser): void {
    this.cache.upsertUser(u);
    this.queue.enqueue({ sheetName: SHEET.users, rowData: this.toRow(u, H.users) }, 'addRow');
  }
  updateUser(u: AppUser): void {
    this.cache.upsertUser(u);
    this.sheets.findRowById(SHEET.users, u.id).then(row => {
      if (row === -1) return this.addUser(u);
      this.queue.enqueue({ sheetName: SHEET.users, row, col: 1, values: this.toRow(u, H.users) }, 'updateRow');
    });
  }
  deleteUser(id: string): void {
    this.cache.removeUser(id);
    this.sheets.findRowById(SHEET.users, id).then(row => {
      if (row === -1) return;
      this.queue.enqueue({ sheetName: SHEET.users, rowIndex: row - 1 }, 'deleteRow');
    });
  }
  getUsers(): AppUser[] { return this.cache.getUsers(); }

  // ── Helpers privés ─────────────────────────────────────────────
  private async ensureAdminTest(): Promise<void> {
    if (this.cache.getUsers().length > 0) return;
    this.cache.upsertUser(ADMIN_TEST);
    this.queue.enqueue({ sheetName: SHEET.users, rowData: this.toRow(ADMIN_TEST, H.users) }, 'addRow');
  }

  private addMouvement(m: MouvementStock): void {
    this.cache.addMouvement(m);
    this.queue.enqueue({ sheetName: sheetMonth('SM_MOUVEMENTS'), rowData: this.toRow(m, H.mouvements) }, 'addRow');
  }

  private toRow(obj: any, headers: readonly string[]): any[] {
    return headers.map(k => obj[k] ?? '');
  }

  private parse<T>(rows: any[][], headers: readonly string[]): T[] {
    if (!rows?.length) return [];
    return rows.filter(r => r.length && r[0]).map(row => {
      const obj: any = {};
      headers.forEach((h, i) => { obj[h] = row[i] ?? ''; });
      return obj as T;
    });
  }

  async ensureSheets(): Promise<void> {
    await Promise.all([
      this.sheets.createSheet({ sheetName: SHEET.articles, headers: [...H.articles] }),
      this.sheets.createSheet({ sheetName: SHEET.users, headers: [...H.users] }),
      this.sheets.createSheet({ sheetName: SHEET.conditionnements, headers: [...H.conditionnements] }),
      this.sheets.createSheet({ sheetName: SHEET.fournisseurs, headers: [...H.fournisseurs] }),
      this.sheets.createSheet({ sheetName: SHEET.appros, headers: [...H.appros] }),
      this.sheets.createSheet({ sheetName: SHEET.inventaires, headers: [...H.inventaires] }),
      this.sheets.createSheet({ sheetName: sheetMonth('SM_TICKETS'), headers: [...H.tickets] }),
      this.sheets.createSheet({ sheetName: sheetMonth('SM_LIGNES'), headers: [...H.lignes] }),
      this.sheets.createSheet({ sheetName: sheetMonth('SM_MOUVEMENTS'), headers: [...H.mouvements] }),
    ]);
  }

  invalidateCache(): void {
    this.cache.invalidateAll();
    this.approsCharges = false;
  }
}