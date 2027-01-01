// user-detail.component.ts — fiche utilisateur et audit de son activité, par mois
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { CacheService } from '../../../core/services/cache.service';
import { DataService } from '../../../core/services/data.service';
import { AuthService } from '../../../core/services/auth.service';
import { AuditEntry, MouvementStock, Ticket } from '../../../core/models/supermarche.models';
import { FilterBarComponent, FilterBarState, FilterBarConfig } from '@shared/FilterBarComponent';
import { PaginationComponent } from '@shared/PaginationComponent';

type TypeEvt = 'VENTE' | 'STOCK' | 'ARTICLE' | 'FOURNISSEUR' | 'UTILISATEUR' | 'SESSION';
interface Evenement { id: string; date: string; type: TypeEvt; libelle: string; detail: string; ref: string; montant?: number; }

const pad = (n: number) => String(n).padStart(2, '0');
const moisCle = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const norm = (s: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const ACTIONS: Record<string, { type: TypeEvt; libelle: string }> = {
  CONNEXION: { type: 'SESSION', libelle: 'Connexion' },
  DECONNEXION: { type: 'SESSION', libelle: 'Déconnexion' },
  ARTICLE_CREE: { type: 'ARTICLE', libelle: 'Article créé' },
  ARTICLE_MODIFIE: { type: 'ARTICLE', libelle: 'Article modifié' },
  ARTICLE_SUPPRIME: { type: 'ARTICLE', libelle: 'Article supprimé' },
  CONDITIONNEMENT_CREE: { type: 'ARTICLE', libelle: 'Conditionnement créé' },
  FOURNISSEUR_CREE: { type: 'FOURNISSEUR', libelle: 'Fournisseur créé' },
  FOURNISSEUR_MODIFIE: { type: 'FOURNISSEUR', libelle: 'Fournisseur modifié' },
  FOURNISSEUR_SUPPRIME: { type: 'FOURNISSEUR', libelle: 'Fournisseur supprimé' },
  UTILISATEUR_CREE: { type: 'UTILISATEUR', libelle: 'Utilisateur créé' },
  UTILISATEUR_MODIFIE: { type: 'UTILISATEUR', libelle: 'Utilisateur modifié' },
  UTILISATEUR_SUPPRIME: { type: 'UTILISATEUR', libelle: 'Utilisateur supprimé' },
};
const BADGES: Record<TypeEvt, string> = {
  VENTE: 'bg-success', STOCK: 'bg-warning text-dark', ARTICLE: 'bg-primary',
  FOURNISSEUR: 'bg-info text-dark', UTILISATEUR: 'bg-danger', SESSION: 'bg-secondary',
};
const TYPES_LIBELLES: Record<TypeEvt, string> = {
  VENTE: 'Ventes', STOCK: 'Stock', ARTICLE: 'Articles', FOURNISSEUR: 'Fournisseurs', UTILISATEUR: 'Utilisateurs', SESSION: 'Connexions',
};

@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [CommonModule, FilterBarComponent, PaginationComponent],
  template: `
    <div class="container-fluid py-3">
      @if (!auth.isAdmin()) {
        <div class="alert alert-warning">Accès réservé à l'administrateur.</div>
      } @else {

        <div class="d-flex align-items-center gap-3 mb-3 flex-wrap">
          <button class="btn btn-outline-secondary" style="min-height:44px" (click)="retour()">
            <i class="fa-solid fa-arrow-left me-1"></i>Retour
          </button>
          <div class="rounded-circle d-flex align-items-center justify-content-center fw-semibold flex-shrink-0"
               style="width:48px;height:48px;background:#E1F5EE;color:#085041">{{ initiales() }}</div>
          <div class="flex-grow-1">
            <h4 class="fw-bold mb-0">{{ user()?.nom ?? id }}</h4>
            <small class="text-muted">
              {{ user()?.username }}
              @if (user()) { · <span class="badge {{ roleBadge(user()!.role) }}">{{ user()!.role }}</span> }
            </small>
          </div>
          <div>
            <label class="form-label small fw-semibold mb-0">Mois</label>
            <select class="form-select" style="min-height:44px" (change)="choisirMois($any($event.target).value)">
              @for (m of mois; track m.cle) { <option [value]="m.cle" [selected]="m.cle === moisChoisi()">{{ m.label }}</option> }
            </select>
          </div>
        </div>

        @if (etat() === 'chargement') {
          <div class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Chargement de l'activité…</div>
        }
        @if (avertissement()) { <div class="alert alert-warning py-2 small">{{ avertissement() }}</div> }

        <!-- Synthèse du mois -->
        <div class="row g-3 mb-3">
          <div class="col-6 col-md-3">
            <div class="card bg-light text-center py-2">
              <div class="text-muted small">Ventes</div>
              <div class="fw-bold fs-5">{{ synthese().ventes }}</div>
              <small class="text-muted">{{ synthese().ca | number }} F</small>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="card bg-light text-center py-2">
              <div class="text-muted small">Opérations de stock</div>
              <div class="fw-bold fs-5">{{ synthese().stock }}</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="card bg-light text-center py-2">
              <div class="text-muted small">Modifications</div>
              <div class="fw-bold fs-5">{{ synthese().modifs }}</div>
              <small class="text-muted">articles, fournisseurs, comptes</small>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="card bg-light text-center py-2">
              <div class="text-muted small">Connexions</div>
              <div class="fw-bold fs-5">{{ synthese().connexions }}</div>
            </div>
          </div>
        </div>

        <app-filter-bar [config]="filterConfig" [totalAll]="evenements().length" [totalFiltered]="filtres().length"
          [pageSize]="pag().pageSize" [pageSizeOptions]="[10, 20, 50]"
          (filterChange)="onFilter($event)" (pageSizeChange)="onPageSize($event)" />

        <div class="table-responsive rounded border">
          <table class="table align-middle mb-0">
            <thead class="table-light">
              <tr><th>Date</th><th>Type</th><th>Action</th><th>Détail</th><th>Réf.</th></tr>
            </thead>
            <tbody>
              @for (e of pagines(); track e.id) {
                <tr>
                  <td class="small text-nowrap">{{ e.date | date:'dd/MM/yyyy HH:mm' }}</td>
                  <td><span class="badge {{ badge(e.type) }}">{{ typeLibelle(e.type) }}</span></td>
                  <td class="small fw-semibold">{{ e.libelle }}</td>
                  <td class="small">{{ e.detail }}</td>
                  <td class="small"><code>{{ e.ref || '—' }}</code></td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="text-center text-muted py-4">Aucune activité sur ce mois.</td></tr>
              }
            </tbody>
          </table>
        </div>
        <app-pagination [page]="pag().page" [total]="filtres().length" [pageSize]="pag().pageSize" (pageChange)="onPage($event)" />

        <div class="form-text mt-2">
          Ventes, approvisionnements, inventaires et corrections de stock proviennent des données existantes (historique complet).
          Connexions, articles, fournisseurs, comptes et conditionnements ne sont journalisés qu'à partir de la mise en service de l'audit.
        </div>
      }
    </div>
  `,
})
export class UserDetailComponent implements OnInit {
  protected auth = inject(AuthService);
  private cache = inject(CacheService);
  private data$ = inject(DataService);
  private route = inject(ActivatedRoute);
  private location = inject(Location);

  readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  user = computed(() => this.cache.getUsers().find(u => u.id === this.id));
  initiales = computed(() => (this.user()?.nom ?? this.id).substring(0, 2).toUpperCase());

  readonly mois = (() => {
    const out: { cle: string; label: string; y: number; m: number }[] = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ cle: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, label: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), y: d.getFullYear(), m: d.getMonth() + 1 });
    }
    return out;
  })();
  moisChoisi = signal(this.mois[0].cle);
  etat = signal<'chargement' | 'ok'>('chargement');
  avertissement = signal('');

  private passe = signal<{ tickets: Ticket[]; mouvements: MouvementStock[] } | null>(null);   // mois passé
  private auditMois = signal<AuditEntry[]>([]);

  pag = signal({ page: 0, pageSize: 20 });
  private filtre = signal<FilterBarState>({ search: '', select: '' });

  readonly filterConfig: FilterBarConfig = {
    searchPlaceholder: 'Action, détail ou référence...',
    selectOptions: (Object.keys(TYPES_LIBELLES) as TypeEvt[]).map(t => ({ value: t, label: TYPES_LIBELLES[t], icon: 'fa-filter' })),
    selectPlaceholder: 'Tout',
  };

  ngOnInit(): void { if (this.auth.isAdmin()) this.charger(this.moisChoisi()); }

  choisirMois(cle: string): void { this.moisChoisi.set(cle); this.pag.update(p => ({ ...p, page: 0 })); this.charger(cle); }

  private async charger(cle: string): Promise<void> {
    this.etat.set('chargement');
    this.avertissement.set('');
    const m = this.mois.find(x => x.cle === cle)!;
    const courant = cle === this.mois[0].cle;
    const pb: string[] = [];

    await Promise.all([
      this.data$.chargerAppros().catch(() => pb.push('approvisionnements')),
      this.data$.chargerInventaires().catch(() => pb.push('inventaires')),
      // mois précédent : l'absence de feuille d'audit est normale (avant la mise en service)
      this.data$.loadAuditMois(m.y, m.m).then(l => this.auditMois.set(l)).catch(() => this.auditMois.set([])),
      courant
        ? Promise.resolve(this.passe.set(null))
        : this.data$.loadMonth(m.y, m.m, ['tickets', 'mouvements'])
            .then(r => this.passe.set({ tickets: r.tickets, mouvements: r.mouvements }))
            .catch(() => { this.passe.set({ tickets: [], mouvements: [] }); pb.push('ventes et mouvements'); }),
    ]);
    if (pb.length) this.avertissement.set(`Lecture incomplète (réseau ou feuille absente) : ${pb.join(', ')}.`);
    if (this.moisChoisi() === cle) this.etat.set('ok');
  }

  // ── Fusion des sources en une chronologie ──────────────────────
  private articlesIdx = computed(() => new Map(this.cache.getArticles().map(a => [a.code_article, a.nom] as const)));
  private fournIdx = computed(() => new Map(this.cache.getFournisseurs().map(f => [f.id, f.nom] as const)));

  evenements = computed<Evenement[]>(() => {
    const uid = this.id, cle = this.moisChoisi();
    const courant = cle === this.mois[0].cle;
    const src = courant
      ? { tickets: this.cache.getTickets() as Ticket[], mouvements: this.cache.getMouvements() as MouvementStock[] }
      : (this.passe() ?? { tickets: [], mouvements: [] });
    const arts = this.articlesIdx(), fourn = this.fournIdx();
    const nom = (c: string) => arts.get(c) ?? c;
    const out: Evenement[] = [];

    for (const t of src.tickets) {
      if (t.id_caissier !== uid) continue;
      const annule = this.cache.estAnnule(t.id_ticket);
      out.push({ id: 'T' + t.id_ticket, date: t.date_heure, type: 'VENTE', libelle: annule ? 'Vente annulée' : 'Vente',
        detail: `${t.type_vente === 'GROSSISTE' ? 'Grossiste' : 'Détail'} · ${(+t.montant_total).toLocaleString('fr-FR')} F`,
        ref: t.id_ticket, montant: annule ? 0 : +t.montant_total });
    }
    for (const p of this.cache.getAppros()) {
      if (p.id_utilisateur !== uid || p.statut === 'ANNULE' || moisCle(p.date) !== cle) continue;
      out.push({ id: 'A' + p.id, date: p.date, type: 'STOCK', libelle: 'Approvisionnement',
        detail: `${nom(p.code_article)} · +${p.quantite_initiale}${p.fournisseur_id ? ' · ' + (fourn.get(p.fournisseur_id) ?? p.fournisseur_id) : ''}`,
        ref: p.id });
    }
    for (const i of this.cache.getInventaires()) {
      if (i.id_utilisateur !== uid || moisCle(i.date) !== cle) continue;
      const ecarts = i.lignes.filter(l => l.stock_compte !== l.stock_theorique).length;
      out.push({ id: 'I' + i.id, date: i.date, type: 'STOCK', libelle: 'Inventaire',
        detail: `${i.lignes.length} article(s) · ${ecarts} écart(s)`, ref: i.id });
    }
    for (const m of src.mouvements) {
      if (m.id_utilisateur !== uid) continue;
      const ref = m.reference ?? '';
      if (m.type_mouvement === 'CORRECTION' && !ref.startsWith('INV-'))
        out.push({ id: 'M' + m.id, date: m.date, type: 'STOCK', libelle: 'Correction de stock',
          detail: `${nom(m.code_article)} · ${+m.quantite > 0 ? '+' : ''}${m.quantite}${m.motif ? ' · ' + m.motif : ''}`, ref });
      else if (m.type_mouvement === 'ENTREE' && !ref.startsWith('APP-'))
        out.push({ id: 'M' + m.id, date: m.date, type: 'STOCK', libelle: 'Entrée de stock',
          detail: `${nom(m.code_article)} · +${m.quantite}`, ref });
    }
    // journal d'audit : feuille du mois + actions de la session (sans doublon)
    const vus = new Set<string>();
    for (const a of [...this.auditMois(), ...this.cache.getAudit()]) {
      if (a.id_utilisateur !== uid || vus.has(a.id) || moisCle(a.date) !== cle) continue;
      vus.add(a.id);
      const d = ACTIONS[a.action] ?? { type: 'SESSION' as TypeEvt, libelle: a.action };
      out.push({ id: 'U' + a.id, date: a.date, type: d.type, libelle: d.libelle, detail: a.detail ?? '', ref: a.cle ?? '' });
    }
    return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  });

  synthese = computed(() => {
    const ev = this.evenements();
    const ventes = ev.filter(e => e.type === 'VENTE' && e.libelle === 'Vente');    return {
      ventes: ventes.length,
      ca: ventes.reduce((s, e) => s + (e.montant ?? 0), 0),
      stock: ev.filter(e => e.type === 'STOCK').length,
      modifs: ev.filter(e => e.type === 'ARTICLE' || e.type === 'FOURNISSEUR' || e.type === 'UTILISATEUR').length,
      connexions: ev.filter(e => e.libelle === 'Connexion').length,
    };
  });

  filtres = computed(() => {
    const { search, select } = this.filtre();
    const q = norm(search);
    return this.evenements().filter(e =>
      (!select || e.type === select) && (!q || norm(e.libelle + ' ' + e.detail + ' ' + e.ref).includes(q)));
  });
  pagines = computed(() => {
    const { page, pageSize } = this.pag();
    return this.filtres().slice(page * pageSize, (page + 1) * pageSize);
  });

  onFilter(s: FilterBarState) { this.filtre.set(s); this.pag.update(p => ({ ...p, page: 0 })); }
  onPageSize(size: number) { this.pag.set({ page: 0, pageSize: size }); }
  onPage(page: number) { this.pag.update(p => ({ ...p, page })); }

  badge(t: TypeEvt) { return BADGES[t]; }
  typeLibelle(t: TypeEvt) { return TYPES_LIBELLES[t]; }
  roleBadge(r: string) { return ({ ADMIN: 'bg-danger', GERANT: 'bg-primary', CAISSIER: 'bg-success' } as Record<string, string>)[r] ?? 'bg-secondary'; }
  retour(): void { this.location.back(); }
}