// article-form-page.component.ts — création / modification d'un article
import { Component, inject, signal, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { DataService } from '../../../core/services/data.service';
import { CacheService } from '../../../core/services/cache.service';
import { AuthService } from '../../../core/services/auth.service';
import { PrixService } from '../../../core/services/prix.service';
import { ConditionnementService } from '../../../core/services/conditionnement.service';
import { StockService } from '../../../core/services/stock.service';
import { Approvisionnement, Article, Conditionnement } from '../../../core/models/supermarche.models';
import { CATEGORIES, UNITES, CODE_ARTICLE_PATTERN, proposerConditionnements } from '../../../core/models/referentiels.constants';
import { ModalService } from '@shared/components/modal.service';
import { SuggestInputComponent } from '../../../shared/components/suggest-input/suggest-input.component';
import { ApproModalComponent, ResultatApproDiffere } from '../../../shared/components/appro-modal/appro-modal.component';
import { ConditionnementsEditorComponent } from '@shared/components/article-form-page/conditionnements-editor.component';

@Component({
  selector: 'app-article-form-page',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule, RouterLink, SuggestInputComponent, ConditionnementsEditorComponent],
  template: `
    <div>
      <div class="sm-topbar">
        <div>
          <h2 class="sm-page-title">{{ isEdit ? "Modifier l'article" : 'Nouvel article' }}</h2>
          <p class="sm-page-sub">* champs obligatoires</p>
        </div>
        <a routerLink="/catalogue" class="btn-sm-outline" style="font-size:12px;padding:7px 12px;text-decoration:none">
          <i class="fa-solid fa-arrow-left" style="margin-right:5px;font-size:11px"></i>Retour
        </a>
      </div>

      @if (messageRetour()) {
        <div style="background:var(--sm-primary-lt);color:var(--sm-primary-dk);border-radius:8px;padding:.625rem .875rem;margin-bottom:.875rem;font-size:13px">
          <i class="fa-solid fa-check" style="margin-right:6px"></i>{{ messageRetour() }}
        </div>
      }
      @if (erreur()) { <div class="alert alert-danger py-2" style="font-size:13px">{{ erreur() }}</div> }

      <form [formGroup]="form">

        <!-- 1. Identification -->
        <div class="sm-section">
          <div class="sm-section-title">1. Identification</div>
          <div class="sm-g2 mb-3">
            <div>
              <label class="form-label">Code article *</label>
              <div class="d-flex gap-2">
                <input type="text" class="form-control" formControlName="code_article" placeholder="ex: 00000142"
                       maxlength="8" inputmode="numeric" style="flex:1"
                       [class.is-invalid]="estInvalide('code_article') || estDoublon()" />
                @if (!isEdit) {
                  <button type="button" class="btn-icon" title="Générer un code libre" (click)="genCode()">
                    <i class="fa-solid fa-wand-magic-sparkles" style="font-size:12px"></i>
                  </button>
                }
              </div>
              @if (estDoublon()) { <div class="form-text text-danger">Ce code existe déjà.</div> }
              @else { <div class="form-text">De 3 à 8 chiffres. La baguette génère un code libre.</div> }
            </div>
            <div>
              <label class="form-label">Nom *</label>
              <app-suggest-input [control]="form.controls.nom" type="nom" [maxlength]="60"
                                 placeholder="ex: Huile végétale 1L" [invalide]="estInvalide('nom')" />
              <div class="form-text">Tapez au moins 2 lettres : les articles proches s'affichent. « Chercher en ligne » propose des produits connus.</div>
            </div>
          </div>
          <div class="mb-3">
            <label class="form-label">Description</label>
            <app-suggest-input [control]="form.controls.description" type="description" [maxlength]="120"
                               [categorieId]="form.controls.categorie_id.value ?? ''"
                               placeholder="Facultatif — cliquez pour voir des propositions" />
          </div>
          <div class="sm-g2">
            <div>
              <label class="form-label">Catégorie</label>
              <select class="form-select" formControlName="categorie_id">
                <option value="">— Aucune —</option>
                @for (c of categories; track c.id) { <option [value]="c.id">{{ c.nom }}</option> }
              </select>
            </div>
            <div>
              <label class="form-label">Unité de stock</label>
              <select class="form-select" formControlName="unite_stock_id" (change)="onUniteChange()">
                <option value="">— Non définie —</option>
                @for (u of unites; track u.id) { <option [value]="u.id">{{ u.nom }} ({{ u.symbole }})</option> }
              </select>
              <div class="form-text">
                {{ isEdit ? 'Non modifiable une fois définie.' : "Unité dans laquelle le stock est compté. Elle propose des conditionnements adaptés." }}
              </div>
            </div>
          </div>
        </div>

        <!-- 2. Tarification -->
        <div class="sm-section">
          <div class="sm-section-title">2. Tarification (pour 1 unité de stock)</div>
          <div class="form-text mb-2">
            Saisissez les prix d'<strong>une seule unité</strong> (ex : 1 bouteille). Les prix des packs et cartons sont calculés automatiquement.
            Le prix d'achat se renseigne dans l'approvisionnement (étape 4).
          </div>
          <div class="sm-g2 mb-2">
            <div style="background:var(--sm-primary-lt);border-radius:8px;padding:.875rem">
              <div style="font-size:11px;font-weight:500;color:var(--sm-primary-dk);margin-bottom:.625rem">Tarif détail</div>
              <label class="form-label">Prix de vente (F) *</label>
              <input type="number" class="form-control form-control-sm" formControlName="prix_detail" />
            </div>
            <div style="background:var(--sm-info-lt);border-radius:8px;padding:.875rem">
              <div style="font-size:11px;font-weight:500;color:#0C447C;margin-bottom:.625rem">Tarif grossiste</div>
              <label class="form-label">Prix de vente (F) *</label>
              <input type="number" class="form-control form-control-sm" formControlName="prix_grossiste" />
              <label class="form-label mt-2">À partir de (unités) *</label>
              <input type="number" class="form-control form-control-sm" formControlName="qte_min_grossiste" />
            </div>
          </div>
          @if (resumeGros()) { <div class="form-text" style="color:#0C447C">{{ resumeGros() }}</div> }
          @if (margeTxt()) { <div class="form-text">{{ margeTxt() }}</div> }
          @if (grosSuperieur()) { <div class="form-text text-danger">Le prix gros doit être inférieur ou égal au prix détail.</div> }
        </div>

        <!-- 3. Conditionnements -->
        <div class="sm-section">
          <div class="sm-section-title">3. Conditionnements</div>
          <app-conditionnements-editor [conds]="conds()" [prixBase]="base()" [aide]="aideCond()"
                                       (condsChange)="conds.set($event)" />
        </div>

        <!-- 4. Approvisionnement -->
        <div class="sm-section">
          <div class="sm-section-title">4. Approvisionnement{{ isEdit ? '' : ' (facultatif)' }}</div>
          @if (isEdit) {
            <div class="form-text mb-2">
              Stock actuel : <strong>{{ stockCourant() | number }}</strong>.
              Enregistrez d'abord vos changements de conditionnements, puis réceptionnez une livraison.
              Le stock et le prix d'achat sont mis à jour.
            </div>
            <button type="button" class="btn-sm-primary" [disabled]="!!saving()" (click)="ouvrirAppro()">
              <i class="fa-solid fa-arrow-up" style="font-size:11px;margin-right:4px"></i>Approvisionner
            </button>
          } @else {
            @if (approDiffere()) {
              <div class="small mb-2" style="color:var(--sm-primary-dk)">
                <i class="fa-solid fa-check me-1"></i>{{ resumeDiffere() }}
              </div>
              <button type="button" class="btn-sm-outline me-2" (click)="ouvrirAppro()">Modifier</button>
              <button type="button" class="btn-sm-ghost" (click)="approDiffere.set(null)">Retirer</button>
            } @else {
              <div class="form-text mb-2">
                Le stock démarre à 0. Vous pouvez entrer une première livraison maintenant (elle sera enregistrée avec l'article), ou approvisionner plus tard.
              </div>
              <button type="button" class="btn-sm-outline" (click)="ouvrirAppro()">
                <i class="fa-solid fa-plus" style="font-size:11px;margin-right:4px"></i>Ajouter un premier approvisionnement
              </button>
            }
          }
        </div>

        <!-- 5. Seuils -->
        <div class="sm-section">
          <div class="sm-section-title">5. Seuils de stock</div>
          <div class="form-text mb-2">Une alerte s'affiche quand le stock descend au seuil. Le stock maximum est facultatif.</div>
          <div class="sm-g2">
            <div><label class="form-label">Seuil d'alerte *</label><input type="number" class="form-control" formControlName="seuil_alerte" /></div>
            <div><label class="form-label">Stock maximum</label><input type="number" class="form-control" formControlName="stock_maximum" /></div>
          </div>
        </div>

        <div class="sm-action-btns">
          <button type="button" class="btn-sm-primary" [disabled]="form.invalid || !!saving()" (click)="sauvegarder('catalogue')">
            <i class="fa-solid fa-check" style="font-size:11px;margin-right:4px"></i>Enregistrer
          </button>
          <button type="button" class="btn-sm-outline" [disabled]="form.invalid || !!saving()" (click)="sauvegarder('nouveau')">
            <i class="fa-solid fa-plus" style="font-size:11px;margin-right:4px"></i>Enr. + Nouveau
          </button>
          <button type="button" class="btn-sm-ghost" [disabled]="form.invalid || !!saving()" (click)="sauvegarder('rester')">
            <i class="fa-solid fa-pen" style="font-size:11px;margin-right:4px"></i>Enr. + Modifier
          </button>
        </div>
      </form>
    </div>
  `,
})
export class ArticleFormPageComponent implements OnInit {
  private data$ = inject(DataService);
  private cache = inject(CacheService);
  private auth = inject(AuthService);
  private prixSv = inject(PrixService);
  private condSv = inject(ConditionnementService);
  private stock = inject(StockService);
  private modal = inject(ModalService);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly unites = UNITES;
  readonly categories = CATEGORIES;

