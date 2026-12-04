// appro-modal.component.ts — approvisionnement (réutilisable)
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { CacheService } from '../../../core/services/cache.service';
import { ConditionnementService } from '../../../core/services/conditionnement.service';
import { StockService, SaisieAppro } from '../../../core/services/stock.service';
import { Conditionnement } from '../../../core/models/supermarche.models';
import { ModalService } from '@shared/components/modal.service';
import { FournisseurModalComponent } from '../fournisseur-modal/fournisseur-modal.component';

export interface ResultatApproDiffere { saisie: SaisieAppro; index: number; }

export interface ApproModalData {
  code_article: string;
  nom_article: string;
  differe?: boolean;                    // true = article pas encore enregistré
  conditionnements?: Conditionnement[]; // brouillons (mode différé uniquement)
  prix_detail?: number;                 // pour la marge estimée
  initial?: ResultatApproDiffere;       // pour rouvrir une saisie
}

@Component({
  selector: 'app-appro-modal',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule],
  template: `
    <div class="modal fade" tabindex="-1">
      <div class="modal-dialog modal-dialog-scrollable" style="max-width:520px">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title fw-semibold"><i class="fa-solid fa-arrow-up me-2 text-success"></i>Approvisionnement</h5>
            <button type="button" class="btn-close" (click)="closeModal()"></button>
          </div>

          <div class="modal-body" [formGroup]="form">
            <div class="small text-muted mb-2">
              Article : <strong>{{ data.nom_article }}</strong>
              @if (!data.differe) { · stock actuel : <strong>{{ stockCourant() | number }}</strong> }
            </div>

            @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }

            @if (!options.length) {
              <div class="alert alert-warning small">
                {{ data.differe
                  ? "Aucun conditionnement d'achat. À l'étape 3, utilisez l'usage « Achat » ou « Achat + vente »."
                  : "Aucun conditionnement d'achat enregistré pour cet article. Ouvrez sa fiche, ajoutez-en un, puis réessayez." }}
              </div>
            } @else {
              <div class="mb-2">
                <label class="form-label small fw-semibold">Conditionnement reçu</label>
                <select class="form-select form-select-sm" formControlName="cond">
                  @for (o of options; track o.index) {
                    <option [ngValue]="o.index">{{ o.c.nom }} (×{{ o.c.facteur_conversion }})</option>
                  }
                </select>
              </div>

              <div class="row g-2 mb-2">
                <div class="col-6">
                  <label class="form-label small fw-semibold">Quantité reçue *</label>
                  <input type="number" min="0" class="form-control form-control-sm" formControlName="quantite" />
                  <div class="form-text">Nombre de « {{ sel()?.nom }} » livrés</div>
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold">Prix d'achat (F) *</label>
                  <input type="number" min="0" class="form-control form-control-sm" formControlName="prix" />
                  <div class="form-text">Prix payé pour 1 « {{ sel()?.nom }} »</div>
                </div>
              </div>

              @if (stockAjoute() > 0) {
                <div class="small mb-2 p-2 rounded" style="background:var(--sm-primary-lt);color:var(--sm-primary-dk)">
                  + {{ stockAjoute() | number }} unités
                  @if (!data.differe) { → nouveau stock : {{ stockCourant() + stockAjoute() | number }} }
                  @if (prixUnit() > 0) { · achat : {{ prixUnit() | number:'1.0-2' }} F / unité }
                  @if (margeTxt()) { · {{ margeTxt() }} }
                </div>
              }

              <div class="mb-2">
                <label class="form-label small fw-semibold">Fournisseur</label>
                <div class="input-group input-group-sm">
                  <select class="form-select" formControlName="fournisseur_id">
                    <option value="">— Aucun —</option>
                    @for (fr of fournisseurs(); track fr.id) { <option [value]="fr.id">{{ fr.nom }}</option> }
                  </select>
                  <button type="button" class="btn btn-outline-success" (click)="nouveauFournisseur()">
                    <i class="fa-solid fa-plus me-1"></i>Nouveau
                  </button>
                </div>
                @if (!fournisseurs().length) { <div class="form-text">Aucun fournisseur : cliquez sur « Nouveau » pour en créer un.</div> }
              </div>

              <div class="mb-2">
                <label class="form-label small fw-semibold">Réf. bon de livraison</label>
                <input class="form-control form-control-sm" formControlName="reference" />
              </div>

              <button type="button" class="btn btn-link btn-sm p-0 mb-2" (click)="plus.set(!plus())">
                <i class="fa-solid" [class.fa-chevron-down]="!plus()" [class.fa-chevron-up]="plus()"></i>
                Lot et péremption (facultatif)
              </button>
              @if (plus()) {
                <div class="row g-2">
                  <div class="col-6">
                    <label class="form-label small fw-semibold">N° de lot</label>
                    <input class="form-control form-control-sm" formControlName="numero_lot" />
                  </div>
                  <div class="col-6">
                    <label class="form-label small fw-semibold">Péremption</label>
                    <input type="date" class="form-control form-control-sm" formControlName="date_peremption" />
                  </div>
                </div>
              }
            }
          </div>

          <div class="modal-footer">
            <button class="btn btn-secondary" (click)="closeModal()">Annuler</button>
            <button class="btn btn-success" [disabled]="saving() || !options.length" (click)="valider()">
              @if (saving()) { <span class="spinner-border spinner-border-sm me-1"></span> }
              <i class="fa-solid fa-check me-1"></i>{{ data.differe ? "Ajouter à l'article" : 'Valider' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ApproModalComponent implements OnInit {
  @Input() data!: ApproModalData;
  @Input() closeModal!: (result?: any) => void;

  private cache = inject(CacheService);
  private condSv = inject(ConditionnementService);
  private stock = inject(StockService);
  private modal = inject(ModalService);
  private fb = inject(FormBuilder);

  saving = signal(false);
  erreur = signal('');
  plus = signal(false);
  options: { c: Conditionnement; index: number }[] = [];

  form = this.fb.group({
    cond: [0], quantite: [0], prix: [0],
    fournisseur_id: [''], reference: [''], numero_lot: [''], date_peremption: [''],
  });

  ngOnInit(): void {
    const code = this.data.code_article;
    if (this.data.differe) {
      this.options = (this.data.conditionnements ?? [])
        .map((c, index) => ({ c, index }))
        .filter(({ c }) => c.statut !== 'INACTIF' && c.usage !== 'VENTE' && !!c.nom?.trim() && +c.facteur_conversion > 0);
    } else {
      const achat = this.condSv.pourAchat(code);
      if (achat.length) this.options = achat.map((c, index) => ({ c, index }));
      else if (!this.cache.getConditionnementsArticle(code).length) {
        // ancien article sans conditionnement : unité de base virtuelle (facteur 1)
        this.options = [{ index: 0, c: { id: '', code_article: code, nom: 'Unité', facteur_conversion: 1, usage: 'ACHAT_VENTE', statut: 'ACTIF' } }];
      }
    }

    const ini = this.data.initial;
    this.form.patchValue({
      cond: ini?.index ?? this.options[0]?.index ?? 0,
      quantite: ini?.saisie.quantite ?? 0,
      prix: ini?.saisie.prix_achat_cond ?? 0,
      fournisseur_id: ini?.saisie.fournisseur_id ?? '',
      reference: ini?.saisie.reference ?? '',
      numero_lot: ini?.saisie.numero_lot ?? '',
      date_peremption: ini?.saisie.date_peremption ?? '',
    });
    if (ini?.saisie.numero_lot || ini?.saisie.date_peremption) this.plus.set(true);
  }

  fournisseurs() { return this.cache.getFournisseurs(); }
  sel(): Conditionnement | undefined { return this.options.find(o => o.index === this.form.value.cond)?.c; }
  private article() { return this.cache.getArticles().find(a => a.code_article === this.data.code_article); }
  stockCourant(): number { return +(this.article()?.stock_actuel ?? 0); }
  stockAjoute(): number { return (+this.form.value.quantite! || 0) * (+(this.sel()?.facteur_conversion??0) || 0); }
  prixUnit(): number {
    const f = +(this.sel()?.facteur_conversion??0) || 0;
    return f ? Math.round(((+this.form.value.prix! || 0) / f) * 100) / 100 : 0;
  }
  margeTxt(): string {
    const pd = this.data.prix_detail ?? +(this.article()?.prix_detail ?? 0);
    const pu = this.prixUnit();
    return pd > 0 && pu > 0 ? `marge détail : ${Math.round((pd - pu) * 100) / 100} F / unité` : '';
  }

  async nouveauFournisseur(): Promise<void> {
    const f = (await this.modal.open(FournisseurModalComponent, {})) as any;
    if (f?.id) this.form.patchValue({ fournisseur_id: f.id });
  }

  async valider(): Promise<void> {
    this.erreur.set('');
    const c = this.sel();
    if (!c) { this.erreur.set('Choisissez un conditionnement.'); return; }
    const v = this.form.value;
    if (v.date_peremption && v.date_peremption < new Date().toISOString().slice(0, 10)) {
      this.erreur.set('La date de péremption est déjà passée.'); return;
    }
    const saisie: SaisieAppro = {
      code_article: this.data.code_article, conditionnement: c,
      quantite: +v.quantite! || 0, prix_achat_cond: +v.prix! || 0,
      fournisseur_id: v.fournisseur_id || undefined, reference: v.reference || undefined,
      numero_lot: v.numero_lot || undefined, date_peremption: v.date_peremption || undefined,
    };
    try {
      this.stock.construireAppro(saisie);     // contrôle quantité, facteur, prix, usage
      if (this.data.differe) {
        this.closeModal({ saisie, index: v.cond } as ResultatApproDiffere);
        return;
      }
      this.saving.set(true);
      await this.stock.approvisionner(saisie);
      this.closeModal(true);
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
      this.saving.set(false);
    }
  }
}