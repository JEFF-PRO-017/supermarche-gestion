// inventaire-article-modal.component.ts — inventaire d'un seul article
import { AfterViewInit, Component, ElementRef, Input, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CacheService } from '../../../core/services/cache.service';
import { StockService } from '../../../core/services/stock.service';
import { UNITES } from '../../../core/models/referentiels.constants';

@Component({
  selector: 'app-inventaire-article-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal fade" tabindex="-1">
      <div class="modal-dialog" style="max-width:440px">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title fw-semibold"><i class="fa-solid fa-clipboard-check me-2 text-warning"></i>Inventaire</h5>
            <button type="button" class="btn-close" (click)="closeModal()"></button>
          </div>
          <div class="modal-body">
            <div class="mb-3">
              <div class="fw-semibold">{{ article()?.nom }}</div>
              <small class="text-muted">{{ data.code_article }}</small>
            </div>
            @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }

            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted">Stock système</span>
              <strong>{{ stock() | number:'1.0-3' }} {{ symbole() }}</strong>
            </div>

            <label class="form-label fw-semibold">Quantité comptée *</label>
            <input #champ type="number" inputmode="decimal" step="any" min="0" class="form-control form-control-lg"
                   [ngModel]="compte()" (ngModelChange)="compte.set($event)" (keydown.enter)="valider()" />

            @if (compte() !== null && compte()! >= 0) {
              <div class="mt-3 p-2 rounded small"
                   [style.background]="ecart() === 0 ? 'var(--sm-primary-lt)' : '#FAEEDA'">
                @if (ecart() === 0) {
                  Aucun écart : l'inventaire sera enregistré sans correction de stock.
                } @else {
                  Écart : <strong>{{ ecart() > 0 ? '+' : '' }}{{ ecart() | number:'1.0-3' }} {{ symbole() }}</strong>.
                  Le stock passera à <strong>{{ compte() | number:'1.0-3' }} {{ symbole() }}</strong>
                  (mouvement de correction enregistré).
                }
              </div>
            }
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary btn-lg" (click)="closeModal()">Annuler</button>
            <button class="btn btn-success btn-lg" [disabled]="saving()" (click)="valider()">
              @if (saving()) { <span class="spinner-border spinner-border-sm me-1"></span> }
              <i class="fa-solid fa-check me-1"></i>Enregistrer
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class InventaireArticleModalComponent implements AfterViewInit {
  @Input() data!: { code_article: string };
  @Input() closeModal!: (result?: any) => void;
  @ViewChild('champ') champ?: ElementRef<HTMLInputElement>;

  private cache = inject(CacheService);
  private stockSv = inject(StockService);

  compte = signal<number | null>(null);
  erreur = signal('');
  saving = signal(false);

  article() { return this.cache.getArticles().find(a => a.code_article === this.data.code_article); }
  stock(): number { return +(this.article()?.stock_actuel ?? 0); }
  symbole(): string { return UNITES.find(u => u.id === this.article()?.unite_stock_id)?.symbole ?? ''; }
  ecart(): number { return Math.round(((this.compte() ?? 0) - this.stock()) * 1000) / 1000; }

  ngAfterViewInit(): void { setTimeout(() => this.champ?.nativeElement.focus(), 350); }   // après l'animation du modal

  async valider(): Promise<void> {
    const c = this.compte();
    if (c === null || !(c >= 0)) { this.erreur.set('Indiquez la quantité comptée (0 ou plus).'); return; }
    this.saving.set(true);
    this.erreur.set('');
    try {
      await this.stockSv.inventorierArticle(this.data.code_article, c);
      this.closeModal(true);
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
      this.saving.set(false);
    }
  }
}