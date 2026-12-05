// article-detail.component.ts — fiche détaillée d'un article
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CacheService } from '../../../core/services/cache.service';
import { DataService } from '../../../core/services/data.service';
import { AuthService } from '../../../core/services/auth.service';
import { PrixService } from '../../../core/services/prix.service';
import { Conditionnement, MouvementStock, TypeMouvement } from '../../../core/models/supermarche.models';
import { CATEGORIES, UNITES } from '../../../core/models/referentiels.constants';
import { ModalService } from '@shared/components/modal.service';
import { ArticleFormModalComponent } from '../article-form-modal/article-form-modal.component';
import { ApproModalComponent } from '../../../shared/components/appro-modal/appro-modal.component';
import { InventaireArticleModalComponent } from '@shared/components/inventaire-article-modal/inventaire-article-modal.component';

@Component({
  selector: 'app-article-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    @if (article(); as a) {
      <div>
        <div class="sm-topbar">
          <div>
            <h2 class="sm-page-title">{{ a.nom }}</h2>
            <p class="sm-page-sub">
              Code {{ a.code_article }}@if (categorie()) { · {{ categorie() }} }
              · Unité : {{ unite() ? unite()!.nom + ' (' + unite()!.symbole + ')' : 'non définie' }}
            </p>
          </div>
          <div class="d-flex gap-2">
            @if (auth.isGerant()) {
              <button class="btn btn-sm btn-primary" (click)="approvisionner()">
                <i class="fa-solid fa-arrow-up me-1"></i>Approvisionner
              </button>
              <!-- dans le bloc @if (auth.isGerant()) de l'en-tête, après le bouton Approvisionner -->
<button class="btn btn-sm btn-outline-warning" (click)="inventorier()">
  <i class="fa-solid fa-clipboard-check me-1"></i>Inventaire
</button>
              <button class="btn btn-sm btn-outline-secondary" (click)="modifier()">
                <i class="fa-solid fa-pen me-1"></i>Modifier
              </button>
            }
            <a routerLink="/catalogue" class="btn-sm-outline" style="font-size:12px;padding:7px 12px;text-decoration:none">
              <i class="fa-solid fa-arrow-left" style="margin-right:5px;font-size:11px"></i>Retour
            </a>
          </div>
        </div>

        <ul class="nav nav-tabs mb-3">
          <li class="nav-item">
            <button class="nav-link" [class.active]="onglet() === 'resume'" (click)="onglet.set('resume')">Résumé</button>
          </li>
          @if (auth.isGerant()) {
            <li class="nav-item">
              <button class="nav-link" [class.active]="onglet() === 'appros'" (click)="onglet.set('appros')">
                Approvisionnements <span class="badge bg-secondary ms-1">{{ appros().length }}</span>
              </button>
            </li>
            <li class="nav-item">
              <button class="nav-link" [class.active]="onglet() === 'mouvements'" (click)="onglet.set('mouvements')">Mouvements</button>
            </li>
          }
        </ul>

        <!-- ═══ RÉSUMÉ ═══ -->
        @if (onglet() === 'resume') {
          <div class="sm-section">
            <div class="sm-section-title">Informations</div>
            @if (a.description) { <p class="small mb-3">{{ a.description }}</p> }
            <div class="sm-g3 mb-3">
              <div>
                <div class="text-muted" style="font-size:11px">Stock actuel</div>
                <div class="fw-semibold">
                  {{ a.stock_actuel | number:'1.0-3' }} {{ symbole() }}
                  @if (niveau()) {
                    <span class="badge ms-1" [class]="niveau() === 'CRITIQUE' ? 'bg-danger' : 'bg-warning text-dark'" style="font-size:10px">
                      {{ niveau() === 'CRITIQUE' ? 'Rupture imminente' : 'Stock faible' }}
                    </span>
                  }
                </div>
              </div>
              <div>
                <div class="text-muted" style="font-size:11px">Seuil d'alerte</div>
                <div class="fw-semibold">{{ a.seuil_alerte | number:'1.0-3' }} {{ symbole() }}</div>
              </div>
              <div>
                <div class="text-muted" style="font-size:11px">Stock maximum</div>
                <div class="fw-semibold">{{ +a.stock_maximum ? (a.stock_maximum | number:'1.0-3') + ' ' + symbole() : '—' }}</div>
              </div>
            </div>
            <div class="sm-g3 mb-3">
              <div>
                <div class="text-muted" style="font-size:11px">Prix détail (1 unité)</div>
                <div class="fw-semibold">{{ a.prix_detail | number }} F</div>
              </div>
              <div>
                <div class="text-muted" style="font-size:11px">Prix gros (1 unité)</div>
                <div class="fw-semibold">{{ a.prix_grossiste | number }} F
                  <span class="text-muted fw-normal small">dès {{ a.qte_min_grossiste }} unité(s)</span></div>
              </div>
              @if (auth.isAdmin()) {
                <div>
                  <div class="text-muted" style="font-size:11px">Dernier prix d'achat (1 unité)</div>
                  <div class="fw-semibold">{{ +a.prix_achat ? (a.prix_achat | number:'1.0-2') + ' F' : '—' }}</div>
                </div>
              }
            </div>
            @if (auth.isAdmin() && +a.prix_achat > 0) {
              <div class="sm-g3">
                <div>
                  <div class="text-muted" style="font-size:11px">Marge détail</div>
                  <div class="fw-semibold">{{ margeVal() | number:'1.0-2' }} F ({{ margePct() }} %)</div>
                </div>
                <div>
                  <div class="text-muted" style="font-size:11px">Valeur du stock (au prix d'achat)</div>
                  <div class="fw-semibold">{{ valeurStock() | number }} F</div>
                </div>
              </div>
            }
          </div>

          <div class="sm-section">
            <div class="sm-section-title">Conditionnements</div>
            @if (!conds().length) {
              <div class="form-text">
                Aucun conditionnement enregistré : cet article se vend à l'unité de base.
                Enregistrez-le depuis la page de modification pour en créer.
              </div>
            } @else {
              <div class="table-responsive">
                <table class="table table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Nom</th><th>Facteur</th><th>Usage</th><th>P. détail</th><th>P. gros</th><th>Gros dès</th>
                      @if (auth.isAdmin()) { <th>P. achat</th> }
                      <th>Stock équiv.</th><th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of conds(); track c.id) {
                      <tr [class.text-muted]="c.statut === 'INACTIF'">
                        <td class="small fw-medium">{{ c.nom }}</td>
                        <td class="small">×{{ c.facteur_conversion }}</td>
                        <td class="small">{{ usageLabel(c.usage) }}</td>
                        <td class="small">{{ c.prix_detail | number }} F</td>
                        <td class="small">{{ c.prix_grossiste | number }} F</td>
                        <td class="small">{{ c.qte_min_grossiste }}</td>
                        @if (auth.isAdmin()) { <td class="small">{{ c.prix_achat | number }} F</td> }
                        <td class="small">{{ equiv(c) | number }}</td>
                        <td>
                          <span class="badge" [class]="c.statut === 'INACTIF' ? 'bg-secondary' : 'bg-success'" style="font-size:10px">
                            {{ c.statut === 'INACTIF' ? 'Inactif' : 'Actif' }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        }

        <!-- ═══ APPROVISIONNEMENTS ═══ -->
        @if (onglet() === 'appros' && auth.isGerant()) {
          <div class="sm-section">
            @if (approsEtat() === 'chargement') {
              <div class="small text-muted"><span class="spinner-border spinner-border-sm me-1"></span>Chargement de l'historique…</div>
            } @else if (approsEtat() === 'erreur') {
              <div class="alert alert-warning small">
                Historique indisponible (réseau).
                <button class="btn btn-link btn-sm p-0 ms-1" (click)="chargerAppros()">Réessayer</button>
              </div>
            }
            @if (appros().length) {
              <div class="small mb-2">
                Total reçu : <strong>{{ approsTotaux().unites | number:'1.0-3' }} {{ symbole() }}</strong>
                @if (auth.isAdmin()) { · Montant : <strong>{{ approsTotaux().montant | number }} F</strong> }
              </div>
            }
            <div class="table-responsive">
              <table class="table table-sm table-hover align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Date</th><th>Fournisseur</th><th>Réf. BL</th><th>Reçu</th><th>Ajouté au stock</th>
                    @if (auth.isAdmin()) { <th>Achat / unité</th><th>Montant</th> }
                    <th>Lot</th><th>Péremption</th><th>Par</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of appros(); track p.id) {
                    <tr [class.text-decoration-line-through]="p.statut === 'ANNULE'">
                      <td class="small text-nowrap">{{ p.date | date:'dd/MM/yyyy HH:mm' }}</td>
                      <td class="small">{{ fournisseurNom(p.fournisseur_id) }}</td>
                      <td class="small">{{ p.reference || '—' }}</td>
                      <td class="small">{{ p.quantite | number:'1.0-3' }} × {{ condNom(p.conditionnement_id) }}</td>
                      <td class="small fw-semibold">+{{ p.quantite_initiale | number:'1.0-3' }} {{ symbole() }}</td>
                      @if (auth.isAdmin()) {
                        <td class="small text-nowrap">{{ p.prix_achat_unitaire | number:'1.0-2' }} F</td>
                        <td class="small text-nowrap">{{ p.montant_total | number }} F</td>
                      }
                      <td class="small">{{ p.numero_lot || '—' }}</td>
                      <td class="small text-nowrap" [class]="classePeremption(p.date_peremption)">
                        {{ p.date_peremption ? (p.date_peremption | date:'dd/MM/yyyy') : '—' }}
                      </td>
                      <td class="small">{{ userNom(p.id_utilisateur) }}</td>
                    </tr>
                  } @empty {
                    @if (approsEtat() === 'ok') {
                      <tr><td colspan="10" class="text-center py-4 text-muted">Aucun approvisionnement enregistré pour cet article.</td></tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- ═══ MOUVEMENTS ═══ -->
        @if (onglet() === 'mouvements' && auth.isGerant()) {
          <div class="sm-section">
            <div class="d-flex align-items-center gap-2 mb-2">
              <label class="form-label small fw-semibold mb-0">Mois</label>
              <select class="form-select form-select-sm" style="width:auto" (change)="changerMois($any($event.target).value)">
                @for (m of mois; track m.cle) { <option [value]="m.cle" [selected]="m.cle === moisChoisi()">{{ m.label }}</option> }
              </select>
              @if (chargementMois()) { <span class="spinner-border spinner-border-sm text-secondary"></span> }
            </div>
            @if (erreurMois()) { <div class="alert alert-warning py-2 small">{{ erreurMois() }}</div> }

            <div class="small mb-2">
              Entrées : <strong class="text-success">+{{ totaux().entrees | number:'1.0-3' }}</strong> ·
              Ventes : <strong class="text-danger">−{{ totaux().sorties | number:'1.0-3' }}</strong> ·
              Corrections : <strong>{{ totaux().corrections | number:'1.0-3' }}</strong> {{ symbole() }}
            </div>

            <div class="table-responsive">
              <table class="table table-sm table-hover align-middle mb-0">
                <thead class="table-light">
                  <tr><th>Date</th><th>Type</th><th>Quantité</th><th>Référence</th><th>Motif</th><th>Par</th></tr>
                </thead>
                <tbody>
                  @for (m of mouvements(); track m.id) {
                    <tr>
                      <td class="small text-nowrap">{{ m.date | date:'dd/MM/yyyy HH:mm' }}</td>
                      <td><span class="badge {{ typeClass(m.type_mouvement) }}" style="font-size:10px">{{ typeLabel(m.type_mouvement) }}</span></td>
                      <td class="small fw-semibold" [class.text-success]="m.delta > 0" [class.text-danger]="m.delta < 0">
                        {{ m.delta > 0 ? '+' : '' }}{{ m.delta | number:'1.0-3' }} {{ symbole() }}
                      </td>
                      <td class="small">{{ m.reference || '—' }}</td>
                      <td class="small">{{ m.motif || '' }}</td>
                      <td class="small">{{ userNom(m.id_utilisateur) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="6" class="text-center py-4 text-muted">Aucun mouvement sur ce mois.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      </div>
    } @else {
      <div class="alert alert-warning">
        Article introuvable. <a routerLink="/catalogue">Retour au catalogue</a>
      </div>
    }
  `,
})
export class ArticleDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private cache = inject(CacheService);
  private data$ = inject(DataService);
  private prixSv = inject(PrixService);
  private modal = inject(ModalService);
  protected auth = inject(AuthService);

  readonly code = this.route.snapshot.paramMap.get('code') ?? '';
  onglet = signal<'resume' | 'appros' | 'mouvements'>('resume');

  // ── Article ────────────────────────────────────────────────────
  article = computed(() => this.cache.getArticles().find(a => a.code_article === this.code));
  conds = computed(() => this.cache.getConditionnementsArticle(this.code));
  niveau = computed(() => this.cache.alertes().find(x => x.code_article === this.code)?.niveau ?? null);
  unite = computed(() => UNITES.find(u => u.id === this.article()?.unite_stock_id));
  symbole = computed(() => this.unite()?.symbole ?? '');
  categorie = computed(() => CATEGORIES.find(c => c.id === this.article()?.categorie_id)?.nom ?? '');
  margeVal = computed(() => this.prixSv.margeValeur(+(this.article()?.prix_detail ?? 0), +(this.article()?.prix_achat ?? 0)));
  margePct = computed(() => this.prixSv.margePct(+(this.article()?.prix_detail ?? 0), +(this.article()?.prix_achat ?? 0)));
  valeurStock = computed(() => Math.round(+(this.article()?.stock_actuel ?? 0) * +(this.article()?.prix_achat ?? 0)));

  // ── Approvisionnements ─────────────────────────────────────────
  approsEtat = signal<'chargement' | 'ok' | 'erreur'>('chargement');
  appros = computed(() =>
    this.cache.getAppros()
      .filter(p => p.code_article === this.code)
      .sort((a, b) => String(b.date).localeCompare(String(a.date))));
  approsTotaux = computed(() => {
    let unites = 0, montant = 0;
    for (const p of this.appros()) if (p.statut !== 'ANNULE') { unites += +p.quantite_initiale || 0; montant += +(p.montant_total ?? 0); }
    return { unites, montant };
  });

  // ── Mouvements (mois courant en mémoire, autres mois à la demande) ──
  readonly mois = (() => {
    const out: { cle: string; label: string; y: number; m: number }[] = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({
        cle: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
        y: d.getFullYear(), m: d.getMonth() + 1,
      });
    }
    return out;
  })();
  moisChoisi = signal(this.mois[0].cle);
  private chargesMois = signal<Record<string, MouvementStock[]>>({});
  chargementMois = signal(false);
  erreurMois = signal('');

  mouvements = computed(() => {
    const cle = this.moisChoisi();
    const src: MouvementStock[] = cle === this.mois[0].cle ? this.cache.getMouvements() : (this.chargesMois()[cle] ?? []);
    return src
      .filter(m => m.code_article === this.code)
      .map(m => { const q = +m.quantite || 0; return { ...m, delta: m.type_mouvement === 'SORTIE_VENTE' ? -q : q }; })
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  });
  totaux = computed(() => {
    let entrees = 0, sorties = 0, corrections = 0;
    for (const m of this.mouvements()) {
      if (m.type_mouvement === 'ENTREE') entrees += m.delta;
      else if (m.type_mouvement === 'SORTIE_VENTE') sorties -= m.delta;
      else corrections += m.delta;
    }
    return { entrees, sorties, corrections };
  });

  ngOnInit(): void {
    if (this.auth.isGerant()) this.chargerAppros();
  }

  async chargerAppros(): Promise<void> {
    this.approsEtat.set('chargement');
    try { await this.data$.chargerAppros(); this.approsEtat.set('ok'); }
    catch { this.approsEtat.set('erreur'); }
  }

  async changerMois(cle: string): Promise<void> {
    this.moisChoisi.set(cle);
    this.erreurMois.set('');
    if (cle === this.mois[0].cle || this.chargesMois()[cle]) return;
    const m = this.mois.find(x => x.cle === cle)!;
    this.chargementMois.set(true);
    try {
      const l = await this.data$.loadMouvementsMois(m.y, m.m);
      this.chargesMois.update(o => ({ ...o, [cle]: l }));
    } catch {
      this.erreurMois.set('Impossible de charger ce mois (feuille absente ou réseau).');
    } finally {
      this.chargementMois.set(false);
    }
  }

  // ── Actions ────────────────────────────────────────────────────
  approvisionner(): void {
    const a = this.article();
    if (a) this.modal.open(ApproModalComponent, { code_article: a.code_article, nom_article: a.nom, prix_detail: a.prix_detail });
  }
  modifier(): void { this.modal.open(ArticleFormModalComponent, { article: this.article() }); }

  // ── Helpers d'affichage ────────────────────────────────────────
  equiv(c: Conditionnement): number {
    return Math.floor(+(this.article()?.stock_actuel ?? 0) / (+c.facteur_conversion || 1));
  }
  usageLabel(u?: string): string { return u === 'ACHAT' ? 'Achat' : u === 'VENTE' ? 'Vente' : 'Achat + vente'; }
  fournisseurNom(id?: string): string { return id ? this.cache.getFournisseurs().find(f => f.id === id)?.nom ?? id : '—'; }
  condNom(id?: string): string { return (id && this.cache.getConditionnements().find(c => c.id === id)?.nom) || 'Unité'; }
  userNom(id?: string): string { return id ? this.cache.getUsers().find(u => u.id === id)?.nom ?? id : '—'; }
  classePeremption(d?: string): string {
    if (!d) return '';
    const jours = (new Date(d).getTime() - Date.now()) / 86_400_000;
    return jours < 0 ? 'text-danger fw-semibold' : jours <= 30 ? 'text-warning fw-semibold' : '';
  }
  typeLabel(t: TypeMouvement): string { return t === 'ENTREE' ? 'Entrée' : t === 'SORTIE_VENTE' ? 'Vente' : 'Correction'; }
  typeClass(t: TypeMouvement): string { return t === 'ENTREE' ? 'bg-success' : t === 'SORTIE_VENTE' ? 'bg-secondary' : 'bg-warning text-dark'; }
inventorier(): void {
  const a = this.article();
  if (a) this.modal.open(InventaireArticleModalComponent, { code_article: a.code_article });
}
}