// fournisseurs-list.component.ts — gestion des fournisseurs
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CacheService } from '../../../core/services/cache.service';
import { DataService } from '../../../core/services/data.service';
import { AuthService } from '../../../core/services/auth.service';
import { StockService } from '../../../core/services/stock.service';
import { Fournisseur } from '../../../core/models/supermarche.models';
import { ModalService } from '@shared/components/modal.service';
import { PaginationComponent } from '@shared/PaginationComponent';
import { ConfirmModalComponent } from '../../../shared/components/confirm-modal/confirm-modal.component';
import { FournisseurModalComponent } from '../../../shared/components/fournisseur-modal/fournisseur-modal.component';

const norm = (s: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const PAGE = 10;

@Component({
  selector: 'app-fournisseurs-list',
  standalone: true,
  imports: [CommonModule, PaginationComponent],
  template: `
    <div class="container-fluid py-3">

      <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0">Fournisseurs</h4>
          <small class="text-muted">{{ fournisseurs().length }} fournisseur(s)</small>
        </div>
        @if (auth.isGerant()) {
          <button class="btn btn-primary" style="min-height:44px" (click)="nouveau()">
            <i class="fa-solid fa-plus me-1"></i>Nouveau fournisseur
          </button>
        }
      </div>

      @if (message()) { <div class="alert alert-success py-2 small">{{ message() }}</div> }
      @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }
      @if (etat() === 'erreur') {
        <div class="alert alert-warning py-2 small">
          Historique des approvisionnements indisponible (réseau).
          <button class="btn btn-link btn-sm p-0 ms-1" (click)="charger()">Réessayer</button>
        </div>
      }

      <input type="search" class="form-control mb-3" style="min-height:44px" placeholder="Rechercher un nom, un téléphone, une adresse…"
             [value]="recherche()" (input)="setRecherche($any($event.target).value)" />

      <div class="table-responsive rounded border">
        <table class="table align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th style="width:36px"></th><th>Nom</th><th>Téléphone</th><th>Adresse</th>
              <th>Approvisionnements</th><th>Dernier</th>
              @if (auth.isAdmin()) { <th>Total acheté</th> }
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (f of pagines(); track f.id) {
              <tr>
                <td>
                  <button class="btn btn-link p-0" style="min-width:36px;min-height:36px" (click)="basculer(f.id)" title="Historique">
                    <i class="fa-solid small" [class.fa-chevron-down]="ouvert() !== f.id" [class.fa-chevron-up]="ouvert() === f.id"></i>
                  </button>
                </td>
                <td class="fw-semibold">{{ f.nom }} <code class="small text-muted ms-1">{{ f.id }}</code></td>
                <td class="small">
                  @if (f.telephone) { <a [href]="'tel:' + f.telephone" class="text-decoration-none">{{ f.telephone }}</a> } @else { — }
                </td>
                <td class="small">{{ f.adresse || '—' }}</td>
                <td class="small">{{ st(f.id).nb }}</td>
                <td class="small text-nowrap">{{ st(f.id).dernier ? (st(f.id).dernier | date:'dd/MM/yyyy') : '—' }}</td>
                @if (auth.isAdmin()) { <td class="small">{{ st(f.id).total | number }} F</td> }
                <td class="text-end text-nowrap">
                  @if (auth.isGerant()) {
                    <button class="btn btn-outline-secondary" style="min-width:44px;min-height:44px" (click)="modifier(f)" title="Modifier">
                      <i class="fa-solid fa-pen"></i>
                    </button>
                  }
                  @if (auth.isAdmin()) {
                    <button class="btn btn-outline-danger ms-1" style="min-width:44px;min-height:44px" (click)="supprimer(f)" title="Supprimer">
                      <i class="fa-solid fa-trash"></i>
                    </button>
                  }
                </td>
              </tr>
              @if (ouvert() === f.id) {
                <tr>
                  <td colspan="8" class="bg-light p-3">
                    @if (derniers(f.id).length) {
                      <table class="table table-sm mb-0 bg-white">
                        <thead><tr><th>Date</th><th>Article</th><th>Ajouté au stock</th><th>Réf. BL</th>
                          @if (auth.isAdmin()) { <th>Montant</th> }</tr></thead>
                        <tbody>
                          @for (p of derniers(f.id); track p.id) {
                            <tr>
                              <td class="small text-nowrap">{{ p.date | date:'dd/MM/yyyy HH:mm' }}</td>
                              <td class="small">{{ nomArticle(p.code_article) }}</td>
                              <td class="small">+{{ p.quantite_initiale | number:'1.0-3' }}</td>
                              <td class="small">{{ p.reference || '—' }}</td>
                              @if (auth.isAdmin()) { <td class="small">{{ p.montant_total | number }} F</td> }
                            </tr>
                          }
                        </tbody>
                      </table>
                      @if (st(f.id).nb > 8) { <div class="form-text">Les 8 derniers sur {{ st(f.id).nb }}.</div> }
                    } @else {
                      <div class="small text-muted">Aucun approvisionnement enregistré pour ce fournisseur.</div>
                    }
                  </td>
                </tr>
              }
            } @empty {
              <tr><td colspan="8" class="text-center text-muted py-4">Aucun fournisseur.</td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pagination [page]="page()" [total]="fournisseurs().length" [pageSize]="pageSize" (pageChange)="page.set($event)" />
    </div>
  `,
})
export class FournisseursListComponent implements OnInit {
  protected auth = inject(AuthService);
  private cache = inject(CacheService);
  private data$ = inject(DataService);
  private stockSv = inject(StockService);
  private modal = inject(ModalService);

  readonly pageSize = PAGE;
  etat = signal<'chargement' | 'ok' | 'erreur'>('chargement');
  recherche = signal('');
  page = signal(0);
  ouvert = signal<string | null>(null);
  message = signal('');
  erreur = signal('');

  ngOnInit(): void { this.charger(); }

  async charger(): Promise<void> {
    this.etat.set('chargement');
    try { await this.data$.chargerAppros(); this.etat.set('ok'); }
    catch { this.etat.set('erreur'); }
  }

  fournisseurs = computed(() => {
    const q = norm(this.recherche());
    return this.cache.getFournisseurs()
      .filter(f => !q || norm(f.nom).includes(q) || norm(f.telephone ?? '').includes(q) || norm(f.adresse ?? '').includes(q))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  });
  pagines = computed(() => this.fournisseurs().slice(this.page() * PAGE, (this.page() + 1) * PAGE));

  private stats = computed(() => {
    const m = new Map<string, { nb: number; dernier: string; total: number }>();
    for (const p of this.cache.getAppros()) {
      if (!p.fournisseur_id || p.statut === 'ANNULE') continue;
      const s = m.get(p.fournisseur_id) ?? { nb: 0, dernier: '', total: 0 };
      s.nb++;
      s.total += +(p.montant_total ?? 0);
      if (String(p.date) > s.dernier) s.dernier = p.date;
      m.set(p.fournisseur_id, s);
    }
    return m;
  });
  st(id: string) { return this.stats().get(id) ?? { nb: 0, dernier: '', total: 0 }; }

  derniers(id: string) {
    return this.cache.getAppros().filter(p => p.fournisseur_id === id)
      .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8);
  }
  nomArticle(code: string): string { return this.cache.getArticles().find(a => a.code_article === code)?.nom ?? code; }

  setRecherche(v: string) { this.recherche.set(v); this.page.set(0); }
  basculer(id: string) { this.ouvert.set(this.ouvert() === id ? null : id); }

  private flash(msg: string) { this.message.set(msg); setTimeout(() => this.message.set(''), 3000); }

  async nouveau(): Promise<void> {
    const f = (await this.modal.open(FournisseurModalComponent, {})) as Fournisseur | undefined;
    if (f?.id) this.flash(`Fournisseur « ${f.nom} » créé.`);
  }

  async modifier(f: Fournisseur): Promise<void> {
    const r = (await this.modal.open(FournisseurModalComponent, { fournisseur: f })) as Fournisseur | undefined;
    if (r?.id) this.flash(`Fournisseur « ${r.nom} » mis à jour.`);
  }

  async supprimer(f: Fournisseur): Promise<void> {
    this.erreur.set('');
    const ok = await this.modal.open(ConfirmModalComponent, { titre: 'Supprimer un fournisseur', message: `Supprimer « ${f.nom} » ?` });
    if (!ok) return;
    try { await this.stockSv.supprimerFournisseur(f.id); this.flash('Fournisseur supprimé.'); }
    catch (e: any) { this.erreur.set(e?.message ?? 'Erreur.'); }
  }
}