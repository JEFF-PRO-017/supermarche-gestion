// cache.service.ts — signaux supermarché
import { Injectable, signal, computed } from '@angular/core';
import {
  Article, AppUser, Ticket, LigneVente, MouvementStock, AlerteStock, Conditionnement, Fournisseur,
  Approvisionnement,
  AuditEntry,
  Inventaire,
  Annulation
} from '../models/supermarche.models';

@Injectable({ providedIn: 'root' })
export class CacheService {

  private _articles = signal<Article[]>([]);
  private _users = signal<AppUser[]>([]);
  private _tickets = signal<Ticket[]>([]);
  private _lignes = signal<LigneVente[]>([]);
  private _mouvements = signal<MouvementStock[]>([]);
  private _conds = signal<Conditionnement[]>([]);
  private _fourn = signal<Fournisseur[]>([]);
  private _appros = signal<Approvisionnement[]>([]);
  private _inventaires = signal<Inventaire[]>([]);
  private _audit = signal<AuditEntry[]>([]);      // actions de la session
  private _annulations = signal<Annulation[]>([]);
  private _annulationsIdx = computed(() => new Map(this._annulations().map(a => [a.id_ticket, a] as const)));


  readonly alertes = computed<AlerteStock[]>(() =>
    this._articles()
      .filter(a => a.stock_actuel <= a.seuil_alerte * 1.5)
      .map(a => ({
        code_article: a.code_article, nom: a.nom,
        stock_actuel: a.stock_actuel, seuil_alerte: a.seuil_alerte,
        niveau: a.stock_actuel <= a.seuil_alerte ? 'CRITIQUE' : 'FAIBLE',
      } as AlerteStock))
  );

  readonly _ticketsAvecLignes = computed(() => {
    const idx = new Map<string, LigneVente[]>();
    for (const l of this._lignes()) {
      const arr = idx.get(l.id_ticket);
      if (arr) arr.push(l); else idx.set(l.id_ticket, [l]);
    }
    return this._tickets().map(t => ({ ...t, lignes: idx.get(t.id_ticket) ?? [] }));
  });

  readonly _mouvementsAvecArticle = computed(() => {
    const idx = new Map<string, Article>();
    for (const a of this._articles()) idx.set(a.code_article, a);
    return this._mouvements().map(m => ({ ...m, article: idx.get(m.code_article) }));
  });

  mergeAppros(d: Approvisionnement[]) {
    this._appros.update(l => {
      const m = new Map(d.map(p => [p.id, p] as const));
      for (const p of l) m.set(p.id, p);
      return [...m.values()];
    });
  }

  getInventaires() { return this._inventaires(); }
  addInventaire(i: Inventaire) { this._inventaires.update(l => upsert(l, i, 'id')); }
  // fusion : les inventaires créés localement priment sur ceux lus dans Sheets
  mergeInventaires(d: Inventaire[]) {
    this._inventaires.update(l => {
      const m = new Map(d.map(i => [i.id, i] as const));
      for (const i of l) m.set(i.id, i);
      return [...m.values()];
    });
  }
  removeFournisseur(id: string) { this._fourn.update(l => l.filter(x => x.id !== id)); }
  getAudit() { return this._audit(); }
  addAudit(e: AuditEntry) { this._audit.update(l => [e, ...l]); }
  // ── Getters ──
  getArticles() { return this._articles(); }
  getUsers() { return this._users(); }
  getTickets() { return this._ticketsAvecLignes(); }
  getLignes() { return this._lignes(); }
  getMouvements() { return this._mouvementsAvecArticle(); }
  getConditionnements() { return this._conds(); }
  getConditionnementsArticle(code: string) { return this._conds().filter(c => c.code_article === code); }
  getFournisseurs() { return this._fourn(); }
  getAppros() { return this._appros(); }

  // ── Setters ──
  setArticles(d: Article[]) { this._articles.set(d); }
  setUsers(d: AppUser[]) { this._users.set(d); }
  setTickets(d: Ticket[]) { this._tickets.set(d); }
  setLignes(d: LigneVente[]) { this._lignes.set(d); }
  setMouvements(d: MouvementStock[]) { this._mouvements.set(d); }
  setConditionnements(d: Conditionnement[]) { this._conds.set(d); }
  setFournisseurs(d: Fournisseur[]) { this._fourn.set(d); }
  setAppros(d: Approvisionnement[]) { this._appros.set(d); }
  // ── Upsert / ajout ──
  upsertArticle(a: Article) { this._articles.update(l => upsert(l, a, 'code_article')); }
  removeArticle(code: string) { this._articles.update(l => l.filter(x => x.code_article !== code)); }
  upsertUser(u: AppUser) { this._users.update(l => upsert(l, u, 'id')); }
  removeUser(id: string) { this._users.update(l => l.filter(x => x.id !== id)); }
  upsertConditionnement(c: Conditionnement) { this._conds.update(l => upsert(l, c, 'id')); }
  upsertFournisseur(f: Fournisseur) { this._fourn.update(l => upsert(l, f, 'id')); }

  addTicket(t: Ticket) { this._tickets.update(l => [t, ...l]); }
  addLignes(ls: LigneVente[]) { this._lignes.update(l => [...ls, ...l]); }
  addMouvement(m: MouvementStock) { this._mouvements.update(l => [m, ...l]); }
  addAppro(p: Approvisionnement) { this._appros.update(l => upsert(l, p, 'id')); }

  decrementStock(code: string, qte: number) {
    this._articles.update(l => l.map(a => a.code_article === code
      ? { ...a, stock_actuel: Math.max(0, a.stock_actuel - qte) } : a));
  }

  getAnnulations() { return this._annulations(); }
  getAnnulation(idTicket: string) { return this._annulationsIdx().get(idTicket); }
  estAnnule(idTicket: string): boolean { return this._annulationsIdx().has(idTicket); }
  addAnnulation(a: Annulation) { this._annulations.update(l => upsert(l, a, 'id')); }
  // fusion : les annulations faites localement priment sur celles lues dans Sheets
  mergeAnnulations(d: Annulation[]) {
    this._annulations.update(l => {
      const m = new Map(d.map(a => [a.id, a] as const));
      for (const a of l) m.set(a.id, a);
      return [...m.values()];
    });
  }


  invalidateAll() {
    this._articles.set([]); this._users.set([]);
    this._tickets.set([]); this._lignes.set([]);
    this._mouvements.set([]); this._conds.set([]); this._fourn.set([]); this._appros.set([]);
    this._inventaires.set([]); this._audit.set([]);
    // dans invalidateAll() : ajouter
    this._annulations.set([]);
  }
}

function upsert<T>(list: T[], item: T, key: keyof T): T[] {
  const idx = list.findIndex(x => x[key] === (item as any)[key]);
  return idx === -1 ? [...list, item] : list.map((x, i) => i === idx ? item : x);
}