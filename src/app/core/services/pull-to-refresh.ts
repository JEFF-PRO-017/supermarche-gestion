
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class PullToRefreshService {

  // Position du doigt au début du geste
  private startY = 0;

  // Position actuelle du doigt pendant le déplacement
  private currentY = 0;

  // Indique si une actualisation est déjà en cours
  private isRefreshing = false;

  // Distance minimale à parcourir pour déclencher l'actualisation
  private readonly threshold = 100;

  constructor() {}

  // Détecte le moment où l'utilisateur pose son doigt sur l'écran
  onTouchStart(event: TouchEvent): void {

    // On commence uniquement si la page est tout en haut
    // et qu'aucune actualisation n'est en cours
    if (window.scrollY === 0 && !this.isRefreshing) {

      // On mémorise la position initiale du doigt
      this.startY = event.touches[0].clientY;
    }
  }

  // Détecte le déplacement du doigt sur l'écran
  onTouchMove(event: TouchEvent): void {

    // Ne rien faire si une actualisation est déjà en cours
    // ou si aucun geste n'a été commencé
    if (this.isRefreshing || !this.startY) return;

    // On récupère la nouvelle position du doigt
    this.currentY = event.touches[0].clientY;
  }

  // Vérifie si le déplacement est suffisant pour actualiser les données
  onTouchEnd(callback: () => void): void {

    // Éviter les déclenchements inutiles
    if (this.isRefreshing || !this.startY) return;

    // Calculer la distance parcourue vers le bas
    const distance = this.currentY - this.startY;

    // Vérifier si l'utilisateur a suffisamment tiré vers le bas
    if (distance >= this.threshold) {

      // Signaler qu'une actualisation est en cours
      this.isRefreshing = true;

      // Exécuter la fonction fournie par le composant
      callback();
    }

    // Réinitialiser les positions du doigt
    this.reset();
  }

  // Appelée lorsque l'actualisation est terminée
  finishRefresh(): void {

    // Autoriser une nouvelle actualisation
    this.isRefreshing = false;
  }

  // Remettre les positions du doigt à zéro
  private reset(): void {
    this.startY = 0;
    this.currentY = 0;
  }
  // Annuler le geste lorsque le navigateur interrompt le toucher
resetGesture(): void {
  this.reset();
}
}
