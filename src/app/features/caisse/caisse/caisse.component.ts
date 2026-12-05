// caisse.component.ts — caisse POS (tablette + PC)
import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { CacheService } from '../../../core/services/cache.service';
import { AuthService } from '../../../core/services/auth.service';
import { BeepService } from '../../../core/services/beep.service';
import { PrixService } from '../../../core/services/prix.service';
import { VenteService } from '../../../core/services/vente.service';
import { ScanService } from '../../../core/services/ScanService';
import { Article, Conditionnement, LignePanier, TypeVente } from '../../../core/models/supermarche.models';
import { UNITES } from '../../../core/models/referentiels.constants';
import { ModalService } from '@shared/components/modal.service';
import { ConfirmModalComponent } from '../../../shared/components/confirm-modal/confirm-modal.component';
import { CondVenteModalComponent } from '../../../shared/components/cond-vente-modal/cond-vente-modal.component';
import { BarcodeScannerComponent } from '../components/BarcodeScannerComponent';

const norm = (s: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

@Component({
  selector: 'app-caisse',
  standalone: true,
  imports: [CommonModule, FormsModule, BarcodeScannerComponent],
  template: `
    <div class="container-fluid py-3">

      <!-- En-tête -->
      <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0">Caisse</h4>
          <small class="text-muted">Vente n° {{ numeroTicket() }} · {{ auth.user()?.nom }}</small>
        </div>
        <div class="btn-group" role="group" aria-label="Mode de lecture">
          <button class="btn" style="min-height:44px"
                  [class.btn-info]="scanSv.mode() === 'usb'" [class.btn-outline-secondary]="scanSv.mode() !== 'usb'"
                  (click)="scanSv.forceMode('usb')" title="Lecteur USB ou saisie au clavier">
            <i class="fa-solid fa-barcode me-1"></i>Scanner / clavier
          </button>
          <button class="btn" style="min-height:44px"
                  [class.btn-success]="scanSv.mode() === 'camera'" [class.btn-outline-secondary]="scanSv.mode() !== 'camera'"
                  (click)="scanSv.forceMode('camera')" title="Lire les codes avec la caméra">
            <i class="fa-solid fa-camera me-1"></i>Caméra
          </button>
        </div>
      </div>

      <div class="row g-3">

        <!-- ═══ Colonne gauche : scan + panier ═══ -->
        <div class="col-md-7 col-xl-8">

          <!-- Type de vente -->
          <div class="btn-group w-100 mb-3" role="group">
            <button type="button" class="btn btn-lg fw-semibold"
                    [class.btn-success]="typeVente() === 'DETAIL'" [class.btn-outline-success]="typeVente() !== 'DETAIL'"
                    (click)="setType('DETAIL')">
              <i class="fa-solid fa-user me-1"></i>Vente détail
            </button>
            <button type="button" class="btn btn-lg fw-semibold"
                    [class.btn-info]="typeVente() === 'GROSSISTE'" [class.btn-outline-info]="typeVente() !== 'GROSSISTE'"
                    (click)="setType('GROSSISTE')">
              <i class="fa-solid fa-truck me-1"></i>Vente grossiste
            </button>
          </div>
          @if (typeVente() === 'GROSSISTE') {
            <div class="alert alert-info py-2 small mb-3">
              <i class="fa-solid fa-circle-info me-1"></i>
              Le tarif grossiste s'applique dès que la quantité atteint le seuil de l'article (indiqué sur chaque ligne).
            </div>
          }

          <!-- Saisie / recherche -->
          <div class="position-relative mb-2">
            <div class="input-group input-group-lg">
              <span class="input-group-text"><i class="fa-solid fa-barcode"></i></span>
              <input #scanInput type="text" class="form-control"
                     [ngModel]="saisie()" (ngModelChange)="onSaisie($event)"
                     placeholder="Scanner, saisir un code (3 à 8 chiffres) ou un nom…"
                     (keydown.enter)="entrer()"
                     (keydown.arrowdown)="naviguer(1, $event)" (keydown.arrowup)="naviguer(-1, $event)"
                     (keydown.escape)="viderSaisie()" autocomplete="off" />
              @if (saisie()) {
                <button class="btn btn-outline-secondary px-3" (click)="viderSaisie()" title="Effacer"><i class="fa-solid fa-xmark"></i></button>
              }
              <button class="btn btn-success px-4" (click)="entrer()" title="Ajouter"><i class="fa-solid fa-plus"></i></button>
            </div>

            @if (resultats().length) {
              <div class="list-group shadow position-absolute w-100" style="z-index:1040;max-height:340px;overflow:auto">
                @for (a of resultats(); track a.code_article; let i = $index) {
                  <button type="button" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center py-2"
                          style="min-height:56px" [class.active]="i === actif()" (click)="choisir(a)">
                    <div style="min-width:0">
                      <div class="fw-semibold text-truncate">{{ a.nom }}</div>
                      <small class="opacity-75">{{ a.code_article }}</small>
                    </div>
                    <div class="text-end ms-2 flex-shrink-0">
                      <div class="fw-semibold">{{ a.prix_detail | number }} F</div>
                      <small [class.text-danger]="+a.stock_actuel <= 0">Stock {{ a.stock_actuel | number:'1.0-3' }} {{ symbole(a) }}</small>
                    </div>
                  </button>
                }
              </div>
            }
          </div>

          <!-- Quantité avant ajout -->
          <div class="d-flex align-items-center gap-3 mb-2 p-2 bg-light rounded">
            <label class="small fw-semibold mb-0">Quantité</label>
            <input type="number" inputmode="decimal" step="any" min="0" class="form-control" style="width:100px;height:44px"
                   [ngModel]="quantite()" (ngModelChange)="quantite.set($event)" />
            <span class="small text-muted">S'applique au prochain article ajouté (décimales possibles pour le vrac)</span>
          </div>

          @if (scanSv.mode() === 'camera') { <div class="mb-3"><app-barcode-scanner /></div> }

          <!-- Notification -->
          <div style="min-height:44px">
            @if (notif()) {
              <div class="alert py-2 mb-2 small fw-semibold" [class.alert-success]="!notifErreur()" [class.alert-danger]="notifErreur()">
                <i class="fa-solid {{ notifErreur() ? 'fa-circle-xmark' : 'fa-check' }} me-1"></i>{{ notif() }}
              </div>
            }
          </div>

          <!-- Panier -->
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="fw-semibold">Panier <span class="badge bg-secondary ms-1">{{ nbArticles() }}</span></span>
            @if (panier().length) {
              <button class="btn btn-outline-danger" style="min-height:44px" (click)="vider()">
                <i class="fa-solid fa-trash me-1"></i>Vider
              </button>
            }
          </div>

          @if (!panier().length) {
            <div class="border rounded p-4 text-center text-muted">
              <i class="fa-solid fa-cart-shopping fa-2x mb-2 d-block opacity-25"></i>
              Panier vide — scannez un article, ou tapez un code ou un nom
            </div>
          } @else {
            <div class="border rounded overflow-hidden">
              @for (l of panier(); track cle(l.article.code_article, l.conditionnement)) {
                <div class="pos-ligne border-bottom p-2">
                  <div class="d-flex align-items-center gap-2">
                    <div class="rounded-2 d-flex align-items-center justify-content-center flex-shrink-0"
                         style="width:40px;height:40px;font-size:11px;font-weight:600;background:#E1F5EE;color:#0F6E56">
                      {{ l.article.nom.substring(0,2).toUpperCase() }}
                    </div>
                    <div class="flex-grow-1" style="min-width:0">
                      <div class="fw-semibold text-truncate">{{ l.article.nom }}</div>
                      <div class="small text-muted">
                        {{ l.prix_unitaire | number }} F{{ l.conditionnement ? ' / ' + l.conditionnement.nom : '' }}
                        <span class="badge {{ l.tarif === 'GROSSISTE' ? 'bg-info text-dark' : 'bg-secondary' }}">
                          {{ l.tarif === 'GROSSISTE' ? 'Gros' : 'Détail' }}
                        </span>
                        @if (facteur(l.conditionnement) !== 1) { · = {{ unites(l) | number:'1.0-3' }} {{ symbole(l.article) }} }
                        @if (aSeuil(l)) { <span class="text-info">· gros dès {{ seuil(l) }}</span> }
                      </div>
                    </div>
                    <div class="d-flex align-items-center gap-1">
                      <button class="btn btn-outline-secondary pos-btn" (click)="changerQte(l, -1)">−</button>
                      <input type="number" inputmode="decimal" step="any" min="0"
                             class="form-control text-center fw-semibold" style="width:76px;height:44px"
                             [value]="l.quantite" (change)="setQte(l, $any($event.target))" />
                      <button class="btn btn-outline-secondary pos-btn" (click)="changerQte(l, 1)">+</button>
                    </div>
                    <div class="fw-bold text-end" style="min-width:96px">{{ l.sous_total | number }} F</div>
                    <button class="btn btn-outline-danger pos-btn" (click)="supprimer(l)" title="Retirer"><i class="fa-solid fa-xmark"></i></button>
                  </div>

                  @if (condsVente(l.article.code_article).length > 1 || auth.isGerant()) {
                    <div class="d-flex flex-wrap gap-1 mt-2" style="padding-left:48px">
                      @for (c of condsVente(l.article.code_article); track c.id) {
                        <button class="btn btn-sm pos-chip"
                                [class.btn-success]="l.conditionnement?.id === c.id"
                                [class.btn-outline-secondary]="l.conditionnement?.id !== c.id"
                                (click)="changerCond(l, c)">
                          {{ c.nom }} <span class="opacity-75">×{{ c.facteur_conversion }}</span>
                        </button>
                      }
                      @if (auth.isGerant()) {
                        <button class="btn btn-sm btn-outline-primary pos-chip" (click)="nouveauCond(l)" title="Créer un conditionnement">
                          <i class="fa-solid fa-plus"></i> Conditionnement
                        </button>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>

        <!-- ═══ Colonne droite : paiement ═══ -->
        <div class="col-md-5 col-xl-4">
          <div class="pos-sticky">

            @if (derniere(); as d) {
              <div class="alert alert-success mb-3">
                <div class="d-flex justify-content-between align-items-start">
                  <div>
                    <div class="fw-bold"><i class="fa-solid fa-circle-check me-1"></i>Vente enregistrée</div>
                    <small>{{ d.id }}</small>
                  </div>
                  <button type="button" class="btn-close" (click)="derniere.set(null)"></button>
                </div>
                <div class="fw-bold mt-2" style="font-size:2rem">{{ d.monnaie | number }} F</div>
                <div class="small">Monnaie à rendre (reçu {{ d.recu | number }} F pour {{ d.total | number }} F)</div>
                <button class="btn btn-outline-dark mt-2" style="min-height:44px" (click)="imprimer(d.id)">
                  <i class="fa-solid fa-print me-1"></i>Imprimer le reçu
                </button>
              </div>
            }

            <div class="card mb-3">
              <div class="card-body">
                <div class="d-flex justify-content-between text-muted small">
                  <span>{{ nbArticles() }} ligne(s)</span>
                  <span>{{ typeVente() === 'DETAIL' ? 'Détail' : 'Grossiste' }}</span>
                </div>
                <div class="d-flex justify-content-between align-items-baseline mt-1">
                  <span class="fw-semibold">TOTAL</span>
                  <span class="fw-bold" style="font-size:2rem">{{ total() | number }} F</span>
                </div>
                <hr class="my-3">

                <label class="form-label small fw-semibold">
                  Montant reçu (F) <span class="text-muted fw-normal d-none d-lg-inline">· F4</span>
                </label>
                <input #montantInput type="number" inputmode="numeric" min="0" class="form-control form-control-lg"
                       placeholder="Vide = montant exact"
                       [ngModel]="montantRecu() || null" (ngModelChange)="montantRecu.set($event || 0)"
                       (keydown.enter)="valider()" />

                @if (total() > 0) {
                  <div class="d-flex flex-wrap gap-2 mt-2">
                    <button class="btn btn-outline-secondary pos-chip" (click)="montantRecu.set(total())">Exact</button>
                    @for (b of billets(); track b) {
                      <button class="btn btn-outline-secondary pos-chip" (click)="montantRecu.set(b)">{{ b | number }}</button>
                    }
                  </div>
                }

                @if (montantRecu() > 0) {
                  <div class="mt-3 d-flex justify-content-between align-items-baseline">
                    @if (monnaie() >= 0) {
                      <span class="text-muted">Monnaie à rendre</span>
                      <span class="fw-bold text-success" style="font-size:1.5rem">{{ monnaie() | number }} F</span>
                    } @else {
                      <span class="text-danger">Il manque</span>
                      <span class="fw-bold text-danger" style="font-size:1.5rem">{{ -monnaie() | number }} F</span>
                    }
                  </div>
                }
              </div>
            </div>

            <button class="btn btn-success btn-lg w-100 fw-semibold" style="min-height:64px"
                    [disabled]="!panier().length || saving() || insuffisant()" (click)="valider()">
              @if (saving()) { <span class="spinner-border spinner-border-sm me-2"></span> }
              <i class="fa-solid fa-check me-2"></i>Valider · {{ total() | number }} F
              <span class="small opacity-75 d-none d-lg-inline ms-1">(F9)</span>
            </button>
            <button class="btn btn-outline-danger w-100 mt-2" style="min-height:44px" [disabled]="!panier().length" (click)="vider()">
              Annuler la vente
            </button>
            <div class="small text-muted mt-2 d-none d-lg-block">F2 : scan · F4 : montant reçu · F9 : valider</div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .pos-btn  { min-width: 44px; min-height: 44px; }
    .pos-chip { min-height: 40px; }
    .pos-ligne:last-child { border-bottom: 0 !important; }
    .pos-sticky { position: sticky; top: 12px; }
    @media (max-width: 767.98px) { .pos-sticky { position: static; } }
  `],
})
export class CaisseComponent implements OnInit, OnDestroy {
  protected auth = inject(AuthService);
  protected scanSv = inject(ScanService);
  private cache = inject(CacheService);
  private beep = inject(BeepService);
  private prixSv = inject(PrixService);
  private venteSv = inject(VenteService);
  private modal = inject(ModalService);
  private router = inject(Router);
  private scanSub?: Subscription;
  private readonly tactile = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  @ViewChild('scanInput') scanInput?: ElementRef<HTMLInputElement>;
  @ViewChild('montantInput') montantInput?: ElementRef<HTMLInputElement>;

