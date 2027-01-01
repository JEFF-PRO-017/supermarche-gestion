// historique.component.ts
import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CacheService } from '../../../core/services/cache.service';
import { DataService } from '../../../core/services/data.service';
import { AuthService } from '../../../core/services/auth.service';
import { Ticket, LigneVente, MouvementStock, TypeMouvement } from '../../../core/models/supermarche.models';
import { UNITES } from '../../../core/models/referentiels.constants';
import { TicketDetailModalComponent } from '../../../shared/components/ticket-detail-modal/ticket-detail-modal.component';
import { AnnulationTicketModalComponent } from '../../../shared/components/annulation-ticket-modal/annulation-ticket-modal.component';
import { ModalService } from '@shared/components/modal.service';
import { FilterBarComponent, FilterBarState, FilterBarConfig } from '@shared/FilterBarComponent';
import { PaginationComponent } from '@shared/PaginationComponent';

interface MoisOption { label: string; year: number; month: number; jour?: number; }
interface Donnees { tickets: Ticket[]; lignes: LigneVente[]; mouvements: MouvementStock[]; }

const pad = (n: number) => String(n).padStart(2, '0');
// Jour LOCAL d'une date ISO (les dates sont enregistrées en UTC)
const jourLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// Unités de stock d'une ligne (anciennes ventes : quantite_stock absent = quantite)
const unitesLigne = (l: LigneVente) => (+(l.quantite_stock as any) || +l.quantite || 0);
const norm = (s: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function csvCell(v: string | number | undefined): string {
  let s = String(v ?? '');
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s;   // protège Excel des formules
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

@Component({
  selector: 'app-historique',
  standalone: true,
  imports: [CommonModule, RouterLink, FilterBarComponent, PaginationComponent],
  template: `
    <div class="container-fluid py-3">

      <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0">Historique des ventes</h4>
          <small class="text-muted">{{ periode().label }}</small>
        </div>
        <button class="btn btn-outline-secondary" style="min-height:44px" (click)="exporter()" title="Exporter l'onglet affiché (filtres appliqués) en CSV">
          <i class="fa-solid fa-file-export me-1"></i>Exporter
        </button>
      </div>

      <!-- Période -->
      <div class="d-flex gap-2 mb-3 flex-wrap">
        <button class="btn" style="min-height:44px"
                [class]="periode().label === periodeAujourdhui.label ? 'btn-warning' : 'btn-outline-warning'"
                (click)="chargerMois(periodeAujourdhui)" [disabled]="loading()">
          <i class="fa-solid fa-calendar-day me-1"></i>Aujourd'hui
        </button>
        @for (m of moisDisponibles; track m.label) {
          <button class="btn" style="min-height:44px"
                  [class]="periode().label === m.label ? 'btn-success' : 'btn-outline-secondary'"
                  (click)="chargerMois(m)" [disabled]="loading()">
            {{ m.label }}
          </button>
        }
      </div>

      @if (loading()) {
        <div class="d-flex align-items-center justify-content-center py-5 text-muted gap-2">
          <div class="spinner-border spinner-border-sm text-success"></div>
          <span>Chargement de la période...</span>
        </div>
      }
      @if (erreur()) { <div class="alert alert-warning py-2 small">{{ erreur() }}</div> }

      @if (!loading()) {

        <!-- Métriques -->
        <div class="row g-3 mb-3">
          <div class="col-6 col-md-3">
            <div class="card bg-light text-center py-2">
              <div class="text-muted small">Chiffre d'affaires</div>
              <div class="fw-bold fs-5">{{ ca() | number }} F</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="card bg-light text-center py-2">
              <div class="text-muted small">Tickets</div>
              <div class="fw-bold fs-5">{{ nbValides() }}</div>
              <small class="text-muted">dont {{ nbGrossiste() }} grossistes@if (nbAnnules()) { · {{ nbAnnules() }} annulé(s) }</small>
            </div>
          </div>
          @if (auth.isAdmin()) {
            <div class="col-6 col-md-3">
              <div class="card bg-light text-center py-2">
                <div class="text-muted small">Coût d'achat (estimé)</div>
                <div class="fw-bold fs-5">{{ coutAchat() | number }} F</div>
              </div>
            </div>
            <div class="col-6 col-md-3">
              <div class="card text-center py-2" style="background:#E1F5EE;border-color:#5DCAA5">
                <div class="text-muted small">Bénéfice brut</div>
                <div class="fw-bold fs-5 text-success">{{ benefice() | number }} F</div>
                <small class="text-success">{{ margePct() }}%</small>
              </div>
            </div>
          }
        </div>
        @if (auth.isAdmin()) {
          <div class="form-text mb-3">Le coût est estimé au dernier prix d'achat connu de chaque article. Les tickets annulés sont exclus de tous les chiffres.</div>
        }

        <div class="card mb-3 p-3">
          <div class="small fw-semibold text-uppercase text-muted mb-2">Répartition canal</div>
          <div class="progress mb-2" style="height:10px">
            <div class="progress-bar bg-success" [style.width.%]="pctDetail()"></div>
            <div class="progress-bar bg-info" [style.width.%]="pctGros()"></div>
          </div>
          <div class="d-flex gap-3 flex-wrap small">
            <span><span class="badge bg-success me-1">&nbsp;</span>Détail {{ pctDetail() }}%</span>
            <span><span class="badge bg-info me-1">&nbsp;</span>Grossiste {{ pctGros() }}%</span>
          </div>
        </div>

        <ul class="nav nav-tabs mb-3">
          <li class="nav-item">
            <button class="nav-link py-3" [class.active]="onglet === 'tickets'" (click)="onglet = 'tickets'">
              <i class="fa-solid fa-receipt me-1"></i>Par ticket
            </button>
          </li>
          <li class="nav-item">
            <button class="nav-link py-3" [class.active]="onglet === 'articles'" (click)="onglet = 'articles'">
              <i class="fa-solid fa-box me-1"></i>Par article
            </button>
          </li>
          <li class="nav-item">
            <button class="nav-link py-3" [class.active]="onglet === 'mouvements'" (click)="onglet = 'mouvements'">
              <i class="fa-solid fa-exchange-alt me-1"></i>Mouvements
            </button>
          </li>
        </ul>

        <!-- ── Tickets ── -->
        @if (onglet === 'tickets') {
          @if (message()) { <div class="alert alert-success py-2 small">{{ message() }}</div> }
          @if (alerte()) { <div class="alert alert-warning py-2 small">{{ alerte() }}</div> }
          <app-filter-bar [config]="filterConfigTickets" [totalAll]="tickets().length"
            [totalFiltered]="ticketsFiltres().length" [pageSize]="pag().pageSize" [pageSizeOptions]="[5, 10, 20, 50]"
            (filterChange)="onFilter($event)" (pageSizeChange)="onPageSize($event)" />
          <div class="table-responsive rounded border">
            <table class="table table-hover align-middle mb-0">
              <thead class="table-light">
                <tr><th>Ticket</th><th>Date</th><th>Type</th><th>Lignes</th><th>Montant</th><th>Caissier</th><th></th></tr>
              </thead>
              <tbody>
                @for (t of ticketsPagines(); track t.id_ticket) {
                  <tr style="cursor:pointer" [class.table-secondary]="estAnnule(t)" (click)="voirTicket(t)">
                    <td>
                      <code class="small" [class.text-decoration-line-through]="estAnnule(t)">{{ t.id_ticket }}</code>
                      @if (estAnnule(t)) { <span class="badge bg-danger ms-1" [title]="annulation(t)?.motif ?? ''">Annulé</span> }
                    </td>
                    <td class="small">{{ t.date_heure | date:'dd/MM HH:mm' }}</td>
                    <td>
                      <span class="badge {{ t.type_vente === 'GROSSISTE' ? 'bg-info text-dark' : 'bg-secondary' }}">{{ t.type_vente }}</span>
                    </td>
                    <td class="small text-muted">{{ nbLignes(t.id_ticket) }}</td>
                    <td class="fw-semibold small" [class.text-decoration-line-through]="estAnnule(t)">{{ t.montant_total | number }} F</td>
                    <td class="small text-muted">{{ t.nom_caissier }}</td>
                    <td class="text-nowrap">
                      <button class="btn btn-outline-secondary px-3" style="min-height:40px" title="Détail" (click)="voirTicket(t); $event.stopPropagation()">
                        <i class="fa-solid fa-eye"></i>
                      </button>
                      <a class="btn btn-outline-secondary px-3 ms-1" style="min-height:40px" title="Reçu / réimpression"
                         [routerLink]="['/recu', t.id_ticket]" (click)="$event.stopPropagation()">
                        <i class="fa-solid fa-print"></i>
                      </a>
                      @if (auth.isGerant() && !estAnnule(t)) {
                        <button class="btn btn-outline-danger px-3 ms-1" style="min-height:40px"
                                title="Annuler le ticket (retour en stock)" (click)="annuler(t); $event.stopPropagation()">
                          <i class="fa-solid fa-ban"></i>
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="text-center text-muted py-3">Aucun ticket trouvé</td></tr>
                }
              </tbody>
              @if (ticketsFiltres().length) {
                <tfoot class="table-light fw-semibold">
                  <tr><td colspan="4">Total période (hors tickets annulés)</td><td>{{ ca() | number }} F</td><td colspan="2"></td></tr>
                </tfoot>
              }
            </table>
          </div>
          <app-pagination [page]="pag().page" [total]="ticketsFiltres().length" [pageSize]="pag().pageSize" (pageChange)="onPageTicket($event)" />
        }

        <!-- ── Articles ── -->
        @if (onglet === 'articles') {
          <app-filter-bar [config]="filterConfigArticles" [totalAll]="statsArticles().length"
            [totalFiltered]="statsArticlesFiltres().length" [pageSize]="pagArt().pageSize" [pageSizeOptions]="[5, 10, 20, 50]"
            (filterChange)="onFilterArt($event)" (pageSizeChange)="onPageSizeArt($event)" />
          <div class="table-responsive rounded border">
            <table class="table table-hover align-middle mb-0">
              <thead class="table-light">
                <tr>
                  <th>Article</th><th>Code</th><th>Qté vendue</th><th>CA</th>
                  @if (auth.isAdmin()) { <th>Coût</th><th>Bénéfice</th> }
                  <th>Canal</th>
                </tr>
              </thead>
              <tbody>
                @for (r of statsArticlesPagines(); track r.code) {
                  <tr>
                    <td class="fw-semibold small">{{ r.nom }}</td>
                    <td><code class="small">{{ r.code }}</code></td>
                    <td class="small">{{ r.qte | number:'1.0-3' }} {{ r.symbole }}</td>
                    <td class="fw-semibold small">{{ r.ca | number }} F</td>
                    @if (auth.isAdmin()) {
                      <td class="text-muted small">{{ r.cout | number }} F</td>
                      <td class="text-success fw-semibold small">{{ r.benefice | number }} F</td>
                    }
                    <td>
                      <span class="badge {{ r.gros > 0 ? 'bg-info text-dark' : 'bg-secondary' }}">{{ r.gros > 0 ? 'Mixte' : 'Détail' }}</span>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="text-center text-muted py-3">Aucune vente sur cette période</td></tr>
                }
              </tbody>
              @if (statsArticles().length) {
                <tfoot class="table-light fw-semibold">
                  <tr>
                    <td colspan="3">Total</td>
                    <td>{{ ca() | number }} F</td>
                    @if (auth.isAdmin()) { <td>{{ coutAchat() | number }} F</td><td class="text-success">{{ benefice() | number }} F</td> }
                    <td></td>
                  </tr>
                </tfoot>
              }
            </table>
          </div>
          <div class="form-text">Quantités exprimées en unités de stock (un carton de 24 compte pour 24). Tickets annulés exclus.</div>
          <app-pagination [page]="pagArt().page" [total]="statsArticlesFiltres().length" [pageSize]="pagArt().pageSize" (pageChange)="onPageArt($event)" />
        }

        <!-- ── Mouvements ── -->
        @if (onglet === 'mouvements') {
          <app-filter-bar [config]="filterConfigMouvements" [totalAll]="mouvements().length"
            [totalFiltered]="mouvementsFiltres().length" [pageSize]="pagMouv().pageSize" [pageSizeOptions]="[5, 10, 20, 50]"
            (filterChange)="onFilterMouvement($event)" (pageSizeChange)="onPageSizeMouvement($event)" />
          <div class="table-responsive rounded border">
            <table class="table table-hover align-middle mb-0">
              <thead class="table-light">
                <tr><th>Date</th><th>Article</th><th>Type</th><th>Quantité</th><th>Référence</th><th>Motif</th></tr>
              </thead>
              <tbody>
                @for (m of mouvementsPagines(); track m.id) {
                  <tr>
                    <td class="small text-nowrap">{{ m.date | date:'dd/MM HH:mm' }}</td>
                    <td class="small">{{ nomArticle(m.code_article) }}</td>
                    <td><span class="badge {{ typeClass(m.type_mouvement) }}">{{ typeLabel(m.type_mouvement) }}</span></td>
                    <td class="small fw-semibold" [class.text-success]="signe(m) > 0" [class.text-danger]="signe(m) < 0">
                      {{ signe(m) > 0 ? '+' : '' }}{{ signe(m) | number:'1.0-3' }}
                    </td>
                    <td class="small"><code>{{ m.reference || '—' }}</code></td>
                    <td class="small">{{ m.motif || '' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="text-center text-muted py-3">Aucun mouvement sur cette période</td></tr>
                }
              </tbody>
            </table>
          </div>
          <app-pagination [page]="pagMouv().page" [total]="mouvementsFiltres().length" [pageSize]="pagMouv().pageSize" (pageChange)="onPageMouvement($event)" />
        }
      }
    </div>
  `,
  styles: `
    .nav-tabs .nav-link { font-size: 0.95rem; }
    .table thead th { vertical-align: middle; }
  `
})
export class HistoriqueComponent {
  private cache = inject(CacheService);
  private data$ = inject(DataService);
  auth = inject(AuthService);
  dialog = inject(ModalService);

  onglet: 'tickets' | 'articles' | 'mouvements' = 'tickets';
  loading = signal(false);
  erreur = signal('');
  message = signal('');
  alerte = signal('');

  pag = signal({ page: 0, pageSize: 10 });
  pagArt = signal({ page: 0, pageSize: 10 });
  pagMouv = signal({ page: 0, pageSize: 10 });

  private filterTickets = signal<FilterBarState>({ search: '', select: '' });
  private filterArt = signal<FilterBarState>({ search: '', select: '' });
  private filterMouvements = signal<FilterBarState>({ search: '', select: '' });

  // ── Périodes ───────────────────────────────────────────────────
  readonly periodeAujourdhui: MoisOption = (() => {
    const now = new Date();
    return {
      label: "Aujourd'hui · " + now.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long' }),
      year: now.getFullYear(), month: now.getMonth() + 1, jour: now.getDate(),
    };
  })();
  moisDisponibles: MoisOption[] = this.buildMois();

  periode = signal<MoisOption>(this.periodeAujourdhui);
  private passe = signal<Donnees | null>(null);               // données d'un mois passé
  private memo = new Map<string, Donnees>();

  private estMoisCourant(m: MoisOption): boolean {
    const now = new Date();
    return m.year === now.getFullYear() && m.month === now.getMonth() + 1;
  }

  async chargerMois(m: MoisOption): Promise<void> {
    this.periode.set(m);
    this.erreur.set('');
    this.message.set('');
    this.alerte.set('');
    this.pag.update(p => ({ ...p, page: 0 }));
    this.pagArt.update(p => ({ ...p, page: 0 }));
    this.pagMouv.update(p => ({ ...p, page: 0 }));

    if (this.estMoisCourant(m)) { this.passe.set(null); return; }   // mois courant : lu en direct dans le cache

    const cle = `${m.year}-${m.month}`;
    const deja = this.memo.get(cle);
    if (deja) { this.passe.set(deja); return; }

    this.loading.set(true);
    try {
      const res = await this.data$.loadMonth(m.year, m.month);
      this.memo.set(cle, res);
      this.passe.set(res);
    } catch (e: any) {
      console.error('Erreur chargement période', e?.message);
      this.passe.set({ tickets: [], lignes: [], mouvements: [] });
      this.erreur.set('Impossible de charger cette période (feuille absente ou réseau).');
    } finally {
      this.loading.set(false);
    }
  }

  // Source unique des données affichées (réactive)
  private source = computed<Donnees>(() => {
    const p = this.periode();
    let tickets: Ticket[], lignes: LigneVente[], mouvements: MouvementStock[];
    if (this.estMoisCourant(p)) {
      tickets = this.cache.getTickets(); lignes = this.cache.getLignes(); mouvements = this.cache.getMouvements();
    } else {
      const d = this.passe();
      tickets = d?.tickets ?? []; lignes = d?.lignes ?? []; mouvements = d?.mouvements ?? [];
    }
    if (p.jour) {   // « Aujourd'hui » : jour local
      const cle = `${p.year}-${pad(p.month)}-${pad(p.jour)}`;
      tickets = tickets.filter(t => jourLocal(t.date_heure) === cle);
      const ids = new Set(tickets.map(t => t.id_ticket));
      lignes = lignes.filter(l => ids.has(l.id_ticket));
      mouvements = mouvements.filter(m => jourLocal(m.date) === cle);
    }
    return { tickets, lignes, mouvements };
  });

  tickets = computed(() => this.source().tickets);
  private lignes = computed(() => this.source().lignes);
  mouvements = computed(() => this.source().mouvements);

  // ── Filtres ────────────────────────────────────────────────────
  readonly filterConfigTickets: FilterBarConfig = {
    searchPlaceholder: 'N° ticket ou caissier...',
    selectOptions: [
      { value: 'DETAIL', label: 'Détail', icon: 'fa-user' },
      { value: 'GROSSISTE', label: 'Grossiste', icon: 'fa-truck' },
      { value: 'ANNULE', label: 'Annulés', icon: 'fa-ban' },
    ],
    selectPlaceholder: 'Tous',
  };
  readonly filterConfigArticles: FilterBarConfig = {
    searchPlaceholder: 'Nom ou code article...',
    selectOptions: [
      { value: 'Mixte', label: 'Mixte', icon: 'fa-shuffle' },
      { value: 'Detail', label: 'Détail', icon: 'fa-user' },
    ],
    selectPlaceholder: 'Tous',
  };
  readonly filterConfigMouvements: FilterBarConfig = {
    searchPlaceholder: 'Article, code ou référence...',
    selectOptions: [
      { value: 'ENTREE', label: 'Entrée', icon: 'fa-arrow-down' },
      { value: 'SORTIE', label: 'Vente', icon: 'fa-arrow-up' },
      { value: 'CORRECTION', label: 'Correction', icon: 'fa-pen' },
    ],
    selectPlaceholder: 'Tous',
  };

  onFilter(s: FilterBarState) { this.filterTickets.set(s); this.pag.update(p => ({ ...p, page: 0 })); }
  onPageSize(size: number) { this.pag.set({ page: 0, pageSize: size }); }
  onPageTicket(page: number) { this.pag.update(p => ({ ...p, page })); }

  onFilterArt(s: FilterBarState) { this.filterArt.set(s); this.pagArt.update(p => ({ ...p, page: 0 })); }
  onPageSizeArt(size: number) { this.pagArt.set({ page: 0, pageSize: size }); }
  onPageArt(page: number) { this.pagArt.update(p => ({ ...p, page })); }

  onFilterMouvement(s: FilterBarState) { this.filterMouvements.set(s); this.pagMouv.update(p => ({ ...p, page: 0 })); }
  onPageSizeMouvement(size: number) { this.pagMouv.set({ page: 0, pageSize: size }); }
  onPageMouvement(page: number) { this.pagMouv.update(p => ({ ...p, page })); }

  // ── Annulations ────────────────────────────────────────────────
  estAnnule(t: Ticket): boolean { return this.cache.estAnnule(t.id_ticket); }
  annulation(t: Ticket) { return this.cache.getAnnulation(t.id_ticket); }

  // Les tickets annulés restent listés et consultables, mais sortent de tous les chiffres
  private ticketsValides = computed(() => this.tickets().filter(t => !this.cache.estAnnule(t.id_ticket)));
  private lignesValides = computed(() => {
    const ids = new Set(this.ticketsValides().map(t => t.id_ticket));
    return this.lignes().filter(l => ids.has(l.id_ticket));
  });
  nbValides = computed(() => this.ticketsValides().length);
  nbAnnules = computed(() => this.tickets().length - this.ticketsValides().length);

  async annuler(t: Ticket): Promise<void> {
    this.message.set('');
    this.alerte.set('');
    const lignes = this.lignes().filter(l => l.id_ticket === t.id_ticket);
    const r = await this.dialog.open(AnnulationTicketModalComponent, { ticket: t, lignes });
    if (!r?.annulation) return;
    this.message.set(`Ticket ${t.id_ticket} annulé : ${r.retours} article(s) remis en stock.`);
    setTimeout(() => this.message.set(''), 6000);
    if (r.echecs?.length)
      this.alerte.set(`Retour en stock impossible pour : ${r.echecs.join(', ')}. Corrigez ces articles par un inventaire.`);
  }

  // ── Tickets ────────────────────────────────────────────────────
  ticketsFiltres = computed(() => {
    const { search, select } = this.filterTickets();
    const q = search.toLowerCase();
    return this.tickets().filter(t =>
      (!q || t.id_ticket.toLowerCase().includes(q) || t.nom_caissier.toLowerCase().includes(q))
      && (!select || (select === 'ANNULE' ? this.cache.estAnnule(t.id_ticket) : t.type_vente === select)));
  });
  ticketsPagines = computed(() => {
    const { page, pageSize } = this.pag();
    return this.ticketsFiltres().slice(page * pageSize, (page + 1) * pageSize);
  });

  private lignesParTicket = computed(() => {
    const m = new Map<string, number>();
    for (const l of this.lignes()) m.set(l.id_ticket, (m.get(l.id_ticket) ?? 0) + 1);
    return m;
  });
  nbLignes(id: string): number { return this.lignesParTicket().get(id) ?? 0; }

  // ── Articles ───────────────────────────────────────────────────
  private articlesIdx = computed(() => new Map(this.cache.getArticles().map(a => [a.code_article, a] as const)));

  statsArticles = computed(() => {
    const arts = this.articlesIdx();
    const totals = new Map<string, { nom: string; qte: number; ca: number; cout: number; gros: number }>();
    for (const l of this.lignesValides()) {                       // lignes des tickets non annulés
      const u = unitesLigne(l);
      const cur = totals.get(l.code_article) ?? { nom: l.nom_article, qte: 0, ca: 0, cout: 0, gros: 0 };
      cur.qte += u;
      cur.ca += +l.sous_total;
      cur.cout += u * (+(arts.get(l.code_article)?.prix_achat ?? 0));
      if (l.tarif_applique === 'GROSSISTE') cur.gros += u;
      totals.set(l.code_article, cur);
    }
    return Array.from(totals.entries())
      .map(([code, v]) => ({
        code, ...v, cout: Math.round(v.cout), benefice: Math.round(v.ca - v.cout),
        symbole: UNITES.find(u => u.id === arts.get(code)?.unite_stock_id)?.symbole ?? '',
      }))
      .sort((a, b) => b.ca - a.ca);
  });
  statsArticlesFiltres = computed(() => {
    const { search, select } = this.filterArt();
    const q = search.toLowerCase();
    return this.statsArticles().filter(r =>
      (!q || r.nom.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
      && (!select || (r.gros > 0 ? 'Mixte' : 'Detail') === select));
  });
  statsArticlesPagines = computed(() => {
    const { page, pageSize } = this.pagArt();
    return this.statsArticlesFiltres().slice(page * pageSize, (page + 1) * pageSize);
  });

  // ── Mouvements ─────────────────────────────────────────────────
  mouvementsFiltres = computed(() => {
    const { search, select } = this.filterMouvements();
    const q = norm(search);
    return this.mouvements().filter(m =>
      (!q || norm(m.code_article).includes(q) || norm(m.reference ?? '').includes(q) || norm(this.nomArticle(m.code_article)).includes(q))
      && (!select || m.type_mouvement.includes(select)));
  });
  mouvementsPagines = computed(() => {
    const { page, pageSize } = this.pagMouv();
    return this.mouvementsFiltres().slice(page * pageSize, (page + 1) * pageSize);
  });

  signe(m: MouvementStock): number {
    const q = +m.quantite || 0;
    return m.type_mouvement === 'SORTIE_VENTE' ? -q : q;   // les corrections sont déjà signées
  }
  typeLabel(t: TypeMouvement): string { return t === 'ENTREE' ? 'Entrée' : t === 'SORTIE_VENTE' ? 'Vente' : 'Correction'; }
  typeClass(t: TypeMouvement): string { return t === 'ENTREE' ? 'bg-success' : t === 'SORTIE_VENTE' ? 'bg-secondary' : 'bg-warning text-dark'; }

  nomArticle(code: string): string { return this.articlesIdx().get(code)?.nom ?? code; }

  // ── Métriques (tickets annulés exclus) ─────────────────────────
  nbGrossiste = computed(() => this.ticketsValides().filter(t => t.type_vente === 'GROSSISTE').length);
  ca = computed(() => this.ticketsValides().reduce((s, t) => s + +t.montant_total, 0));
  coutAchat = computed(() => {
    const arts = this.articlesIdx();
    return Math.round(this.lignesValides().reduce((s, l) => s + unitesLigne(l) * (+(arts.get(l.code_article)?.prix_achat ?? 0)), 0));
  });
  benefice = computed(() => this.ca() - this.coutAchat());
  margePct = computed(() => this.ca() ? Math.round(this.benefice() / this.ca() * 1000) / 10 : 0);
  pctDetail = computed(() => {
    const tot = this.ca() || 1;
    const det = this.ticketsValides().filter(t => t.type_vente === 'DETAIL').reduce((s, t) => s + +t.montant_total, 0);
    return Math.round(det / tot * 100);
  });
  pctGros = computed(() => 100 - this.pctDetail());

  // ── Actions ────────────────────────────────────────────────────
  voirTicket(ticket: Ticket): void {
    const lignes = this.lignes().filter(l => l.id_ticket === ticket.id_ticket);
    this.dialog.open(TicketDetailModalComponent, { ticket, lignes });
  }

  /** Export CSV de l'onglet affiché (séparateur « ; », ouvert directement par Excel) */
  exporter(): void {
    const admin = this.auth.isAdmin();
    const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR');
    const rows: (string | number)[][] = [];

    if (this.onglet === 'tickets') {
      rows.push(['Ticket', 'Date', 'Type', 'Montant', 'Reçu', 'Monnaie', 'Caissier', 'Statut', "Motif d'annulation"]);
      for (const t of this.ticketsFiltres()) {
        const a = this.cache.getAnnulation(t.id_ticket);
        rows.push([t.id_ticket, fmt(t.date_heure), t.type_vente, +t.montant_total, +t.montant_recu, +t.monnaie_rendue,
          t.nom_caissier, a ? 'Annulé' : 'Valide', a?.motif ?? '']);
      }
    } else if (this.onglet === 'articles') {
      rows.push(['Code', 'Article', 'Quantité (unités)', 'CA', ...(admin ? ['Coût', 'Bénéfice'] : [])]);
      for (const r of this.statsArticlesFiltres())
        rows.push([r.code, r.nom, r.qte, r.ca, ...(admin ? [r.cout, r.benefice] : [])]);
    } else {
      rows.push(['Date', 'Article', 'Type', 'Quantité', 'Référence', 'Motif']);
      for (const m of this.mouvementsFiltres())
        rows.push([fmt(m.date), this.nomArticle(m.code_article), this.typeLabel(m.type_mouvement), this.signe(m), m.reference ?? '', m.motif ?? '']);
    }

    const texte = '\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
    const blob = new Blob([texte], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `historique_${this.onglet}_${this.periode().label.replace(/[^\w]+/g, '_')}.csv`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  private buildMois(): MoisOption[] {
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
      return { label: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), year: d.getFullYear(), month: d.getMonth() + 1 };
    });
  }
}