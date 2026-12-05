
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

  auth = inject(AuthService);

  private data = inject(DataService);
  private queue = inject(SheetsQueueServiceService);
  private modal = inject(ModalService);

  app_name = environment.app_name;
  app_name_sm = environment.app_name_sm;

  reloading = signal(false);
  online = signal(true);
  menuPlusOuvert = signal(false);

  ngOnInit(): void {

    this.online.set(navigator.onLine);

    window.addEventListener('online', () => {
      this.online.set(true);
    });

    window.addEventListener('offline', () => {
      this.online.set(false);
    });

  }

  // Fermeture du menu lors d'un clic extérieur
  @HostListener('document:click')
  fermerMenuExterieur(): void {
    this.menuPlusOuvert.set(false);
  }

  // Fermeture avec la touche Echap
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

  // Badge couleur selon le rôle
  roleBadgeClass(): string {

    const map: Record<string, string> = {
      ADMIN: 'bg-danger',
      GERANT: 'bg-primary',
      CAISSIER: 'bg-success',
    };

    return map[this.auth.user()?.role ?? ''] ?? 'bg-secondary';

  }

  // Nombre d'opérations en attente
  queueSize(): number {
    return this.queue.size();
  }

  // Vider la file d'attente après confirmation
  async viderQueue(): Promise<void> {

    const ok = await this.modal.open(ConfirmModalComponent, {
      titre: 'Vider la file d\'attente',
      message: `Vider ${this.queue.size()} opération(s) en attente ? Ces modifications ne seront PAS envoyées à Google Sheets.`,
    });

    // if (ok) this.queue.clearQueue();

  }

  // Recharger depuis Sheets sans vider le cache
  async recharger(): Promise<void> {

    if (this.reloading()) return;

    this.reloading.set(true);

    try {
      await this.data.initAppData();
    } finally {
      this.reloading.set(false);
    }

  }

  // Vider le cache local puis recharger
  async invaliderEtRecharger(): Promise<void> {

    const ok = await this.modal.open(ConfirmModalComponent, {
      titre: 'Recharger les données',
      message: 'Vider toutes les données locales et recharger depuis Google Sheets ?',
    });

    if (!ok || this.reloading()) return;

    this.reloading.set(true);

    try {
      this.data.invalidateCache();
      await this.data.initAppData();
    } finally {
      this.reloading.set(false);
    }

  }
}
