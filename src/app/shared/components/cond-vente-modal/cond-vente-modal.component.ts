// cond-vente-modal.component.ts — nouveau conditionnement créé depuis la caisse
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { CacheService } from '../../../core/services/cache.service';
import { ConditionnementService } from '../../../core/services/conditionnement.service';
import { PrixService } from '../../../core/services/prix.service';
import { SUGGESTIONS_COND, SUGGESTIONS_DEFAUT, UNITES } from '../../../core/models/referentiels.constants';

@Component({
  selector: 'app-cond-vente-modal',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule],
  template: `
    <div class="modal fade" tabindex="-1">
      <div class="modal-dialog" style="max-width:440px">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title fw-semibold"><i class="fa-solid fa-boxes-stacked me-2 text-success"></i>Nouveau conditionnement</h5>
            <button type="button" class="btn-close" (click)="closeModal()"></button>
          </div>
          <div class="modal-body" [formGroup]="form">
            <div class="small text-muted mb-2">
              Article : <strong>{{ data.nom_article }}</strong> · le stock est compté en {{ symbole() }}
            </div>
            @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }

            @if (presets.length) {
              <div class="small fw-semibold mb-1">Modèles rapides</div>
              <div class="d-flex flex-wrap gap-2 mb-3">
                @for (p of presets; track p.nom) {
                  <button type="button" class="btn btn-outline-secondary" style="min-height:44px" (click)="appliquer(p)">
                    {{ p.nom }}
                  </button>
                }
              </div>
            }

            <div class="mb-2">
              <label class="form-label small fw-semibold">Nom *</label>
              <input class="form-control form-control-lg" formControlName="nom" maxlength="30" placeholder="ex: Carton 12" />
            </div>
            <div class="mb-2">
              <label class="form-label small fw-semibold">Facteur * <span class="text-muted fw-normal">(nombre de {{ symbole() }} contenus)</span></label>
              <input type="number" inputmode="decimal" min="0" step="any" class="form-control form-control-lg" formControlName="facteur" />
            </div>
            @if (apercu()) { <div class="small p-2 rounded" style="background:var(--sm-primary-lt);color:var(--sm-primary-dk)">{{ apercu() }}</div> }
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary btn-lg" (click)="closeModal()">Annuler</button>
            <button class="btn btn-success btn-lg" (click)="creer()"><i class="fa-solid fa-check me-1"></i>Créer</button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class CondVenteModalComponent implements OnInit {
  @Input() data!: { code_article: string; nom_article: string };
  @Input() closeModal!: (result?: any) => void;

  private cache = inject(CacheService);
  private condSv = inject(ConditionnementService);
  private prixSv = inject(PrixService);
  private fb = inject(FormBuilder);

  erreur = signal('');
  presets: { nom: string; facteur: number }[] = [];

  form = this.fb.group({
    nom: ['', [Validators.required, Validators.maxLength(30)]],
    facteur: [null as number | null, [Validators.required, Validators.min(0.001)]],
  });

  private article() { return this.cache.getArticles().find(a => a.code_article === this.data.code_article); }
  symbole(): string { return UNITES.find(u => u.id === this.article()?.unite_stock_id)?.symbole ?? 'unité(s)'; }

  ngOnInit(): void {
    const modeles = SUGGESTIONS_COND[this.article()?.unite_stock_id ?? ''] ?? SUGGESTIONS_DEFAUT;
    const deja = new Set(this.condSv.actifs(this.data.code_article).map(c => +c.facteur_conversion));
    this.presets = modeles
      .filter(m => m.facteur !== 1 && m.usage !== 'ACHAT' && !deja.has(m.facteur))
      .map(m => ({ nom: m.nom, facteur: m.facteur }));
  }

  appliquer(p: { nom: string; facteur: number }): void { this.form.patchValue({ nom: p.nom, facteur: p.facteur }); }

  apercu(): string {
    const a = this.article(), f = +this.form.value.facteur! || 0;
    if (!a || !(f > 0)) return '';
    const p = this.prixSv.prixConditionnement(a, f);
    return `1 ${this.form.value.nom || 'conditionnement'} = ${f} ${this.symbole()} · détail ${p.prix_detail} F · gros ${p.prix_grossiste} F (dès ${p.qte_min_grossiste})`;
  }

  creer(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    try {
      const v = this.form.getRawValue();
      this.closeModal(this.condSv.creerDepuisCaisse(this.data.code_article, v.nom!, +v.facteur!));
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
    }
  }
}