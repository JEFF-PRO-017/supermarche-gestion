
import {
  Component,
  inject,
  signal,
  OnInit,
  HostListener
} from '@angular/core';

import {
  RouterOutlet,
  RouterLink,
  RouterLinkActive
} from '@angular/router';

import { CommonModule } from '@angular/common';

import { AuthService } from './core/services/auth.service';
import { SheetsQueueServiceService } from './core/services/sheets-queue.service';
import { DataService } from './core/services/data.service';
import { ModalService } from '@shared/components/modal.service';
import { ConfirmModalComponent } from './shared/components/confirm-modal/confirm-modal.component';

import { environment } from '../environments/environment';
import { PullToRefreshService } from '@core/services/pull-to-refresh';

@Component({
  selector: 'app-root',
  standalone: true,

  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    CommonModule
  ],

  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {

  // Injection des services
  auth = inject(AuthService);

  private data = inject(DataService);
  private queue = inject(SheetsQueueServiceService);
  private modal = inject(ModalService);
  readonly pullRefresh = inject(PullToRefreshService);

  // Informations de l'application
  app_name = environment.app_name;
  app_name_sm = environment.app_name_sm;

  // États de l'application
  reloading = signal(false);
  online = signal(true);
  menuPlusOuvert = signal(false);

  ngOnInit(): void {

    // Vérifier la connexion Internet au démarrage
    this.online.set(navigator.onLine);

  }

  // Détecter le retour de la connexion Internet
  @HostListener('window:online')
  onOnline(): void {
    this.online.set(true);
  }

  // Détecter la perte de connexion Internet
  @HostListener('window:offline')
  onOffline(): void {
    this.online.set(false);
  }

  // Fermer le menu lorsqu'on clique ailleurs
  @HostListener('document:click')
  fermerMenuExterieur(): void {
    this.menuPlusOuvert.set(false);
  }

  // Fermer le menu avec la touche Échap
  @HostListener('document:keydown.escape')
  fermerMenuEchap(): void {
    this.menuPlusOuvert.set(false);
  }

  // Ouvrir ou fermer le menu
  toggleMenuPlus(event: MouseEvent): void {

    event.stopPropagation();

    this.menuPlusOuvert.update(value => !value);

  }

  // Fermer le menu
  fermerMenuPlus(): void {
    this.menuPlusOuvert.set(false);
  }

  // Déterminer la couleur du badge selon le rôle
  roleBadgeClass(): string {

    const map: Record<string, string> = {
      ADMIN: 'bg-danger',
      GERANT: 'bg-primary',
      CAISSIER: 'bg-success',
    };

    return map[this.auth.user()?.role ?? ''] ?? 'bg-secondary';

  }

  // Nombre d'opérations en attente de synchronisation
  queueSize(): number {
    return this.queue.size();
  }

  // Vider la file d'attente après confirmation
  async viderQueue(): Promise<void> {

    const ok = await this.modal.open(ConfirmModalComponent, {
      titre: 'Vider la file d\'attente',
      message: `Vider ${this.queue.size()} opération(s) en attente ? Ces modifications ne seront PAS envoyées à Google Sheets.`,
    });

    // Décommenter si tu souhaites réellement vider la file
    // if (ok) this.queue.clearQueue();

  }

  // Recharger les données depuis Google Sheets
  async recharger(): Promise<void> {

    // Éviter plusieurs actualisations simultanées
    if (this.reloading()) return;

    this.reloading.set(true);

    try {

      // Recharger les données de l'application
      await this.data.initAppData();

    } finally {

      // Terminer l'actualisation même en cas d'erreur
      this.reloading.set(false);

    }

  }

  // Vider le cache local puis recharger les données
  async invaliderEtRecharger(): Promise<void> {

    // Demander confirmation avant de vider le cache
    const ok = await this.modal.open(ConfirmModalComponent, {
      titre: 'Recharger les données',
      message: 'Vider toutes les données locales et recharger depuis Google Sheets ?',
    });

    if (!ok || this.reloading()) return;

    this.reloading.set(true);

    try {

      // Supprimer les données locales en cache
      this.data.invalidateCache();

      // Récupérer les nouvelles données
      await this.data.initAppData();

    } finally {

      this.reloading.set(false);

    }

  }

  // Actualisation déclenchée par le geste Pull-to-Refresh
// Actualisation déclenchée par le geste Pull-to-Refresh
async actualiserDonnees(): Promise<void> {

  try {

    await this.recharger();

  } finally {

    this.pullRefresh.finishRefresh();

  }

}
  // Terminer le geste et lancer l'actualisation si nécessaire
terminerGesteActualisation(): void {

  this.pullRefresh.onTouchEnd(() => {
    this.actualiserDonnees();
  });

}

}
