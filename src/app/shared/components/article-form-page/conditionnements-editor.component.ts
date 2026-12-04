// conditionnements-editor.component.ts — tableau des conditionnements (prix calculés, non modifiables)
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CacheService } from '../../../core/services/cache.service';
import { PrixService } from '../../../core/services/prix.service';
import { Conditionnement } from '../../../core/models/supermarche.models';

@Component({
  selector: 'app-conditionnements-editor',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="form-text mb-2">{{ aide }}</div>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-2">
        <thead class="table-light">
          <tr><th>Nom</th><th style="width:90px">Facteur</th><th style="width:130px">Usage</th>
              <th style="width:100px">P. détail</th><th style="width:100px">P. gros</th>
              <th style="width:90px">Gros dès</th><th style="width:36px"></th></tr>
        </thead>
        <tbody>
          @for (c of conds; track $index; let i = $index) {
            @if (c.statut !== 'INACTIF') {
              <tr>
                <td><input class="form-control form-control-sm" [value]="c.nom" (input)="set(i, 'nom', $any($event.target).value)" /></td>
                <td>
                  @if (i === 0) { <input class="form-control form-control-sm" value="1" disabled /> }
                  @else { <input type="number" min="0" class="form-control form-control-sm" [value]="c.facteur_conversion || ''"
                                 (input)="set(i, 'facteur_conversion', $any($event.target).value)" /> }
                </td>
                <td>
                  <select class="form-select form-select-sm" [value]="c.usage ?? 'ACHAT_VENTE'" (change)="set(i, 'usage', $any($event.target).value)">
                    <option value="ACHAT_VENTE">Achat + vente</option>
                    <option value="VENTE">Vente</option>
                    <option value="ACHAT">Achat</option>
                  </select>
                </td>
                <td class="small">{{ f(i) ? (prix(i).prix_detail | number) + ' F' : '—' }}</td>
                <td class="small text-primary">{{ f(i) ? (prix(i).prix_grossiste | number) + ' F' : '—' }}</td>
                <td class="small">{{ f(i) ? prix(i).qte_min_grossiste : '—' }}</td>
                <td>
                  @if (i > 0) {
                    <button type="button" class="btn-icon" title="Retirer" (click)="retirer(i)">
                      <i class="fa-solid fa-trash" style="font-size:11px"></i>
                    </button>
                  }
                </td>
              </tr>
            }
          }
        </tbody>
      </table>
    </div>
    <button type="button" class="btn-sm-outline" (click)="ajouter()">
      <i class="fa-solid fa-plus" style="font-size:11px;margin-right:4px"></i>Ajouter un conditionnement
    </button>
    <div class="form-text mt-1">La première ligne (facteur 1) est l'unité de base et ne peut pas être retirée.</div>
  `,
})
export class ConditionnementsEditorComponent {
  @Input() conds: Conditionnement[] = [];
  @Input() prixBase = { prix_detail: 0, prix_grossiste: 0, qte_min_grossiste: 1 };
  @Input() aide = '';
  @Output() condsChange = new EventEmitter<Conditionnement[]>();

  private cache = inject(CacheService);
  private prixSv = inject(PrixService);

  f(i: number): number { return i === 0 ? 1 : +(this.conds[i]?.facteur_conversion) || 0; }
  prix(i: number) { return this.prixSv.prixConditionnement(this.prixBase, this.f(i)); }

  set(i: number, champ: keyof Conditionnement, val: string): void {
    const v = champ === 'facteur_conversion' ? +val : val;
    this.condsChange.emit(this.conds.map((c, k) => k === i ? ({ ...c, [champ]: v } as Conditionnement) : c));
  }

  ajouter(): void {
    this.condsChange.emit([...this.conds, { id: '', code_article: '', nom: '', facteur_conversion: 0, usage: 'VENTE', statut: 'ACTIF' }]);
  }

  // Déjà enregistré : désactivé (il peut figurer dans des ventes). Sinon : retiré.
  retirer(i: number): void {
    const c = this.conds[i];
    const persiste = !!c.id && this.cache.getConditionnements().some(x => x.id === c.id);
    this.condsChange.emit(persiste
      ? this.conds.map((x, k) => k === i ? { ...x, statut: 'INACTIF' as const } : x)
      : this.conds.filter((_, k) => k !== i));
  }
}