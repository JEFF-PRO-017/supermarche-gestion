// annulation-ticket-modal.component.ts — annulation d'un ticket avec retour en stock
import { Component, Input, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CacheService } from '../../../core/services/cache.service';
import { VenteService } from '../../../core/services/vente.service';
import { LigneVente, Ticket } from '../../../core/models/supermarche.models';
import { UNITES } from '../../../core/models/referentiels.constants';

@Component({
  selector: 'app-annulation-ticket-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal fade" tabindex="-1">
      <div class="modal-dialog modal-dialog-scrollable" style="max-width:560px">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title fw-semibold text-danger"><i class="fa-solid fa-ban me-2"></i>Annuler le ticket</h5>
            <button type="button" class="btn-close" (click)="closeModal()"></button>
          </div>

          <div class="modal-body">
            <div class="d-flex justify-content-between flex-wrap gap-1">
              <code>{{ data.ticket.id_ticket }}</code>
              <span class="small text-muted">{{ data.ticket.date_heure | date:'dd/MM/yyyy HH:mm' }} · {{ data.ticket.nom_caissier }}</span>
            </div>
            <div class="fs-4 fw-bold mb-3">{{ data.ticket.montant_total | number }} F</div>

            @if (erreur()) { <div class="alert alert-danger py-2 small">{{ erreur() }}</div> }
            @if (!data.lignes.length) {
              <div class="alert alert-warning py-2 small">Aucune ligne trouvée pour ce ticket : annulation impossible.</div>
            }

            <div class="small fw-semibold mb-1">Retour en stock</div>
            <table class="table table-sm align-middle">
              <thead><tr><th>Article</th><th>Vendu</th><th class="text-end">Retour</th></tr></thead>
              <tbody>
                @for (l of data.lignes; track l.id_ligne) {
                  <tr>
                    <td class="small">{{ l.nom_article }}</td>
                    <td class="small">{{ l.quantite | number:'1.0-3' }}{{ l.nom_conditionnement ? ' ' + l.nom_conditionnement : '' }}</td>
                    <td class="small text-end fw-semibold">
                      @if (existe(l.code_article)) { +{{ unites(l) | number:'1.0-3' }} {{ symbole(l.code_article) }} }
                      @else { <span class="text-danger">article supprimé</span> }
                    </td>
                  </tr>
                }
              </tbody>
            </table>

            <label class="form-label small fw-semibold">Motif de l'annulation *</label>
            <div class="d-flex flex-wrap gap-2 mb-2">
              @for (m of motifs; track m) {
                <button type="button" class="btn btn-outline-secondary btn-sm" style="min-height:40px" (click)="motif.set(m)">{{ m }}</button>
              }
            </div>
            <input class="form-control form-control-lg" maxlength="120" placeholder="Précisez le motif"
                   [ngModel]="motif()" (ngModelChange)="motif.set($event)" />

            <div class="alert alert-warning small mt-3 mb-0">
              L'annulation est <strong>définitive</strong>. Le ticket reste consultable mais est marqué « Annulé » et sort du chiffre d'affaires.
              Les quantités reviennent en stock. <strong>Remboursez le client en caisse</strong> : l'application n'enregistre aucune sortie d'argent.
            </div>
          </div>

          <div class="modal-footer">
            <button class="btn btn-secondary btn-lg" [disabled]="saving()" (click)="closeModal()">Retour</button>
            <button class="btn btn-danger btn-lg" [disabled]="saving() || !data.lignes.length" (click)="confirmer()">
              @if (saving()) { <span class="spinner-border spinner-border-sm me-1"></span> }
              <i class="fa-solid fa-ban me-1"></i>Confirmer l'annulation
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AnnulationTicketModalComponent {
  @Input() data!: { ticket: Ticket; lignes: LigneVente[] };
  @Input() closeModal!: (result?: any) => void;

  private cache = inject(CacheService);
  private venteSv = inject(VenteService);

  readonly motifs = ['Erreur de saisie', "Le client a changé d'avis", 'Produit défectueux', 'Erreur de prix'];
  motif = signal('');
  erreur = signal('');
  saving = signal(false);

  private article(code: string) { return this.cache.getArticles().find(a => a.code_article === code); }
  existe(code: string): boolean { return !!this.article(code); }
  symbole(code: string): string { return UNITES.find(u => u.id === this.article(code)?.unite_stock_id)?.symbole ?? ''; }
  unites(l: LigneVente): number { return +(l.quantite_stock as any) || +l.quantite || 0; }

  async confirmer(): Promise<void> {
    if (this.motif().trim().length < 3) { this.erreur.set("Indiquez le motif de l'annulation."); return; }
    this.saving.set(true);
    this.erreur.set('');
    try {
      this.closeModal(await this.venteSv.annuler(this.data.ticket, this.data.lignes, this.motif()));
    } catch (e: any) {
      this.erreur.set(e?.message ?? 'Erreur.');
      this.saving.set(false);
    }
  }
}