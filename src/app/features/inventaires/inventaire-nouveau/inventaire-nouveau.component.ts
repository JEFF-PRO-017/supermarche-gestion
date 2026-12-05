// inventaire-nouveau.component.ts — saisie d'un inventaire
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { CacheService } from '../../../core/services/cache.service';
import { AuthService } from '../../../core/services/auth.service';
import { BeepService } from '../../../core/services/beep.service';
import { ScanService } from '../../../core/services/ScanService';
import { LigneInventaireSaisie, StockService } from '../../../core/services/stock.service';
import { Article } from '../../../core/models/supermarche.models';
import { CATEGORIES, UNITES } from '../../../core/models/referentiels.constants';
import { ModalService } from '@shared/components/modal.service';
import { ConfirmModalComponent } from '../../../shared/components/confirm-modal/confirm-modal.component';
import { BarcodeScannerComponent } from '../../caisse/components/BarcodeScannerComponent';

const CLE_BROUILLON = 'sm_inventaire_brouillon';
const MAX_LIGNES = 800;           // une cellule Sheets contient tout l'inventaire
const norm = (s: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

@Component({
  selector: 'app-inventaire-nouveau',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BarcodeScannerComponent],
  template: `
    <div class="container-fluid py-3">

      <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0">Nouvel inventaire</h4>
          <small class="text-muted">Scannez ou cherchez un article, puis saisissez la quantité comptée</small>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <div class="btn-group" role="group">
            <button class="btn" style="min-height:44px" [class.btn-info]="scanSv.mode() === 'usb'" [class.btn-outline-secondary]="scanSv.mode() !== 'usb'"
                    (click)="scanSv.forceMode('usb')"><i class="fa-solid fa-barcode me-1"></i>Scanner / clavier</button>
            <button class="btn" style="min-height:44px" [class.btn-success]="scanSv.mode() === 'camera'" [class.btn-outline-secondary]="scanSv.mode() !== 'camera'"
                    (click)="scanSv.forceMode('camera')"><i class="fa-solid fa-camera me-1"></i>Caméra</button>
          </div>
          <a routerLink="/inventaires" class="btn btn-outline-secondary" style="min-height:44px;line-height:30px">
            <i class="fa-solid fa-arrow-left me-1"></i>Liste
          </a>
        </div>
      </div>

      @if (info()) { <div class="alert alert-info py-2 small">{{ info() }}</div> }
      @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }

      @if (scanSv.mode() === 'camera') { <div class="mb-3" style="max-width:420px"><app-barcode-scanner /></div> }

      <!-- Recherche -->
      <div class="position-relative mb-2">
        <div class="input-group input-group-lg">
          <span class="input-group-text"><i class="fa-solid fa-barcode"></i></span>
          <input #scanInput type="text" class="form-control" placeholder="Scanner, saisir un code ou un nom…"
                 [ngModel]="saisie()" (ngModelChange)="onSaisie($event)" autocomplete="off"
                 (keydown.enter)="entrer()" (keydown.arrowdown)="naviguer(1, $event)" (keydown.arrowup)="naviguer(-1, $event)"
                 (keydown.escape)="viderSaisie()" />
          @if (saisie()) { <button class="btn btn-outline-secondary px-3" (click)="viderSaisie()"><i class="fa-solid fa-xmark"></i></button> }
        </div>
        @if (resultats().length) {
          <div class="list-group shadow position-absolute w-100" style="z-index:1040;max-height:320px;overflow:auto">
            @for (a of resultats(); track a.code_article; let i = $index) {
              <button type="button" class="list-group-item list-group-item-action d-flex justify-content-between py-2"
                      style="min-height:56px" [class.active]="i === actif()" (click)="choisir(a)">
                <span class="text-truncate"><strong>{{ a.nom }}</strong> <small class="opacity-75">{{ a.code_article }}</small></span>
                <small class="ms-2 flex-shrink-0">Stock {{ a.stock_actuel | number:'1.0-3' }} {{ symbole(a.code_article) }}</small>
              </button>
            }
          </div>
        }
      </div>

      <!-- Catégorie entière -->
      <div class="d-flex gap-2 mb-3 flex-wrap">
        <select class="form-select" style="max-width:280px;min-height:44px" [ngModel]="categorie()" (ngModelChange)="categorie.set($event)">
          <option value="">Ajouter toute une catégorie…</option>
          @for (c of categories; track c.id) { <option [value]="c.id">{{ c.nom }}</option> }
        </select>
        <button class="btn btn-outline-secondary" style="min-height:44px" [disabled]="!categorie()" (click)="ajouterCategorie()">
          <i class="fa-solid fa-plus me-1"></i>Ajouter
        </button>
      </div>

      @if (notif()) { <div class="alert alert-secondary py-2 small">{{ notif() }}</div> }

      <!-- Lignes -->
      <div class="table-responsive rounded border mb-3">
        <table class="table align-middle mb-0">
          <thead class="table-light">
            <tr><th>Article</th><th>Stock système</th><th style="width:190px">Quantité comptée</th><th>Écart</th><th style="width:60px"></th></tr>
          </thead>
          <tbody>
            @for (l of lignes(); track l.code_article) {
              <tr>
                <td>
                  <div class="fw-semibold small">{{ nomArticle(l.code_article) }}</div>
                  <code class="small text-muted">{{ l.code_article }}</code>
                </td>
                <td class="small">{{ systeme(l) | number:'1.0-3' }} {{ symbole(l.code_article) }}</td>
                <td>
                  <input [id]="'cpt-' + l.code_article" type="number" inputmode="decimal" step="any" min="0"
                         class="form-control form-control-lg" [value]="l.stock_compte ?? ''"
                         (input)="setCompte(l, $any($event.target).value)" (keydown.enter)="refocus()" />
                </td>
                <td>
                  @if (l.stock_compte === null) { <span class="text-muted">—</span> }
                  @else if (ecart(l) === 0) { <span class="badge bg-success">OK</span> }
                  @else {
                    <span class="fw-semibold" [class.text-danger]="ecart(l) < 0" [class.text-success]="ecart(l) > 0">
                      {{ ecart(l) > 0 ? '+' : '' }}{{ ecart(l) | number:'1.0-3' }}
                    </span>
                  }
                </td>
                <td>
                  <button class="btn btn-outline-danger" style="min-width:44px;min-height:44px" (click)="retirer(l)" title="Retirer">
                    <i class="fa-solid fa-xmark"></i>
                  </button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="text-center text-muted py-4">Aucun article. Scannez ou cherchez un produit pour commencer.</td></tr>
            }
          </tbody>
        </table>
      </div>

      <!-- Actions -->
      <div class="card">
        <div class="card-body d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div class="small">
            <strong>{{ lignes().length }}</strong> ligne(s) · <strong>{{ nbComptees() }}</strong> comptée(s) · <strong>{{ nbEcarts() }}</strong> écart(s)
            <div class="text-muted">Le brouillon est enregistré automatiquement sur cet appareil.</div>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-outline-danger" style="min-height:48px" [disabled]="!lignes().length || saving()" (click)="abandonner()">
              Abandonner
            </button>
            <button class="btn btn-success btn-lg" [disabled]="!nbComptees() || saving()" (click)="valider()">
              @if (saving()) { <span class="spinner-border spinner-border-sm me-1"></span> }
              <i class="fa-solid fa-check me-1"></i>Valider l'inventaire
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class InventaireNouveauComponent implements OnInit, OnDestroy {
  protected auth = inject(AuthService);
  protected scanSv = inject(ScanService);
  private cache = inject(CacheService);
  private stockSv = inject(StockService);
  private beep = inject(BeepService);
  private modal = inject(ModalService);
  private router = inject(Router);
  private scanSub?: Subscription;
  private readonly tactile = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  @ViewChild('scanInput') scanInput?: ElementRef<HTMLInputElement>;

  readonly categories = CATEGORIES;
  lignes = signal<LigneInventaireSaisie[]>([]);
  saisie = signal('');
  actif = signal(0);
  categorie = signal('');
  saving = signal(false);
  erreur = signal('');
  info = signal('');
  notif = signal('');

  nbComptees = computed(() => this.lignes().filter(l => l.stock_compte !== null).length);
  nbEcarts = computed(() => this.lignes().filter(l => l.stock_compte !== null && this.ecart(l) !== 0).length);

  resultats = computed(() => {
    const q = norm(this.saisie());
    if (q.length < 2) return [];
    return this.cache.getArticles().filter(a => norm(a.nom).includes(q) || a.code_article.startsWith(q)).slice(0, 8);
  });

  ngOnInit(): void {
    this.scanSub = this.scanSv.scan$.subscribe(code => this.ajouterParCode(code));
    this.reprendreBrouillon();
    this.refocus();
  }
  ngOnDestroy(): void { this.scanSub?.unsubscribe(); }

  // ── Helpers ────────────────────────────────────────────────────
  private article(code: string): Article | undefined { return this.cache.getArticles().find(a => a.code_article === code); }
  nomArticle(code: string): string { return this.article(code)?.nom ?? code; }
  symbole(code: string): string { return UNITES.find(u => u.id === this.article(code)?.unite_stock_id)?.symbole ?? ''; }
  private stockCourant(code: string): number { return +(this.article(code)?.stock_actuel ?? 0); }
  systeme(l: LigneInventaireSaisie): number { return l.stock_compte === null ? this.stockCourant(l.code_article) : l.stock_theorique; }
  ecart(l: LigneInventaireSaisie): number { return l.stock_compte === null ? 0 : Math.round((l.stock_compte - l.stock_theorique) * 1000) / 1000; }

  // ── Brouillon (appareil) ───────────────────────────────────────
  private persister(): void {
    try {
      if (!this.lignes().length) localStorage.removeItem(CLE_BROUILLON);
      else localStorage.setItem(CLE_BROUILLON, JSON.stringify({ user: this.auth.user()?.id, lignes: this.lignes() }));
    } catch { /* stockage plein ou indisponible : le comptage reste à l'écran */ }
  }
  private reprendreBrouillon(): void {
    try {
      const d = JSON.parse(localStorage.getItem(CLE_BROUILLON) ?? 'null');
      if (!d || d.user !== this.auth.user()?.id || !Array.isArray(d.lignes)) return;
      const ok = (d.lignes as LigneInventaireSaisie[]).filter(l => this.article(l.code_article));
      if (!ok.length) return;
      this.lignes.set(ok);
      this.info.set(`Brouillon repris : ${ok.length} ligne(s).`);
    } catch { /* brouillon illisible : ignoré */ }
  }
  private effacerBrouillon(): void { this.lignes.set([]); this.persister(); }

  // ── Ajout d'articles ───────────────────────────────────────────
  onSaisie(v: string): void { this.saisie.set(v ?? ''); this.actif.set(0); }
  viderSaisie(): void { this.saisie.set(''); this.actif.set(0); this.refocus(); }
  naviguer(delta: number, ev: Event): void {
    const n = this.resultats().length;
    if (!n) return;
    ev.preventDefault();
    this.actif.set((this.actif() + delta + n) % n);
  }
  entrer(): void {
    const raw = this.saisie().trim();
    if (!raw) return;
    const exact = this.cache.getArticles().find(a => a.code_article === raw);
    const a = exact ?? this.resultats()[Math.min(this.actif(), this.resultats().length - 1)];
    if (!a) { this.signaler(`Article introuvable : « ${raw} »`); return; }
    this.ajouter(a);
    this.viderSaisie();
  }
  choisir(a: Article): void { this.ajouter(a); this.viderSaisie(); }
  private ajouterParCode(code: string): void {
    const a = this.article(code.trim());
    if (!a) { this.signaler(`Article introuvable : « ${code} »`); return; }
    this.ajouter(a);
  }

  private nouvelleLigne(a: Article): LigneInventaireSaisie {
    return { code_article: a.code_article, stock_theorique: +a.stock_actuel, stock_compte: null };
  }

  private ajouter(a: Article): void {
    this.erreur.set('');
    if (this.lignes().some(l => l.code_article === a.code_article)) {
      this.signaler(`« ${a.nom} » est déjà dans la liste.`);
      this.focusCompte(a.code_article);
      return;
    }
    if (this.lignes().length >= MAX_LIGNES) { this.erreur.set(`Limite de ${MAX_LIGNES} lignes par inventaire atteinte : validez-le puis recommencez.`); return; }
    this.lignes.update(ls => [this.nouvelleLigne(a), ...ls]);
    this.persister();
    this.beep.beep();
    this.focusCompte(a.code_article);
  }

  ajouterCategorie(): void {
    const cat = this.categorie();
    if (!cat) return;
    const deja = new Set(this.lignes().map(l => l.code_article));
    const nouveaux = this.cache.getArticles().filter(a => a.categorie_id === cat && !deja.has(a.code_article));
    if (!nouveaux.length) { this.signaler('Aucun nouvel article dans cette catégorie.'); return; }
    if (this.lignes().length + nouveaux.length > MAX_LIGNES) {
      this.erreur.set(`Cette catégorie dépasse la limite de ${MAX_LIGNES} lignes par inventaire.`); return;
    }
    this.lignes.update(ls => [...nouveaux.map(a => this.nouvelleLigne(a)), ...ls]);
    this.persister();
    this.categorie.set('');
    this.signaler(`${nouveaux.length} article(s) ajouté(s).`);
  }

  // ── Comptage ───────────────────────────────────────────────────
  // Le stock système est relevé AU MOMENT de la saisie : les ventes faites ensuite sont préservées à la validation
  setCompte(l: LigneInventaireSaisie, val: string): void {
    const v = val === '' ? null : parseFloat(String(val).replace(',', '.'));
    const compte = v === null || !Number.isFinite(v) || v < 0 ? null : v;
    this.lignes.update(ls => ls.map(x => x === l
      ? { ...x, stock_compte: compte, stock_theorique: compte === null ? x.stock_theorique : this.stockCourant(x.code_article) }
      : x));
    this.persister();
  }

  retirer(l: LigneInventaireSaisie): void {
    this.lignes.update(ls => ls.filter(x => x !== l));
    this.persister();
  }

  async abandonner(): Promise<void> {
    const ok = await this.modal.open(ConfirmModalComponent, {
      titre: "Abandonner l'inventaire", message: 'Effacer toutes les lignes saisies ? Aucun stock ne sera modifié.',
    });
    if (ok) { this.effacerBrouillon(); this.info.set(''); }
  }

  async valider(): Promise<void> {
    if (this.saving() || !this.nbComptees()) return;
    const ignorees = this.lignes().length - this.nbComptees();
    const ok = await this.modal.open(ConfirmModalComponent, {
      titre: "Valider l'inventaire",
      message: `${this.nbComptees()} article(s) compté(s), ${this.nbEcarts()} écart(s) : le stock sera corrigé pour chaque écart.`
        + (ignorees ? ` ${ignorees} ligne(s) sans comptage seront ignorées.` : ''),
    });
    if (!ok) return;

    this.saving.set(true);
    this.erreur.set('');
    try {
      await this.stockSv.validerInventaire(this.lignes());
      this.effacerBrouillon();
      this.router.navigate(['/inventaires']);
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
      if (e?.enregistre) this.effacerBrouillon();     // inventaire déjà enregistré : on ne le rejoue pas
    } finally {
      this.saving.set(false);
    }
  }

  // ── Utilitaires ────────────────────────────────────────────────
  private signaler(msg: string): void {
    this.notif.set(msg);
    setTimeout(() => this.notif.set(''), 3500);
  }
  private focusCompte(code: string): void {
    setTimeout(() => (document.getElementById('cpt-' + code) as HTMLInputElement | null)?.focus(), 60);
  }
  refocus(): void {
    if (this.tactile) return;       // tablette : pas de clavier à l'écran imposé
    setTimeout(() => this.scanInput?.nativeElement.focus(), 50);
  }
}