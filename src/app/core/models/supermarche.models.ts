// supermarche.models.ts — entités métier

export type Role = 'ADMIN' | 'GERANT' | 'CAISSIER';
export type TypeVente = 'DETAIL' | 'GROSSISTE';
export type TarifApplique = 'DETAIL' | 'GROSSISTE' | 'GROSSISTE_SEUIL_QTE';
export type TypeMouvement = 'ENTREE' | 'SORTIE_VENTE' | 'CORRECTION';

// ── Nouveaux types (remplacent les booleans) ───────────────────
export type TypeUnite = 'PIECE' | 'POIDS' | 'VOLUME';
export type UsageConditionnement = 'ACHAT' | 'VENTE' | 'ACHAT_VENTE';
export type StatutConditionnement = 'ACTIF' | 'INACTIF';
export type StatutAppro = 'VALIDE' | 'ANNULE';

// ── Utilisateur ────────────────────────────────────────────────
export interface AppUser {
  id: string;
  username: string;
  mot_de_passe: string;  // hash bcrypt
  nom: string;
  role: Role;
}

// ── Référentiels (nouveaux) ────────────────────────────────────
export interface UniteMesure {
  id: string;            // ex: "UNI-PIECE"
  nom: string;
  symbole: string;
  type: TypeUnite;
}

export interface Categorie {
  id: string;            // ex: "CAT-001"
  nom: string;
}

export interface Fournisseur {
  id: string;            // ex: "FRN-001"
  nom: string;
  telephone?: string;
  adresse?: string;
}

// ── Conditionnement (nouveau) ──────────────────────────────────
// Clé du conditionnement par défaut d'un article : "CND-<code_article>-1"
export interface Conditionnement {
  id: string;
  code_article: string;               // lien vers Article
  nom: string;                        // ex: "Pack 6"
  facteur_conversion: number;         // nb d'unités de stock (1 = unité de base)
  usage?: UsageConditionnement;       // défaut: ACHAT_VENTE
  statut?: StatutConditionnement;     // défaut: ACTIF
  prix_achat?: number;
  prix_detail?: number;
  prix_grossiste?: number;
  qte_min_grossiste?: number;
}

// ── Article ────────────────────────────────────────────────────
export interface Article {
  code_article: string;   // 8 chiffres (anciens articles : 5 chiffres acceptés)
  nom: string;
  description: string;
  prix_achat: number;
  prix_detail: number;
  prix_grossiste: number;
  qte_min_grossiste: number;
  stock_actuel: number;   // toujours dans l'unité de stock
  stock_maximum: number;  // facultatif → 0 = non défini
  seuil_alerte: number;

  // Nouveaux champs facultatifs (anciens articles : absents)
  categorie_id?: string;
  unite_stock_id?: string;       // vide = unité historique non définie
  version_modele?: 1 | 2;
  conditionnements?: Conditionnement[];  // rempli en mémoire, non stocké dans SM_ARTICLES
}

// ── Approvisionnement (nouveau) ────────────────────────────────
export interface Approvisionnement {
  id: string;                    // ex: "APP-20260504-001"
  date: string;                  // ISO
  reference?: string;            // n° bon de livraison
  fournisseur_id?: string;
  code_article: string;
  conditionnement_id?: string;
  quantite?: number;             // en nb de conditionnements
  quantite_initiale: number;     // en unité de stock (= quantite × facteur)
  prix_achat_unitaire?: number;  // par unité de stock
  montant_total?: number;
  numero_lot?: string;
  date_peremption?: string;      // ISO
  statut?: StatutAppro;
  id_utilisateur?: string;
}

// ── Ticket (stocké par mois) ───────────────────────────────────
export interface Ticket {
  id_ticket: string;
  date_heure: string;
  type_vente: TypeVente;
  montant_total: number;
  montant_recu: number;
  monnaie_rendue: number;
  id_caissier: string;
  nom_caissier: string;
}

// ── Ligne de vente (stockée par mois) ─────────────────────────
export interface LigneVente {
  id_ligne: string;
  id_ticket: string;
  code_article: string;
  nom_article: string;
  quantite: number;
  prix_unitaire_applique: number;
  tarif_applique: TarifApplique;
  sous_total: number;

  // Facultatifs : absents sur les anciennes ventes
  conditionnement_id?: string;
  nom_conditionnement?: string;
  facteur_conversion?: number;
  quantite_stock?: number;       // quantite × facteur_conversion
  code_barre_scanne?: string;
}

// ── Mouvement de stock (stocké par mois) ──────────────────────
export interface MouvementStock {
  id: string;
  code_article: string;
  type_mouvement: TypeMouvement;
  quantite: number;       // toujours en unité de stock
  date: string;
  id_utilisateur: string;
  reference: string;      // id_ticket si SORTIE_VENTE, id appro si ENTREE
  motif?: string;
  article?: Article;
}

// ── Alerte stock (calculé en mémoire) ─────────────────────────
export interface AlerteStock {
  code_article: string;
  nom: string;
  stock_actuel: number;
  seuil_alerte: number;
  niveau: 'CRITIQUE' | 'FAIBLE';
}

// ── Panier (état local caisse, jamais persisté) ────────────────
export interface LignePanier {
  article: Article;
  quantite: number;
  prix_unitaire: number;
  tarif: TarifApplique;
  sous_total: number;
  code_barre_scanne?: string;
  conditionnement?: Conditionnement;  // absent = vente à l'unité de base
}

export type StatutInventaire = 'EN_COURS' | 'VALIDE';

export interface LigneInventaire {
  code_article: string;
  stock_theorique: number;
  stock_compte: number;
}

export interface Inventaire {
  id: string;
  date: string;
  statut: StatutInventaire;
  id_utilisateur?: string;
  lignes: LigneInventaire[];   // stocké en une cellule (lignes.codec)
}
export type ActionAudit =
  | 'CONNEXION' | 'DECONNEXION'
  | 'ARTICLE_CREE' | 'ARTICLE_MODIFIE' | 'ARTICLE_SUPPRIME'
  | 'CONDITIONNEMENT_CREE'
  | 'FOURNISSEUR_CREE' | 'FOURNISSEUR_MODIFIE' | 'FOURNISSEUR_SUPPRIME'
  | 'UTILISATEUR_CREE' | 'UTILISATEUR_MODIFIE' | 'UTILISATEUR_SUPPRIME';

export interface AuditEntry {
  id: string;
  date: string;               // ISO
  id_utilisateur: string;
  action: ActionAudit;
  entite: string;
  cle?: string;
  detail?: string;
}

export interface Annulation {
  id: string;              // AN-<horodatage>
  date: string;            // ISO
  id_ticket: string;
  id_utilisateur: string;
  motif: string;
  montant: number;         // montant du ticket annulé
}