  saisie = signal('');
  actif = signal(0);
  quantite = signal(1);
  typeVente = signal<TypeVente>('DETAIL');
  montantRecu = signal(0);
  saving = signal(false);
  notif = signal('');
  notifErreur = signal(false);
  derniere = signal<{ id: string; total: number; recu: number; monnaie: number } | null>(null);

  private _panier = signal<LignePanier[]>([]);
  panier = this._panier.asReadonly();

  total = computed(() => this._panier().reduce((s, l) => s + l.sous_total, 0));
  monnaie = computed(() => this.montantRecu() - this.total());
  insuffisant = computed(() => this.montantRecu() > 0 && this.montantRecu() < this.total());
  nbArticles = computed(() => this._panier().length);
  numeroTicket = computed(() => String(this.cache.getTickets().length + 1).padStart(5, '0'));

  // Billets proposés : premier billet ≥ total pour chaque pas courant
  billets = computed(() => {
    const t = this.total();
    if (!t) return [];
    const s = new Set<number>();
    for (const pas of [500, 1000, 2000, 5000, 10000]) { const v = Math.ceil(t / pas) * pas; if (v > t) s.add(v); }
    return [...s].sort((a, b) => a - b).slice(0, 4);
  });

  resultats = computed(() => {
    const q = norm(this.saisie());
    if (q.length < 2) return [];
    return this.cache.getArticles()
      .filter(a => norm(a.nom).includes(q) || a.code_article.startsWith(q))
      .slice(0, 8);
  });

