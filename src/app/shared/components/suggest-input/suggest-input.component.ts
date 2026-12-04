// suggest-input.component.ts — champ texte avec propositions (nom / description)
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Suggestion, SuggestionService } from '../../../core/services/suggestion.service';

@Component({
  selector: 'app-suggest-input',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="position-relative">
      <input class="form-control" [class.is-invalid]="invalide" [formControl]="control"
             [placeholder]="placeholder" [attr.maxlength]="maxlength" autocomplete="off"
             (input)="onSaisie()" (focus)="rafraichir()" (blur)="onBlur()" (keydown)="onKey($event)" />

      @if (ouvert() && (liste().length || peutWeb() || message())) {
        <ul class="list-group shadow-sm"
            style="position:absolute;z-index:1050;left:0;right:0;max-height:260px;overflow:auto"
            (mousedown)="$event.preventDefault()">
          @for (s of liste(); track $index; let i = $index) {
            <li class="list-group-item list-group-item-action py-1 px-2" style="cursor:pointer"
                [class.active]="i === actif()" (click)="choisir(s)">
              <div class="small fw-medium">{{ s.texte }}</div>
              @if (s.detail) {
                <div style="font-size:11px;opacity:.75">
                  <i class="fa-solid" [class.fa-globe]="s.source === 'web'" [class.fa-box]="s.source === 'catalogue'"></i>
                  {{ s.detail }}
                </div>
              }
            </li>
          }
          @if (message()) {
            <li class="list-group-item py-1 px-2 small text-muted">{{ message() }}</li>
          }
          @if (peutWeb()) {
            <li class="list-group-item list-group-item-action py-1 px-2 small text-primary" style="cursor:pointer"
                (click)="chercherEnLigne()">
              <i class="fa-solid fa-globe me-1"></i>Chercher « {{ control.value }} » en ligne
            </li>
          }
          @if (webEnCours()) {
            <li class="list-group-item py-1 px-2 small text-muted">
              <span class="spinner-border spinner-border-sm me-1"></span>Recherche en cours…
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class SuggestInputComponent {
  @Input({ required: true }) control!: FormControl<string | null>;
  @Input() type: 'nom' | 'description' = 'nom';
  @Input() placeholder = '';
  @Input() maxlength = 80;
  @Input() invalide = false;
  @Input() categorieId = '';
  @Output() choisi = new EventEmitter<Suggestion>();

  private sugg = inject(SuggestionService);

  liste = signal<Suggestion[]>([]);
  ouvert = signal(false);
  actif = signal(-1);
  message = signal('');
  webEnCours = signal(false);

  private texte() { return (this.control.value ?? '').trim(); }

  peutWeb(): boolean {
    return this.type === 'nom' && this.texte().length >= 3 && !this.webEnCours();
  }

  onSaisie(): void { this.message.set(''); this.rafraichir(); }

  rafraichir(): void {
    const q = this.control.value ?? '';
    const l = this.type === 'nom'
      ? this.sugg.nomsCatalogue(q)
      : this.sugg.descriptions(q, this.categorieId);
    this.liste.set(l);
    this.actif.set(-1);
    this.ouvert.set(l.length > 0 || this.peutWeb());
  }

  async chercherEnLigne(): Promise<void> {
    const q = this.texte();
    this.webEnCours.set(true);
    this.message.set('');
    const r = await this.sugg.nomsWeb(q);
    this.webEnCours.set(false);
    if (r.erreur) { this.message.set(r.erreur); return; }
    if (!r.items.length) { this.message.set('Aucun résultat en ligne.'); return; }
    this.liste.set([...this.sugg.nomsCatalogue(q), ...r.items].slice(0, 10));
    this.ouvert.set(true);
  }

  choisir(s: Suggestion): void {
    this.control.setValue(s.texte);
    if (this.type === 'nom') this.sugg.retenirDescription(s.description);
    this.ouvert.set(false);
    this.choisi.emit(s);
  }

  onBlur(): void {
    const v = this.sugg.formater(this.control.value ?? '');
    if (v !== (this.control.value ?? '')) this.control.setValue(v);
    this.ouvert.set(false);
  }

  onKey(e: KeyboardEvent): void {
    const n = this.liste().length;
    if (!this.ouvert() || !n) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.actif.set((this.actif() + 1) % n); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.actif.set((this.actif() - 1 + n) % n); }
    else if (e.key === 'Enter' && this.actif() >= 0) { e.preventDefault(); this.choisir(this.liste()[this.actif()]); }
    else if (e.key === 'Escape') this.ouvert.set(false);
  }
}