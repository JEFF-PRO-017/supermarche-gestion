// recu.component.ts
import { Component, OnInit, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CacheService } from '../../../core/services/cache.service';
import { DataService } from '../../../core/services/data.service';
import { LigneVente, Ticket } from '../../../core/models/supermarche.models';
import { environment } from 'src/environments/environment';

@Component({
  selector: 'app-recu',
  standalone: true,
  imports: [CommonModule],
  encapsulation: ViewEncapsulation.None,   // les règles d'impression doivent atteindre toute la page
  template: `
    <div class="container py-4 d-flex justify-content-center">
      <div style="width:100%;max-width:380px">
        <div class="d-flex gap-2 mb-3 recu-actions">
          <button class="btn btn-outline-secondary flex-fill" style="min-height:48px" (click)="imprimer()">
            <i class="fa-solid fa-print me-1"></i> Imprimer
          </button>
          <button class="btn btn-success flex-fill" style="min-height:48px" (click)="nouvelleVente()">
            <i class="fa-solid fa-plus me-1"></i> Nouvelle vente
          </button>
        </div>

        @if (data(); as d) {
          <div class="card border" id="recu-print">
            <!-- template : tout en haut du <div class="card-body">, avant l'en-tête -->
@if (annulation()) {
  <div class="text-center fw-bold text-danger border border-danger rounded py-1 mb-3" style="letter-spacing:.15em">TICKET ANNULÉ</div>
}
            <div class="card-body">
              <div class="text-center pb-3 border-bottom mb-3" style="border-bottom-style:dashed !important">
                <h5 class="fw-bold mb-0">{{ app_name }}</h5>
                <small class="text-muted d-block">Douala, Cameroun · Tél : {{ app_tel }}</small>
                <div class="mt-2"><code class="small">{{ d.ticket.id_ticket }}</code></div>
                <small class="text-muted">
                  {{ d.ticket.date_heure | date:'dd/MM/yyyy HH:mm' }} · {{ d.ticket.nom_caissier }}
                </small>
                <div class="mt-1">
                  <span class="badge {{ d.ticket.type_vente === 'GROSSISTE' ? 'bg-info text-dark' : 'bg-secondary' }}">
                    Vente {{ d.ticket.type_vente }}
                  </span>
                </div>
              </div>

              @for (l of d.lignes; track l.id_ligne) {
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <div class="small fw-semibold">{{ l.nom_article }}</div>
                    <small class="text-muted">
                      {{ l.quantite | number:'1.0-3' }}
                      @if (l.nom_conditionnement) { {{ l.nom_conditionnement }} }
                      à {{ l.prix_unitaire_applique | number }} F
                      <span class="badge ms-1"
                            [class]="l.tarif_applique === 'GROSSISTE' ? 'bg-info text-dark' : 'bg-light text-secondary border'">
                        {{ l.tarif_applique === 'GROSSISTE' ? 'Gros' : 'Détail' }}
                      </span>
                    </small>
                  </div>
                  <strong class="small">{{ l.sous_total | number }} F</strong>
                </div>
              }

              <hr class="my-2" style="border-top-style:dashed">
              <div class="d-flex justify-content-between small text-muted mb-1">
                <span>Paiement</span><span>Espèces</span>
              </div>
              <div class="d-flex justify-content-between small text-muted mb-1">
                <span>Montant reçu</span><span>{{ d.ticket.montant_recu | number }} F</span>
              </div>
              <hr class="my-1">
              <div class="d-flex justify-content-between fw-bold">
                <span>TOTAL</span><span>{{ d.ticket.montant_total | number }} F</span>
              </div>
              <div class="d-flex justify-content-between mt-1">
                <span class="text-muted small">Monnaie rendue</span>
                <span class="fw-bold">{{ d.ticket.monnaie_rendue | number }} F</span>
              </div>

              <div class="text-center text-muted mt-3" style="font-size:11px">
                Merci pour votre achat !<br>Conservez ce reçu pour tout échange.
              </div>
            </div>
          </div>
        } @else if (chargement()) {
          <div class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Recherche du ticket…</div>
        } @else {
          <div class="alert alert-warning">
            <i class="fa-solid fa-triangle-exclamation me-1"></i>Ticket introuvable
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    @media print {
      body * { visibility: hidden !important; }
      #recu-print, #recu-print * { visibility: visible !important; }
      #recu-print { position: absolute; left: 0; top: 0; width: 80mm; border: none !important; box-shadow: none !important; }
      .recu-actions { display: none !important; }
      @page { margin: 4mm; }
    }
  `],
})
export class RecuComponent implements OnInit {
  private cache = inject(CacheService);
  private data$ = inject(DataService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  app_name = environment.app_name;
  app_tel = environment.app_tel;

  // classe : ajouter
  annulation = computed(() => this.cache.getAnnulation(this.idTicket));

  private idTicket = this.route.snapshot.paramMap.get('id') ?? '';
  chargement = signal(true);
  private horsCache = signal<{ ticket: Ticket; lignes: LigneVente[] } | null>(null);

  // Mois courant : cache. Mois passé : lu à la demande dans Sheets.
  data = computed(() => {
    const ticket = this.cache.getTickets().find(t => t.id_ticket === this.idTicket);
    if (ticket) return { ticket, lignes: this.cache.getLignes().filter(l => l.id_ticket === this.idTicket) };
    return this.horsCache();
  });

  async ngOnInit(): Promise<void> {
    if (!this.data()) await this.chercherMoisPasse();
    this.chargement.set(false);
  }

  // TK-<horodatage> (actuel) ou TK-AAAAMMJJ-… (ancien format) : le mois se déduit de l'identifiant
  private async chercherMoisPasse(): Promise<void> {
    let annee = 0, mois = 0;
    const a = /^TK-(\d{13})/.exec(this.idTicket);
    const b = /^TK-(\d{4})(\d{2})\d{2}-/.exec(this.idTicket);
    if (a) { const d = new Date(+a[1]); annee = d.getFullYear(); mois = d.getMonth() + 1; }
    else if (b) { annee = +b[1]; mois = +b[2]; }
    if (!annee) return;
    try {
      const r = await this.data$.loadMonth(annee, mois);
      const ticket = r.tickets.find(t => t.id_ticket === this.idTicket);
      if (ticket) this.horsCache.set({ ticket, lignes: r.lignes.filter(l => l.id_ticket === this.idTicket) });
    } catch { /* feuille absente ou réseau : « Ticket introuvable » */ }
  }

  imprimer(): void { window.print(); }
  nouvelleVente(): void { this.router.navigate(['/caisse']); }
}