  // Conditionnements de vente actifs, par article (stable tant que le cache ne change pas)
  private condsVenteMap = computed(() => {
    const m = new Map<string, Conditionnement[]>();
    for (const c of this.cache.getConditionnements()) {
      if (c.statut === 'INACTIF' || c.usage === 'ACHAT') continue;
      const l = m.get(c.code_article);
      if (l) l.push(c); else m.set(c.code_article, [c]);
    }
    return m;
  });
  condsVente(code: string): Conditionnement[] { return this.condsVenteMap().get(code) ?? []; }

  ngOnInit(): void {
    this.scanSub = this.scanSv.scan$.subscribe(code => this.ajouterParCode(code));
    this.refocus();
  }
  ngOnDestroy(): void { this.scanSub?.unsubscribe(); }

  // ── Raccourcis clavier (PC) ────────────────────────────────────
  @HostListener('window:keydown', ['$event'])
  onTouche(e: KeyboardEvent): void {
    if (e.key === 'F2') { e.preventDefault(); this.scanInput?.nativeElement.focus(); this.scanInput?.nativeElement.select(); }
    else if (e.key === 'F4') { e.preventDefault(); this.montantInput?.nativeElement.focus(); this.montantInput?.nativeElement.select(); }
    else if (e.key === 'F9') { e.preventDefault(); this.valider(); }
  }

