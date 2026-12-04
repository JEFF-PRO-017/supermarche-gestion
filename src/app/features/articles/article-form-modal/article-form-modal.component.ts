// article-form-modal.component.ts — modification rapide d'un article
import { Component, Input, OnInit, signal, inject } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { DataService } from '../../../core/services/data.service';
import { CacheService } from '../../../core/services/cache.service';
import { PrixService } from '../../../core/services/prix.service';
import { Article } from '../../../core/models/supermarche.models';
import { CATEGORIES, UNITES } from '../../../core/models/referentiels.constants';
import { SuggestInputComponent } from '../../../shared/components/suggest-input/suggest-input.component';

export interface ArticleFormData { article?: Article; }

@Component({
  selector: 'app-article-form-modal',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule, SuggestInputComponent],
  template: `
    <div class="modal fade" tabindex="-1">
      <div class="modal-dialog modal-dialog-scrollable" style="max-width:560px">
        <div class="modal-content">

          <div class="modal-header">
            <h5 class="modal-title fw-semibold"><i class="fa-solid fa-pen me-2 text-success"></i>Modifier l'article</h5>
            <button type="button" class="btn-close" (click)="closeModal()"></button>
          </div>

          <div class="modal-body" [formGroup]="form">
            <div class="small text-muted mb-3">
              Code <strong>{{ code }}</strong> · Unité : {{ uniteTxt() }} ·
              Stock : <strong>{{ stock | number:'1.0-3' }}</strong>
            </div>

            @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }

            <p class="fw-semibold small text-uppercase text-muted mb-2">Identification</p>
            <div class="mb-2">
              <label class="form-label small fw-semibold">Nom *</label>
              <app-suggest-input [control]="form.controls.nom" type="nom" [maxlength]="60"
                                 [invalide]="!!(form.controls.nom.invalid && form.controls.nom.touched)"
                                 placeholder="ex: Huile végétale 1L" />
            </div>
            <div class="mb-2">
              <label class="form-label small fw-semibold">Description</label>
              <app-suggest-input [control]="form.controls.description" type="description" [maxlength]="120"
                                 [categorieId]="form.controls.categorie_id.value ?? ''"
                                 placeholder="Facultatif" />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Catégorie</label>
              <select class="form-select form-select-sm" formControlName="categorie_id">
                <option value="">— Aucune —</option>
                @for (c of categories; track c.id) { <option [value]="c.id">{{ c.nom }}</option> }
              </select>
            </div>

            <p class="fw-semibold small text-uppercase text-muted mb-1">Tarification (pour 1 unité de stock)</p>
            <div class="form-text mb-2">
              @if (aDesConds()) { Les prix des packs et cartons seront recalculés automatiquement. }
              @else { Saisissez les prix d'une seule unité. }
            </div>
            <div class="row g-2 mb-1">
              <div class="col-6">
                <label class="form-label small fw-semibold">
                  <span class="badge bg-success bg-opacity-10 text-success me-1">Détail</span>Prix (F) *
                </label>
                <input type="number" min="1" class="form-control form-control-sm" formControlName="prix_detail" />
              </div>
              <div class="col-6">
                <label class="form-label small fw-semibold">
                  <span class="badge bg-info bg-opacity-10 text-info me-1">Gros</span>Prix (F) *
                </label>
                <input type="number" min="1" class="form-control form-control-sm" formControlName="prix_grossiste" />
              </div>
              <div class="col-6">
                <label class="form-label small fw-semibold">Gros à partir de (unités) *</label>
                <input type="number" min="1" class="form-control form-control-sm" formControlName="qte_min_grossiste" />
              </div>
            </div>
            @if (resumeGros()) { <div class="form-text">{{ resumeGros() }}</div> }
            @if (margeTxt()) { <div class="form-text">{{ margeTxt() }}</div> }
            @if (grosSuperieur()) { <div class="form-text text-danger">Le prix gros doit être inférieur ou égal au prix détail.</div> }

            <p class="fw-semibold small text-uppercase text-muted mb-1 mt-3">Seuils de stock</p>
            <div class="row g-2 mb-3">
              <div class="col-6">
                <label class="form-label small fw-semibold">Seuil d'alerte *</label>
                <input type="number" min="1" class="form-control form-control-sm" formControlName="seuil_alerte" />
              </div>
              <div class="col-6">
                <label class="form-label small fw-semibold">Stock max <span class="text-muted fw-normal">(facultatif)</span></label>
                <input type="number" min="0" class="form-control form-control-sm" formControlName="stock_maximum" />
              </div>
            </div>

            <div class="alert alert-light border small mb-0">
              Le stock et le prix d'achat changent par <strong>approvisionnement</strong> (bouton ↑ du catalogue).
              Les conditionnements se gèrent sur la page complète de l'article.
            </div>
          </div>

          <div class="modal-footer">
            <button class="btn btn-secondary" (click)="closeModal()">Annuler</button>
            <button class="btn btn-success" [disabled]="form.invalid || saving()" (click)="sauvegarder()">
              @if (saving()) { <span class="spinner-border spinner-border-sm me-1"></span> }
              <i class="fa-solid fa-check me-1"></i>Mettre à jour
            </button>
          </div>

        </div>
      </div>
    </div>
  `,
})
export class ArticleFormModalComponent implements OnInit {
  @Input() data!: ArticleFormData;
  @Input() closeModal!: (result?: any) => void;