  isEdit = false;
  saving = signal<string>('');
  messageRetour = signal('');
  erreur = signal('');
  conds = signal<Conditionnement[]>([]);
  approDiffere = signal<ResultatApproDiffere | null>(null);
  base = signal({ prix_detail: 0, prix_grossiste: 0, qte_min_grossiste: 1 });

  form = this.fb.group({
    code_article: ['', [Validators.required, Validators.pattern(CODE_ARTICLE_PATTERN)]],
    nom: ['', Validators.required],
    description: [''],
    categorie_id: [''],
    unite_stock_id: [''],
    prix_detail: [0, [Validators.required, Validators.min(1)]],
    prix_grossiste: [0, [Validators.required, Validators.min(1)]],
    qte_min_grossiste: [1, [Validators.required, Validators.min(1)]],
    seuil_alerte: [10, [Validators.required, Validators.min(1)]],
    stock_maximum: [0],
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(v => {
      const b = { prix_detail: +v.prix_detail! || 0, prix_grossiste: +v.prix_grossiste! || 0, qte_min_grossiste: +v.qte_min_grossiste! || 1 };
      const a = this.base();
      if (b.prix_detail !== a.prix_detail || b.prix_grossiste !== a.prix_grossiste || b.qte_min_grossiste !== a.qte_min_grossiste) this.base.set(b);
    });
  }

  ngOnInit(): void {
    const code = this.route.snapshot.paramMap.get('code');
    const article = code ? this.cache.getArticles().find(a => a.code_article === code) : undefined;
    if (!article) { this.conds.set(this.suggestions('')); return; }

    this.isEdit = true;
    this.form.patchValue({ ...article, categorie_id: article.categorie_id ?? '', unite_stock_id: article.unite_stock_id ?? '' });
    this.form.get('code_article')?.disable();
    if (article.unite_stock_id) this.form.get('unite_stock_id')?.disable();

    const existants = this.cache.getConditionnementsArticle(article.code_article);
    this.conds.set(existants.length
      ? existants.map(c => ({ ...c }))
      : [{ id: '', code_article: article.code_article, nom: 'Unité', facteur_conversion: 1, usage: 'VENTE', statut: 'ACTIF' }]);
  }

  // ── Code article ───────────────────────────────────────────────
  genCode(): void {
    let code: string;
    do { code = String(Math.floor(Math.random() * 90000000) + 10000000); }
    while (this.cache.getArticles().some(a => a.code_article === code));
    this.form.get('code_article')?.setValue(code);
  }
  estDoublon(): boolean {
    const code = String(this.form.get('code_article')?.value ?? '').trim();
    return !this.isEdit && !!code && this.cache.getArticles().some(a => a.code_article === code);
  }
  estInvalide(champ: string): boolean {
    const c = this.form.get(champ);
    return !!(c?.invalid && c?.touched);
  }

  // ── Tarification ───────────────────────────────────────────────
  resumeGros(): string {
    const { prix_detail: pd, prix_grossiste: pg, qte_min_grossiste: qm } = this.base();
    return pd > 0 && pg > 0 ? `À partir de ${qm} unité(s), le prix passe de ${pd} F à ${pg} F l'unité.` : '';
  }
  grosSuperieur(): boolean { const b = this.base(); return b.prix_detail > 0 && b.prix_grossiste > b.prix_detail; }
  margeTxt(): string {
    if (!this.isEdit) return '';
    const code = String(this.form.getRawValue().code_article ?? '');
    const pa = +(this.cache.getArticles().find(a => a.code_article === code)?.prix_achat ?? 0);
    const pd = this.base().prix_detail;
    return pa > 0 && pd > 0
      ? `Marge détail : ${this.prixSv.margeValeur(pd, pa)} F (${this.prixSv.margePct(pd, pa)} %) — dernier prix d'achat : ${pa} F.` : '';
  }

  // ── Conditionnements ───────────────────────────────────────────
  private suggestions(uniteId: string): Conditionnement[] {
    return proposerConditionnements('', uniteId).map(c => ({ ...c, id: '' }));
  }
  aideCond(): string {
    return this.form.get('unite_stock_id')?.value || this.isEdit
      ? "Modifiez le nom, le facteur (nombre d'unités contenues) et l'usage. Les prix sont calculés et non modifiables."
      : "Choisissez d'abord l'unité de stock (étape 1) pour obtenir des conditionnements adaptés.";
  }
  onUniteChange(): void {
    if (this.isEdit) return;
    this.conds.set(this.suggestions(this.form.get('unite_stock_id')?.value ?? ''));
    this.approDiffere.set(null);   // les conditionnements ont été remplacés
  }
  private condsNormalises(): Conditionnement[] {
    return this.conds().map((c, i) => i === 0 ? { ...c, facteur_conversion: 1 } : c);
  }

  // ── Approvisionnement (modal) ──────────────────────────────────
  stockCourant(): number {
    const code = String(this.form.getRawValue().code_article ?? '');
    return +(this.cache.getArticles().find(a => a.code_article === code)?.stock_actuel ?? 0);
  }
  resumeDiffere(): string {
    const d = this.approDiffere();
    if (!d) return '';
    const c = d.saisie.conditionnement;
    return `${d.saisie.quantite} × ${c.nom} = ${d.saisie.quantite * +c.facteur_conversion} unités · ${d.saisie.prix_achat_cond} F le ${c.nom}`;
  }
  async ouvrirAppro(): Promise<void> {
    this.erreur.set('');
    const raw = this.form.getRawValue();
    if (!this.isEdit) {
      const err = this.condSv.valider(this.condsNormalises());
      if (err) { this.erreur.set(`Complétez d'abord les conditionnements (étape 3) : ${err}`); return; }
    }
    const res = (await this.modal.open(ApproModalComponent, {
      code_article: String(raw.code_article ?? '').trim(),
      nom_article: raw.nom || 'Nouvel article',
      differe: !this.isEdit,
      conditionnements: this.condsNormalises(),
      prix_detail: this.base().prix_detail,
      initial: this.approDiffere() ?? undefined,
    })) as any;
    if (!res) return;
    if (this.isEdit) this.flash('Approvisionnement enregistré. Stock mis à jour.');
    else this.approDiffere.set(res as ResultatApproDiffere);
  }

  private flash(msg: string): void {
    this.messageRetour.set(msg);
    setTimeout(() => this.messageRetour.set(''), 3000);
  }

  // ── Enregistrement ─────────────────────────────────────────────
  async sauvegarder(action: 'catalogue' | 'nouveau' | 'rester'): Promise<void> {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.erreur.set('');
    if (this.estDoublon()) { this.erreur.set('Ce code article existe déjà.'); return; }
    if (this.grosSuperieur()) { this.erreur.set('Le prix gros doit être inférieur ou égal au prix détail.'); return; }
    const liste = this.condsNormalises();
    const errC = this.condSv.valider(liste);
    if (errC) { this.erreur.set(errC); return; }

    const raw = this.form.getRawValue();
    const code = String(raw.code_article).trim();
    const existant = this.cache.getArticles().find(a => a.code_article === code);
    const val = {
      ...(existant ?? { stock_actuel: 0, prix_achat: 0 }),          // stock et prix d'achat conservés
      code_article: code, nom: String(raw.nom).trim(), description: (raw.description ?? '').trim(),
      prix_detail: +raw.prix_detail!, prix_grossiste: +raw.prix_grossiste!,
      qte_min_grossiste: +raw.qte_min_grossiste!, seuil_alerte: +raw.seuil_alerte!,
      stock_maximum: +raw.stock_maximum! || 0,
      categorie_id: raw.categorie_id || undefined, unite_stock_id: raw.unite_stock_id || undefined,
      version_modele: 2 as const,
    } as Article;

    this.saving.set(action);
    let finales: Conditionnement[];
    try {
      const diff = this.isEdit ? null : this.approDiffere();
      if (diff) {
        const cond = liste[diff.index];
        const f = +diff.saisie.conditionnement.facteur_conversion;
        if (!cond || cond.statut === 'INACTIF' || cond.usage === 'VENTE' || +cond.facteur_conversion !== f)
          throw new Error("Les conditionnements ont changé depuis l'approvisionnement : rouvrez-le (étape 4).");
        val.stock_actuel = diff.saisie.quantite * f;
        val.prix_achat = Math.round((diff.saisie.prix_achat_cond / f) * 100) / 100;
      }
      finales = this.condSv.completer(val, liste);

      if (this.isEdit) {
        await this.data$.modifierArticle(val, finales);
      } else {
        const appro: Approvisionnement | undefined = diff
          ? this.stock.construireAppro({ ...diff.saisie, code_article: code, conditionnement: finales[diff.index] })
          : undefined;
        this.data$.creerArticle(val, finales, this.auth.user()?.id ?? '', appro);
      }
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
      this.saving.set('');
      return;
    }
    this.saving.set('');

    if (action === 'catalogue') {
      this.router.navigate(['/catalogue']);
    } else if (action === 'nouveau') {
      this.form.reset({ categorie_id: '', unite_stock_id: '', prix_detail: 0, prix_grossiste: 0, qte_min_grossiste: 1, seuil_alerte: 10, stock_maximum: 0 });
      this.form.get('code_article')?.enable();
      this.form.get('unite_stock_id')?.enable();
      this.isEdit = false;
      this.conds.set(this.suggestions(''));
      this.approDiffere.set(null);
      this.flash(`Article « ${val.nom} » enregistré. Saisissez le suivant.`);
    } else {
      this.isEdit = true;
      this.conds.set(finales);
      this.approDiffere.set(null);
      this.form.get('code_article')?.disable();
      if (val.unite_stock_id) this.form.get('unite_stock_id')?.disable();
      this.flash(`« ${val.nom} » enregistré.`);
    }
  }
}