  // ── Saisie / recherche ─────────────────────────────────────────
  onSaisie(v: string): void { this.saisie.set(v ?? ''); this.actif.set(0); }

  naviguer(delta: number, ev: Event): void {
    const n = this.resultats().length;
    if (!n) return;
    ev.preventDefault();
    this.actif.set((this.actif() + delta + n) % n);
  }

  viderSaisie(): void { this.saisie.set(''); this.actif.set(0); this.refocus(); }

  entrer(): void {
    const raw = this.saisie().trim();
    if (!raw) return;
    const exact = this.cache.getArticles().find(a => a.code_article === raw);
    if (exact) { this.ajouterArticle(exact, undefined, raw); this.viderSaisie(); return; }
    const r = this.resultats();
    if (r.length) { this.ajouterArticle(r[Math.min(this.actif(), r.length - 1)]); this.viderSaisie(); return; }
    this.afficherNotif(`Article introuvable : « ${raw} »`, true);
    this.scanInput?.nativeElement.select();
  }

  choisir(a: Article): void { this.ajouterArticle(a); this.viderSaisie(); }

  private ajouterParCode(code: string): void {
    const c = code.trim();
    const a = this.cache.getArticles().find(x => x.code_article === c);
    if (!a) { this.afficherNotif(`Article introuvable : « ${c} »`, true); return; }
    this.ajouterArticle(a, undefined, c);
  }

