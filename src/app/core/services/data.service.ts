// data.service.ts — supermarché : seul point d'écriture vers Sheets
import { Injectable, Injector, inject } from '@angular/core';
import { CacheService } from './cache.service';
import { SheetsQueueServiceService } from './sheets-queue.service';
import { GoogleSheetsService } from './@google-sheets/google-sheets.service';
import {
  Article, AppUser, Ticket, LigneVente, MouvementStock, Conditionnement, Fournisseur,
  Approvisionnement, Inventaire, StatutInventaire, AuditEntry, ActionAudit,
  Annulation
} from '../models/supermarche.models';
import { ADMIN_TEST, AuthService } from './auth.service';
import { decodeLignes, encodeLignes } from './lignes.codec';

export const SHEET = {
  articles: 'SM_ARTICLES',
  users: 'SM_USERS',
  conditionnements: 'SM_CONDITIONNEMENTS',
  fournisseurs: 'SM_FOURNISSEURS',
  appros: 'SM_APPROS',
  inventaires: 'SM_INVENTAIRES',
  annulations: 'SM_ANNULATIONS',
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
  audit: ['id', 'date', 'id_utilisateur', 'action', 'entite', 'cle', 'detail'],
  annulations: ['id', 'date', 'id_ticket', 'id_utilisateur', 'motif', 'montant'],
} as const;

