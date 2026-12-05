// inventaires-list.component.ts — liste des inventaires, filtrable par date
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CacheService } from '../../../core/services/cache.service';
import { DataService } from '../../../core/services/data.service';
import { AuthService } from '../../../core/services/auth.service';
import { Inventaire } from '../../../core/models/supermarche.models';
import { UNITES } from '../../../core/models/referentiels.constants';
import { PaginationComponent } from '@shared/PaginationComponent';

const pad = (n: number) => String(n).padStart(2, '0');
const jourLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const norm = (s: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const PAGE = 10;

@Component({
  selector: 'app-inventaires-list',
  standalone: true,
  imports: [CommonModule, RouterLink, PaginationComponent],
  template: `
    <div class="container-fluid py-3">

      <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0">Inventaires</h4>
          <small class="text-muted">{{ liste().length }} inventaire(s) sur la période</small>
        </div>
        @if (auth.isGerant()) {
          <a routerLink="/inventaires/nouveau" class="btn btn-primary" style="min-height:44px;line-height:30px">
            <i class="fa-solid fa-clipboard-check me-1"></i>Nouvel inventaire
          </a>
        }
      </div>

      <!-- Filtres -->
      <div class="card mb-3">
        <div class="card-body">
          <div class="row g-2 align-items-end">
            <div class="col-6 col-md-3 col-xl-2">
              <label class="form-label small fw-semibold mb-1">Du</label>
              <input type="date" class="form-control" style="min-height:44px" [value]="debut()" (change)="setDebut($any($event.target).value)" />
            </div>
            <div class="col-6 col-md-3 col-xl-2">
              <label class="form-label small fw-semibold mb-1">Au</label>
              <input type="date" class="form-control" style="min-height:44px" [value]="fin()" (change)="setFin($any($event.target).value)" />
            </div>
            <div class="col-12 col-md-6 col-xl-4">
              <label class="form-label small fw-semibold mb-1">Rechercher</label>
              <input type="search" class="form-control" style="min-height:44px" placeholder="Article, code, utilisateur ou n° d'inventaire"
                     [value]="recherche()" (input)="setRecherche($any($event.target).value)" />
            </div>
            <div class="col-12 col-xl-4 d-flex flex-wrap gap-2">
              <button class="btn btn-outline-secondary" style="min-height:44px" (click)="preset('jour')">Aujourd'hui</button>
              <button class="btn btn-outline-secondary" style="min-height:44px" (click)="preset('7j')">7 jours</button>
              <button class="btn btn-outline-secondary" style="min-height:44px" (click)="preset('mois')">Ce mois</button>
              <button class="btn btn-outline-secondary" style="min-height:44px" (click)="preset('tout')">Tout</button>
            </div>
          </div>
        </div>
      </div>

      @if (etat() === 'chargement') {
        <div class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Chargement…</div>
      } @else if (etat() === 'erreur') {
        <div class="alert alert-warning">
          Historique indisponible (réseau).
          <button class="btn btn-link btn-sm p-0 ms-1" (click)="charger()">Réessayer</button>
        </div>
      }

      <div class="table-responsive rounded border">
        <table class="table align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th style="width:36px"></th><th>Date</th><th>N°</th><th>Par</th>
              <th>Articles comptés</th><th>Écarts</th>
              @if (auth.isAdmin()) { <th>Écart valorisé (estimé)</th> }
            </tr>
          </thead>
          <tbody>
            @for (i of pagines(); track i.id) {
              <tr style="cursor:pointer" (click)="basculer(i.id)">
                <td><i class="fa-solid small" [class.fa-chevron-down]="ouvert() !== i.id" [class.fa-chevron-up]="ouvert() === i.id"></i></td>
                <td class="small text-nowrap">{{ i.date | date:'dd/MM/yyyy HH:mm' }}</td>
                <td><code class="small">{{ i.id }}</code></td>
                <td class="small">{{ userNom(i.id_utilisateur) }}</td>
                <td class="small">{{ st(i.id).nb }}</td>
                <td>
                  <span class="badge" [class]="st(i.id).ecarts ? 'bg-warning text-dark' : 'bg-success'">
                    {{ st(i.id).ecarts ? st(i.id).ecarts + ' écart(s)' : 'Aucun écart' }}
                  </span>
                </td>
                @if (auth.isAdmin()) {
                  <td class="small fw-semibold" [class.text-danger]="st(i.id).valeur < 0" [class.text-success]="st(i.id).valeur > 0">
                    {{ st(i.id).valeur | number }} F
                  </td>
                }
              </tr>
              @if (ouvert() === i.id) {
                <tr>
                  <td colspan="7" class="bg-light p-3">
                    <table class="table table-sm mb-0 bg-white">
                      <thead><tr><th>Article</th><th>Stock système</th><th>Compté</th><th>Écart</th></tr></thead>
                      <tbody>
                        @for (l of i.lignes; track l.code_article) {
                          <tr>
                            <td class="small">{{ nomArticle(l.code_article) }} <code class="text-muted">{{ l.code_article }}</code></td>
                            <td class="small">{{ l.stock_theorique | number:'1.0-3' }} {{ symbole(l.code_article) }}</td>
                            <td class="small fw-semibold">{{ l.stock_compte | number:'1.0-3' }} {{ symbole(l.code_article) }}</td>
                            <td class="small fw-semibold" [class.text-danger]="ecart(l) < 0" [class.text-success]="ecart(l) > 0">
                              {{ ecart(l) > 0 ? '+' : '' }}{{ ecart(l) | number:'1.0-3' }}
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </td>
                </tr>
              }
            } @empty {
              @if (etat() === 'ok') {
                <tr><td colspan="7" class="text-center text-muted py-4">Aucun inventaire sur cette période.</td></tr>
              }
            }
          </tbody>
        </table>
      </div>
      <app-pagination [page]="page()" [total]="liste().length" [pageSize]="pageSize" (pageChange)="page.set($event)" />
    </div>
  `,
})
export class InventairesListComponent implements OnInit {
  protected auth = inject(AuthService);
  private cache = inject(CacheService);
  private data$ = inject(DataService);

  readonly pageSize = PAGE;
  etat = signal<'chargement' | 'ok' | 'erreur'>('chargement');
  debut = signal('');
  fin = signal('');
  recherche = signal('');
  ouvert = signal<string | null>(null);
  page = signal(0);

  ngOnInit(): void { this.charger(); }

  async charger(): Promise<void> {
    this.etat.set('chargement');
    try { await this.data$.chargerInventaires(); this.etat.set('ok'); }
    catch { this.etat.set('erreur'); }
  }

  private articlesIdx = computed(() => new Map(this.cache.getArticles().map(a => [a.code_article, a] as const)));
  nomArticle(code: string): string { return this.articlesIdx().get(code)?.nom ?? code; }
  symbole(code: string): string { return UNITES.find(u => u.id === this.articlesIdx().get(code)?.unite_stock_id)?.symbole ?? ''; }
  userNom(id?: string): string { return id ? this.cache.getUsers().find(u => u.id === id)?.nom ?? id : '—'; }
  ecart(l: { stock_theorique: number; stock_compte: number }): number { return Math.round((l.stock_compte - l.stock_theorique) * 1000) / 1000; }

  liste = computed(() => {
    const d = this.debut(), f = this.fin(), q = norm(this.recherche());
    const arts = this.articlesIdx();
    return this.cache.getInventaires()
      .filter(i => { const j = jourLocal(i.date); return (!d || j >= d) && (!f || j <= f); })
      .filter(i => !q
        || i.id.toLowerCase().includes(q)
        || norm(this.userNom(i.id_utilisateur)).includes(q)
        || i.lignes.some(l => l.code_article.includes(q) || norm(arts.get(l.code_article)?.nom ?? '').includes(q)))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  });

  pagines = computed(() => this.liste().slice(this.page() * PAGE, (this.page() + 1) * PAGE));

  // Statistiques par inventaire (calculées une fois par changement de liste)
  private stats = computed(() => {
    const arts = this.articlesIdx();
    const m = new Map<string, { nb: number; ecarts: number; valeur: number }>();
    for (const i of this.liste()) {
      let ecarts = 0, valeur = 0;
      for (const l of i.lignes) {
        const e = this.ecart(l);
        if (e !== 0) { ecarts++; valeur += e * (+(arts.get(l.code_article)?.prix_achat ?? 0)); }
      }
      m.set(i.id, { nb: i.lignes.length, ecarts, valeur: Math.round(valeur) });
    }
    return m;
  });
  st(id: string) { return this.stats().get(id) ?? { nb: 0, ecarts: 0, valeur: 0 }; }

  basculer(id: string): void { this.ouvert.set(this.ouvert() === id ? null : id); }
  setDebut(v: string) { this.debut.set(v); this.page.set(0); }
  setFin(v: string) { this.fin.set(v); this.page.set(0); }
  setRecherche(v: string) { this.recherche.set(v); this.page.set(0); }

  preset(p: 'jour' | '7j' | 'mois' | 'tout'): void {
    const now = new Date();
    const j = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (p === 'tout') { this.debut.set(''); this.fin.set(''); }
    else if (p === 'jour') { this.debut.set(j(now)); this.fin.set(j(now)); }
    else if (p === '7j') { const d = new Date(now); d.setDate(d.getDate() - 6); this.debut.set(j(d)); this.fin.set(j(now)); }
    else { this.debut.set(j(new Date(now.getFullYear(), now.getMonth(), 1))); this.fin.set(j(now)); }
    this.page.set(0);
  }
}