  // ── Panier ─────────────────────────────────────────────────────
  cle(code: string, c?: Conditionnement): string { return `${code}|${c?.id ?? ''}`; }
  facteur(c?: Conditionnement): number { return +(c?.facteur_conversion??1) || 1; }
  unites(l: LignePanier): number { return this.venteSv.quantiteStock(l); }

  symbole(a: Article): string { return UNITES.find(u => u.id === a.unite_stock_id)?.symbole ?? ''; }
  private decimalOk(a: Article): boolean {
    const t = UNITES.find(u => u.id === a.unite_stock_id)?.type;
    return t === 'POIDS' || t === 'VOLUME';
  }

  aSeuil(l: LignePanier): boolean { return this.typeVente() === 'GROSSISTE' && l.tarif !== 'GROSSISTE'; }
  seuil(l: LignePanier): number {
    const c = l.conditionnement;
    return +(c?.qte_min_grossiste??0) || this.prixSv.prixConditionnement(l.article, this.facteur(c)).qte_min_grossiste;
  }

  private condParDefaut(a: Article): Conditionnement | undefined {
    const l = this.condsVente(a.code_article);
    return l.find(c => +c.facteur_conversion === 1) ?? l[0];
  }

  private articleFrais(a: Article): Article {
    return this.cache.getArticles().find(x => x.code_article === a.code_article) ?? a;
  }

  // Unités de stock déjà demandées pour cet article (toutes lignes, hors ligne ignorée)
  private unitesPanier(code: string, ...sauf: (LignePanier | undefined)[]): number {
    return this._panier()
      .filter(l => l.article.code_article === code && !sauf.includes(l))
      .reduce((s, l) => s + this.venteSv.quantiteStock(l), 0);
  }

  private notifStock(a: Article): void {
    this.afficherNotif(`Stock insuffisant pour ${a.nom} : ${+a.stock_actuel} ${this.symbole(a)} disponible(s)`, true);
  }

  private qteValide(a: Article, q: number): boolean {
    if (!(q > 0)) { this.afficherNotif('Quantité invalide.', true); return false; }
    if (!this.decimalOk(a) && !Number.isInteger(q)) {
      this.afficherNotif(`Quantité entière requise pour ${a.nom}.`, true);
      return false;
    }
    return true;
  }

  ajouterArticle(article: Article, cond?: Conditionnement, code?: string): void {
    const art = this.articleFrais(article);
    const qte = this.venteSv.arrondirQte(this.quantite() || 1);
    if (!this.qteValide(art, qte)) { this.quantite.set(1); return; }

    const c = cond ?? this.condParDefaut(art);
    const exist = this._panier().find(l => this.cle(l.article.code_article, l.conditionnement) === this.cle(art.code_article, c));
    if (this.unitesPanier(art.code_article) + qte * this.facteur(c) > +art.stock_actuel + 1e-9) {
      this.notifStock(art); this.quantite.set(1); return;
    }

    const ligne = this.venteSv.ligne(art, (exist?.quantite ?? 0) + qte, this.typeVente(), c, code ?? exist?.code_barre_scanne);
    this._panier.update(p => exist ? p.map(l => l === exist ? ligne : l) : [...p, ligne]);
    this.derniere.set(null);
    this.beep.beep();
    this.afficherNotif(`+${qte} × ${art.nom}`);
    this.quantite.set(1);
  }