const BLOC = 100;
type Partie = 'tickets' | 'lignes' | 'mouvements';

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
  private injector = inject(Injector);          // AuthService récupéré à l'usage (évite une dépendance circulaire)

  private approsCharges = false;
  private inventairesCharges = false;
  private moisAssure = sheetMonth('X');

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
    this.chargerAnnulations().catch(e => console.warn('Annulations :', e));
  }

  private async chargerMois(feuille: string, headers: readonly string[], setter: (l: any[]) => void): Promise<void> {
    const tous: any[] = [];
    try {
      await this.chargerEnArrierePlan(feuille, headers, rows => {
        tous.push(...this.parse<any>(rows, headers));
        setter([...tous]);                       // les blocs s'additionnent
      });
    } catch (e) { console.warn('Chargement impossible :', feuille, e); }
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

  private async chargerArticles(): Promise<void> {
    const tous: Article[] = [];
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

  async chargerUsers(): Promise<AppUser[]> {
    const tous: AppUser[] = [];
    await this.chargerEnArrierePlan(SHEET.users, H.users, rows => tous.push(...this.parse<AppUser>(rows, H.users)));
    this.cache.setUsers(tous);
    return tous;
  }
  private annulationsEnCours = new Set<string>();

  private async chargerAnnulations(): Promise<void> {
    const tous: Annulation[] = [];
    await this.chargerEnArrierePlan(SHEET.annulations, H.annulations, rows => tous.push(...this.parse<Annulation>(rows, H.annulations)));
    this.cache.mergeAnnulations(tous.map(a => ({ ...a, montant: +a.montant || 0 })));
  }

  /**
   * Annule un ticket : l'annulation est consignée (ticket et lignes ne sont jamais modifiés), puis les
   * quantités vendues retournent en stock (un mouvement CORRECTION par article, référence = n° du ticket).
   * L'annulation est enregistrée AVANT les retours : un ticket ne peut jamais être annulé deux fois.
   */
  async annulerTicket(ticket: Ticket, lignes: LigneVente[], motif: string, idUser: string):
    Promise<{ annulation: Annulation; retours: number; echecs: string[] }> {
    const id = ticket.id_ticket;
    if (this.cache.estAnnule(id)) throw new Error('Ce ticket est déjà annulé.');
    if (this.annulationsEnCours.has(id)) throw new Error('Annulation déjà en cours pour ce ticket.');
    if (!lignes.length || lignes.some(l => l.id_ticket !== id))
      throw new Error('Lignes du ticket introuvables : annulation impossible.');
    const somme = lignes.reduce((s, l) => s + (+l.sous_total || 0), 0);
    if (Math.abs(somme - (+ticket.montant_total || 0)) > 1)
      throw new Error('Les lignes du ticket sont incomplètes (chargement en cours ?). Rechargez la page puis réessayez.');

    this.annulationsEnCours.add(id);
    try {
      // Vérification auprès du registre central (annulation faite depuis un autre appareil)
      let deja: number;
      try { deja = await this.sheets.findRowByValue(SHEET.annulations, 3, id); }
      catch { throw new Error('Connexion requise pour annuler un ticket (vérification impossible).'); }
      if (deja !== -1) throw new Error('Ce ticket a déjà été annulé depuis un autre appareil. Rechargez la page.');

      // Quantités à retourner, cumulées par article, en unités de stock
      const retour = new Map<string, number>();
      for (const l of lignes) {
        const q = +(l.quantite_stock as any) || +l.quantite || 0;
        retour.set(l.code_article, Math.round(((retour.get(l.code_article) ?? 0) + q) * 1000) / 1000);
      }

      const annulation: Annulation = {
        id: `AN-${Date.now()}`, date: new Date().toISOString(), id_ticket: id,
        id_utilisateur: idUser, motif: motif.trim().slice(0, 120), montant: +ticket.montant_total || 0,
      };
      this.cache.addAnnulation(annulation);
      this.queue.enqueue({ sheetName: SHEET.annulations, rowData: this.toRow(annulation, H.annulations) }, 'addRow');

      const libelle = `Annulation ticket ${id}${annulation.motif ? ' — ' + annulation.motif : ''}`.slice(0, 200);
      const echecs: string[] = [];
      let retours = 0;
      for (const [code, q] of retour) {
        if (!(q > 0)) continue;
        try {
          await this.ajusterStock(code, q, libelle, idUser, id);
          retours++;
        } catch {
          echecs.push(`${this.cache.getArticles().find(a => a.code_article === code)?.nom ?? code} (${q})`);
        }
      }
      return { annulation, retours, echecs };
    } finally {
      this.annulationsEnCours.delete(id);
    }
  }

  // ── Lectures à la demande (une seule fois par session) ─────────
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

  async chargerInventaires(): Promise<void> {
    if (this.inventairesCharges) return;
    const tous: any[] = [];
    await this.chargerEnArrierePlan(SHEET.inventaires, H.inventaires, rows => tous.push(...this.parse<any>(rows, H.inventaires)));
    this.cache.mergeInventaires(tous.map(r => ({
      id: r.id, date: r.date, statut: (r.statut || 'VALIDE') as StatutInventaire, id_utilisateur: r.id_utilisateur,
      lignes: decodeLignes(r.lignes).map(l => ({
        code_article: l['code'], stock_theorique: +l['theo'] || 0, stock_compte: +l['compte'] || 0,
      })),
    })));
    this.inventairesCharges = true;
  }

  // Un mois précis (historique) ; `parts` limite les feuilles lues
  async loadMonth(year: number, month: number, parts: Partie[] = ['tickets', 'lignes', 'mouvements']):
    Promise<{ tickets: Ticket[]; lignes: LigneVente[]; mouvements: MouvementStock[] }> {
    const d = new Date(year, month - 1);
    const tickets: Ticket[] = [], lignes: LigneVente[] = [], mouvements: MouvementStock[] = [];
    if (parts.includes('tickets')) await this.chargerEnArrierePlan(sheetMonth('SM_TICKETS', d), H.tickets, r => tickets.push(...this.parse<Ticket>(r, H.tickets)));
    if (parts.includes('lignes')) await this.chargerEnArrierePlan(sheetMonth('SM_LIGNES', d), H.lignes, r => lignes.push(...this.parse<LigneVente>(r, H.lignes)));
    if (parts.includes('mouvements')) await this.chargerEnArrierePlan(sheetMonth('SM_MOUVEMENTS', d), H.mouvements, r => mouvements.push(...this.parse<MouvementStock>(r, H.mouvements)));
    return { tickets, lignes, mouvements };
  }

  async loadMouvementsMois(year: number, month: number): Promise<MouvementStock[]> {
    const res: MouvementStock[] = [];
    await this.chargerEnArrierePlan(sheetMonth('SM_MOUVEMENTS', new Date(year, month - 1)), H.mouvements,
      rows => res.push(...this.parse<MouvementStock>(rows, H.mouvements)));
    return res.map(m => ({ ...m, quantite: +m.quantite }));
  }

  async loadAuditMois(year: number, month: number): Promise<AuditEntry[]> {
    const res: AuditEntry[] = [];
    await this.chargerEnArrierePlan(sheetMonth('SM_AUDIT', new Date(year, month - 1)), H.audit,
      rows => res.push(...this.parse<AuditEntry>(rows, H.audit)));
    return res;
  }

  // ── Audit ──────────────────────────────────────────────────────
  // Journal des actions qui ne laissent pas de trace ailleurs (ventes, appros, inventaires et
  // corrections sont déjà tracés par leur propre enregistrement, avec l'utilisateur).
  journaliser(action: ActionAudit, entite: string, cle = '', detail = '', idUser?: string): void {
    const id_utilisateur = idUser ?? this.injector.get(AuthService).user()?.id ?? '';
    if (!id_utilisateur) return;
    const e: AuditEntry = {
      id: `AU-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: new Date().toISOString(), id_utilisateur, action, entite, cle, detail: detail.slice(0, 200),
    };
    this.garantirMois();
    this.cache.addAudit(e);
    this.queue.enqueue({ sheetName: sheetMonth('SM_AUDIT'), rowData: this.toRow(e, H.audit) }, 'addRow');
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
    const nom = this.cache.getArticles().find(a => a.code_article === code)?.nom ?? '';
    this.cache.removeArticle(code);
    const row = await this.sheets.findRowById(SHEET.articles, code);
    if (row !== -1) this.queue.enqueue({ sheetName: SHEET.articles, rowIndex: row - 1 }, 'deleteRow');
    this.journaliser('ARTICLE_SUPPRIME', 'ARTICLE', code, nom);
  }

  creerArticle(a: Article, conds: Conditionnement[], idUser: string, appro?: Approvisionnement): void {
    this.cache.upsertArticle(a);
    this.queue.enqueue({ sheetName: SHEET.articles, rowData: this.toRow(a, H.articles) }, 'addRow');
    this.saveConditionnements(conds);
    if (appro) this.enregistrerAppro(appro);
    this.journaliser('ARTICLE_CREE', 'ARTICLE', a.code_article, a.nom, idUser || undefined);
  }

  async modifierArticle(a: Article, conds: Conditionnement[]): Promise<void> {
    await this.updateArticle(a);
    this.saveConditionnements(conds);
    this.journaliser('ARTICLE_MODIFIE', 'ARTICLE', a.code_article, a.nom);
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
    this.journaliser('FOURNISSEUR_CREE', 'FOURNISSEUR', f.id, f.nom);
  }

  // Lecture réseau d'abord, puis modification : en cas d'erreur réseau, rien n'est modifié
  async updateFournisseur(f: Fournisseur): Promise<void> {
    const row = await this.sheets.findRowById(SHEET.fournisseurs, f.id);
    this.cache.upsertFournisseur(f);
    const rowData = this.toRow(f, H.fournisseurs);
    if (row === -1) this.queue.enqueue({ sheetName: SHEET.fournisseurs, rowData }, 'addRow');
    else this.queue.enqueue({ sheetName: SHEET.fournisseurs, row, col: 1, values: rowData }, 'updateRow');
    this.journaliser('FOURNISSEUR_MODIFIE', 'FOURNISSEUR', f.id, f.nom);
  }

  async deleteFournisseur(id: string): Promise<void> {
    const nom = this.cache.getFournisseurs().find(f => f.id === id)?.nom ?? '';
    const row = await this.sheets.findRowById(SHEET.fournisseurs, id);
    this.cache.removeFournisseur(id);
    if (row !== -1) this.queue.enqueue({ sheetName: SHEET.fournisseurs, rowIndex: row - 1 }, 'deleteRow');
    this.journaliser('FOURNISSEUR_SUPPRIME', 'FOURNISSEUR', id, nom);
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
    const nouveau = Math.round((+art.stock_actuel + delta) * 1000) / 1000;
    if (nouveau < 0) throw new Error(`Stock négatif impossible : ${art.nom}`);
    await this.updateArticle({ ...art, stock_actuel: nouveau });
    this.addMouvement({
      id: `MV-${Date.now()}-${code}`, code_article: code, type_mouvement: 'CORRECTION',
      quantite: delta, date: new Date().toISOString(), id_utilisateur: idUser, reference, motif,
    });
  }

  // L'encodage est fait AVANT toute écriture : trop de lignes = erreur sans aucune modification
  enregistrerInventaire(inv: Inventaire): void {
    const lignes = encodeLignes(inv.lignes.map(l => ({ code: l.code_article, theo: l.stock_theorique, compte: l.stock_compte })));
    this.garantirMois();
    this.cache.addInventaire(inv);
    this.queue.enqueue({ sheetName: SHEET.inventaires, rowData: this.toRow({ ...inv, lignes }, H.inventaires) }, 'addRow');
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
    this.garantirMois();
    this.cache.addLignes([l]);
    this.queue.enqueue({ sheetName: sheetMonth('SM_LIGNES'), rowData: this.toRow(l, H.lignes) }, 'addRow');
  }
  addTicket(t: Ticket): void {
    this.garantirMois();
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
      if (+art.stock_actuel + 1e-9 < q) throw new Error(`Stock insuffisant : ${art.nom} (${art.stock_actuel} disponible)`);
    }

    // Nouveau mois : les feuilles doivent exister avant l'envoi (sans bloquer une vente hors-ligne)
    await this.assurerMois().catch(() => { /* réessayé à la prochaine écriture */ });

    // 2. Commit : un seul décrément par article, même s'il est sur plusieurs lignes
    this.addTicket(ticket);
    lignes.forEach(l => this.addLignes(l));
    await Promise.all([...sortie].map(([code, q]) => {
      const art = this.cache.getArticles().find(a => a.code_article === code)!;
      return this.updateArticle({ ...art, stock_actuel: Math.max(0, Math.round((+art.stock_actuel - q) * 1000) / 1000) });
    }));
    lignes.forEach((l, i) => this.addMouvement({
      id: `MV-${Date.now()}-${i}-${l.code_article}`, code_article: l.code_article,
      type_mouvement: 'SORTIE_VENTE', quantite: +(l.quantite_stock ?? l.quantite),
      date: ticket.date_heure, id_utilisateur: ticket.id_caissier, reference: ticket.id_ticket,
    }));
  }

  // ── Utilisateurs ───────────────────────────────────────────────
  addUser(u: AppUser): void {
    this.ecrireUser(u);
    this.journaliser('UTILISATEUR_CREE', 'UTILISATEUR', u.id, `${u.nom} (${u.role})`);
  }
  updateUser(u: AppUser): void {
    this.cache.upsertUser(u);
    this.sheets.findRowById(SHEET.users, u.id).then(row => {
      if (row === -1) return this.ecrireUser(u);
      this.queue.enqueue({ sheetName: SHEET.users, row, col: 1, values: this.toRow(u, H.users) }, 'updateRow');
    });
    this.journaliser('UTILISATEUR_MODIFIE', 'UTILISATEUR', u.id, `${u.nom} (${u.role})`);
  }
  deleteUser(id: string): void {
    const nom = this.cache.getUsers().find(u => u.id === id)?.nom ?? '';
    this.cache.removeUser(id);
    this.sheets.findRowById(SHEET.users, id).then(row => {
      if (row === -1) return;
      this.queue.enqueue({ sheetName: SHEET.users, rowIndex: row - 1 }, 'deleteRow');
    });
    this.journaliser('UTILISATEUR_SUPPRIME', 'UTILISATEUR', id, nom);
  }
  getUsers(): AppUser[] { return this.cache.getUsers(); }

  private ecrireUser(u: AppUser): void {
    this.cache.upsertUser(u);
    this.queue.enqueue({ sheetName: SHEET.users, rowData: this.toRow(u, H.users) }, 'addRow');
  }

  // ── Helpers privés ─────────────────────────────────────────────
  private async ensureAdminTest(): Promise<void> {
    if (this.cache.getUsers().length > 0) return;
    this.cache.upsertUser(ADMIN_TEST);
    this.queue.enqueue({ sheetName: SHEET.users, rowData: this.toRow(ADMIN_TEST, H.users) }, 'addRow');
  }

  private addMouvement(m: MouvementStock): void {
    this.garantirMois();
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

  // Feuilles du mois : créées au démarrage, puis à la première écriture d'un nouveau mois
  private creerFeuillesMois(): Promise<unknown> {
    return Promise.all([
      this.sheets.createSheet({ sheetName: sheetMonth('SM_TICKETS'), headers: [...H.tickets] }),
      this.sheets.createSheet({ sheetName: sheetMonth('SM_LIGNES'), headers: [...H.lignes] }),
      this.sheets.createSheet({ sheetName: sheetMonth('SM_MOUVEMENTS'), headers: [...H.mouvements] }),
      this.sheets.createSheet({ sheetName: sheetMonth('SM_AUDIT'), headers: [...H.audit] }),
    ]);
  }

  private async assurerMois(): Promise<void> {
    const m = sheetMonth('X');
    if (m === this.moisAssure) return;
    this.moisAssure = m;
    try { await this.creerFeuillesMois(); }
    catch (e) { this.moisAssure = ''; throw e; }       // réessayé à la prochaine écriture
  }
  private garantirMois(): void {
    this.assurerMois().catch(e => console.warn('Feuilles du mois :', e));
  }

  async ensureSheets(): Promise<void> {
    await Promise.all([
      this.sheets.createSheet({ sheetName: SHEET.articles, headers: [...H.articles] }),
      this.sheets.createSheet({ sheetName: SHEET.users, headers: [...H.users] }),
      this.sheets.createSheet({ sheetName: SHEET.conditionnements, headers: [...H.conditionnements] }),
      this.sheets.createSheet({ sheetName: SHEET.fournisseurs, headers: [...H.fournisseurs] }),
      this.sheets.createSheet({ sheetName: SHEET.appros, headers: [...H.appros] }),
      this.sheets.createSheet({ sheetName: SHEET.inventaires, headers: [...H.inventaires] }),
      this.sheets.createSheet({ sheetName: SHEET.annulations, headers: [...H.annulations] }),
      this.creerFeuillesMois(),
    ]);
  }

  invalidateCache(): void {
    this.approsCharges = false;
    this.inventairesCharges = false;
    this.cache.invalidateAll();
  }
}