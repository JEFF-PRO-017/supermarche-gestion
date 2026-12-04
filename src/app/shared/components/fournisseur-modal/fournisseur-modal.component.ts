// fournisseur-modal.component.ts — création d'un fournisseur (réutilisable)
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { StockService } from '../../../core/services/stock.service';

@Component({
  selector: 'app-fournisseur-modal',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule],
  template: `
    <div class="modal fade" tabindex="-1">
      <div class="modal-dialog" style="max-width:460px">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title fw-semibold"><i class="fa-solid fa-truck me-2 text-success"></i>Nouveau fournisseur</h5>
            <button type="button" class="btn-close" (click)="closeModal()"></button>
          </div>
          <div class="modal-body" [formGroup]="form">
            <p class="small text-muted">Seul le nom est obligatoire. Le fournisseur sera ensuite proposé dans tous les approvisionnements.</p>
            @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }
            <div class="mb-2">
              <label class="form-label small fw-semibold">Nom *</label>
              <input class="form-control form-control-sm" formControlName="nom" maxlength="60"
                     [class.is-invalid]="form.get('nom')?.invalid && form.get('nom')?.touched" />
            </div>
            <div class="mb-2">
              <label class="form-label small fw-semibold">Téléphone</label>
              <input class="form-control form-control-sm" formControlName="telephone" placeholder="+237 6XX XX XX XX"
                     [class.is-invalid]="form.get('telephone')?.invalid" />
              @if (form.get('telephone')?.invalid) { <div class="form-text text-danger">Numéro invalide.</div> }
            </div>
            <div>
              <label class="form-label small fw-semibold">Adresse</label>
              <input class="form-control form-control-sm" formControlName="adresse" />
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" (click)="closeModal()">Annuler</button>
            <button class="btn btn-success" (click)="creer()">
              <i class="fa-solid fa-check me-1"></i>Créer
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class FournisseurModalComponent implements OnInit {
  @Input() data?: { nom?: string };
  @Input() closeModal!: (result?: any) => void;

  private stock = inject(StockService);
  private fb = inject(FormBuilder);
  erreur = signal('');

  form = this.fb.group({
    nom: ['', [Validators.required, Validators.maxLength(60)]],
    telephone: ['', Validators.pattern(/^\+?[\d\s.-]{6,20}$/)],
    adresse: [''],
  });

  ngOnInit() { if (this.data?.nom) this.form.patchValue({ nom: this.data.nom }); }

  creer(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    try {
      const v = this.form.getRawValue();
      const f = this.stock.creerFournisseur(v.nom!, v.telephone || undefined, v.adresse || undefined);
      this.closeModal(f);          // renvoie le fournisseur créé au modal appelant
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
    }
  }
}