  private appliquerQte(l: LignePanier, q: number): boolean {
    q = this.venteSv.arrondirQte(q);
    const art = this.articleFrais(l.article);
    if (!this.qteValide(art, q)) return false;
    if (this.unitesPanier(art.code_article, l) + q * this.facteur(l.conditionnement) > +art.stock_actuel + 1e-9) {
      this.notifStock(art); return false;
    }
    const nl = this.venteSv.ligne(art, q, this.typeVente(), l.conditionnement, l.code_barre_scanne);
    this._panier.update(p => p.map(x => x === l ? nl : x));
    return true;
  }

  changerQte(l: LignePanier, delta: number): void {
    const q = l.quantite + delta;
    if (q <= 0) { this.supprimer(l); return; }
    this.appliquerQte(l, q);
  }

  setQte(l: LignePanier, el: HTMLInputElement): void {
    const q = parseFloat(String(el.value).replace(',', '.'));
    if (!this.appliquerQte(l, q)) el.value = String(l.quantite);   // valeur refusée : on restaure
  }

  changerCond(l: LignePanier, c?: Conditionnement): void {
    if ((l.conditionnement?.id ?? '') === (c?.id ?? '')) return;
    const code = l.article.code_article;
    const autre = this._panier().find(x => x !== l && x.article.code_article === code && (x.conditionnement?.id ?? '') === (c?.id ?? ''));
    const qte = this.venteSv.arrondirQte(l.quantite + (autre?.quantite ?? 0));
    const art = this.articleFrais(l.article);
    if (this.unitesPanier(code, l, autre) + qte * this.facteur(c) > +art.stock_actuel + 1e-9) { this.notifStock(art); return; }
    const nl = this.venteSv.ligne(art, qte, this.typeVente(), c, l.code_barre_scanne);
    this._panier.update(p => p.filter(x => x !== autre).map(x => x === l ? nl : x));
  }

  async nouveauCond(l: LignePanier): Promise<void> {
    const c = (await this.modal.open(CondVenteModalComponent, {
      code_article: l.article.code_article, nom_article: l.article.nom,
    })) as Conditionnement | undefined;
    if (c?.id) this.changerCond(l, c);
  }

  supprimer(l: LignePanier): void { this._panier.update(p => p.filter(x => x !== l)); }

  setType(t: TypeVente): void {
    this.typeVente.set(t);
    this._panier.update(p => this.venteSv.recalculer(p, t));
  }

  async vider(): Promise<void> {
    if (!this._panier().length) { this.montantRecu.set(0); return; }
    const ok = await this.modal.open(ConfirmModalComponent, {
      titre: 'Annuler la vente', message: 'Vider le panier et annuler cette vente ?',
    });
    if (ok) this.reinitialiser();
  }

  private reinitialiser(): void {
    this._panier.set([]);
    this.montantRecu.set(0);
    this.quantite.set(1);
    this.viderSaisie();
  }

  // ── Validation ─────────────────────────────────────────────────
  async valider(): Promise<void> {
    if (!this._panier().length || this.saving()) return;
    const recu = this.montantRecu() || this.total();
    if (recu < this.total()) { this.afficherNotif('Montant reçu insuffisant.', true); return; }

    this.saving.set(true);
    try {
      const t = await this.venteSv.valider(this._panier(), this.typeVente(), recu);
      this.derniere.set({ id: t.id_ticket, total: t.montant_total, recu: t.montant_recu, monnaie: t.monnaie_rendue });
      this.reinitialiser();
    } catch (err: any) {
      this.afficherNotif(err?.message ?? "Erreur lors de l'enregistrement de la vente", true);
    } finally {
      this.saving.set(false);
    }
  }

  imprimer(id: string): void { this.router.navigate(['/recu', id]); }

  // ── Utilitaires ────────────────────────────────────────────────
  // Sur tablette on ne force pas le focus (le clavier à l'écran s'ouvrirait en permanence)
  private refocus(): void {
    if (this.tactile) return;
    setTimeout(() => this.scanInput?.nativeElement.focus(), 50);
  }

  private notifTimer: any;
  private afficherNotif(msg: string, erreur = false): void {
    this.notif.set(msg);
    this.notifErreur.set(erreur);
    clearTimeout(this.notifTimer);
    this.notifTimer = setTimeout(() => this.notif.set(''), 4000);
  }
}