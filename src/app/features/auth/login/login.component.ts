
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';

import { AuthService } from '../../../core/services/auth.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    FormsModule,
    CommonModule,
    RouterLink
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {

  private auth = inject(AuthService);
  private router = inject(Router);

  username = '';
  password = '';
  messageErreur = 'Nom d\'utilisateur ou mot de passe incorrect.';

  erreur = signal(false);
  chargement = signal(false);
  afficherPwd = signal(false);

  app_name = environment.app_name;

  async login(): Promise<void> {

    if (!this.username.trim() || !this.password || this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set(false);

    try {

      const rep = await this.auth.login(
        this.username.trim(),
        this.password
      );

      if (rep.success) {
        await this.router.navigate(['/catalogue']);
      } else {
        this.erreur.set(true);
        this.messageErreur = rep.message || 'Une erreur est survenue lors de la connexion.';
      }

    } catch (error: any) {
      this.messageErreur = error.message || 'Une erreur est survenue lors de la connexion.';
      this.erreur.set(true);
    } finally {

      this.chargement.set(false);

    }
  }
}