  private data$ = inject(DataService);
  private cache = inject(CacheService);
  private prixSv = inject(PrixService);
  private fb = inject(FormBuilder);
  private router = inject(Router);

  readonly categories = CATEGORIES;
  saving = signal(false);
  erreur = signal('');
  code = '';
  stock = 0;
  private art!: Article;

  form = this.fb.group({
    nom: ['', Validators.required],
    description: [''],
    categorie_id: [''],
    prix_detail: [0, [Validators.required, Validators.min(1)]],
    prix_grossiste: [0, [Validators.required, Validators.min(1)]],
    qte_min_grossiste: [1, [Validators.required, Validators.min(1)]],
    seuil_alerte: [10, [Validators.required, Validators.min(1)]],
    stock_maximum: [0],
  });

  ngOnInit(): void {
    const passe = this.data?.article;
    if (!passe) {
      // La création passe par la page complète (conditionnements, approvisionnement)
      Promise.resolve().then(() => { this.router.navigate(['/articles/nouveau']); this.closeModal(); });
      return;
    }
    this.art = this.cache.getArticles().find(a => a.code_article === passe.code_article) ?? passe;
    this.code = this.art.code_article;
    this.stock = +this.art.stock_actuel;
    this.form.patchValue({
      nom: this.art.nom, description: this.art.description ?? '',
      categorie_id: this.art.categorie_id ?? '',
      prix_detail: +this.art.prix_detail, prix_grossiste: +this.art.prix_grossiste,
      qte_min_grossiste: +this.art.qte_min_grossiste,
      seuil_alerte: +this.art.seuil_alerte, stock_maximum: +this.art.stock_maximum || 0,
    });
  }

  uniteTxt(): string {
    const u = UNITES.find(x => x.id === this.art?.unite_stock_id);
    return u ? `${u.nom} (${u.symbole})` : 'non définie';
  }
  aDesConds(): boolean { return this.cache.getConditionnementsArticle(this.code).length > 0; }

  resumeGros(): string {
    const v = this.form.value;
    const pd = +v.prix_detail! || 0, pg = +v.prix_grossiste! || 0, qm = +v.qte_min_grossiste! || 1;
    return pd > 0 && pg > 0 ? `À partir de ${qm} unité(s), le prix passe de ${pd} F à ${pg} F l'unité.` : '';
  }
  grosSuperieur(): boolean {
    const v = this.form.value;
    return (+v.prix_detail! || 0) > 0 && (+v.prix_grossiste! || 0) > (+v.prix_detail! || 0);
  }
  margeTxt(): string {
    const pa = +(this.art?.prix_achat ?? 0), pd = +this.form.value.prix_detail! || 0;
    return pa > 0 && pd > 0
      ? `Marge détail : ${this.prixSv.margeValeur(pd, pa)} F (${this.prixSv.margePct(pd, pa)} %) — dernier prix d'achat : ${pa} F.` : '';
  }

  async sauvegarder(): Promise<void> {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (this.grosSuperieur()) { this.erreur.set('Le prix gros doit être inférieur ou égal au prix détail.'); return; }
    this.erreur.set('');

    const r = this.form.getRawValue();
    const courant = this.cache.getArticles().find(a => a.code_article === this.code) ?? this.art;
    const val: Article = {
      ...courant,                                   // stock, prix d'achat, unité, version : conservés
      nom: String(r.nom).trim(), description: (r.description ?? '').trim(),
      categorie_id: r.categorie_id || undefined,
      prix_detail: +r.prix_detail!, prix_grossiste: +r.prix_grossiste!,
      qte_min_grossiste: +r.qte_min_grossiste!,
      seuil_alerte: +r.seuil_alerte!, stock_maximum: +r.stock_maximum! || 0,
    };

    // Prix modifiés : on recalcule les conditionnements (sinon on n'y touche pas : moins d'appels)
    const prixChanges = val.prix_detail !== +courant.prix_detail
      || val.prix_grossiste !== +courant.prix_grossiste
      || val.qte_min_grossiste !== +courant.qte_min_grossiste;
    const conds = prixChanges
      ? this.cache.getConditionnementsArticle(this.code)
          .map(c => ({ ...c, ...this.prixSv.prixConditionnement(val, c.facteur_conversion) }))
      : [];

    this.saving.set(true);
    try {
      await this.data$.modifierArticle(val, conds);
      this.closeModal(true);
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
      this.saving.set(false);
    }
  }
}