// referentiels.constants.ts — listes fixes + suggestions de conditionnements
import { Categorie, Conditionnement, UniteMesure, UsageConditionnement } from './supermarche.models';

export const UNITES: UniteMesure[] = [
  { id: 'UNI-PIECE', nom: 'Pièce',     symbole: 'pce', type: 'PIECE'  },
  { id: 'UNI-G',     nom: 'Gramme',    symbole: 'g',   type: 'POIDS'  },
  { id: 'UNI-KG',    nom: 'Kilogramme', symbole: 'kg', type: 'POIDS'  },
  { id: 'UNI-ML',    nom: 'Millilitre', symbole: 'ml', type: 'VOLUME' },
  { id: 'UNI-L',     nom: 'Litre',     symbole: 'L',   type: 'VOLUME' },
];

export const CATEGORIES: Categorie[] = [
  { id: 'CAT-BOISSONS',  nom: 'Boissons' },
  { id: 'CAT-EAUX',      nom: 'Eaux et jus' },
  { id: 'CAT-LAITIERS',  nom: 'Produits laitiers' },
  { id: 'CAT-EPICERIE',  nom: 'Épicerie' },
  { id: 'CAT-HUILES',    nom: 'Huiles et condiments' },
  { id: 'CAT-CEREALES',  nom: 'Riz, pâtes et céréales' },
  { id: 'CAT-BOULANG',   nom: 'Boulangerie et pâtisserie' },
  { id: 'CAT-VIANDES',   nom: 'Viandes et poissons' },
  { id: 'CAT-FRUITS',    nom: 'Fruits et légumes' },
  { id: 'CAT-SURGELES',  nom: 'Surgelés' },
  { id: 'CAT-HYGIENE',   nom: 'Hygiène et beauté' },
  { id: 'CAT-ENTRETIEN', nom: 'Entretien et ménage' },
  { id: 'CAT-BEBE',      nom: 'Bébé' },
  { id: 'CAT-DIVERS',    nom: 'Divers' },
];

// Modèle de suggestion : copié dans le formulaire, entièrement modifiable avant enregistrement
interface ModeleCond { nom: string; facteur: number; usage: UsageConditionnement; }

// Suggestions par unité de stock (le facteur est exprimé dans cette unité)
export const SUGGESTIONS_COND: Record<string, ModeleCond[]> = {
  'UNI-PIECE': [
    { nom: 'Pièce',     facteur: 1,  usage: 'ACHAT_VENTE' },
    { nom: 'Pack 6',    facteur: 6,  usage: 'VENTE' },
    { nom: 'Pack 12',   facteur: 12, usage: 'VENTE' },
    { nom: 'Carton 12', facteur: 12, usage: 'ACHAT_VENTE' },
    { nom: 'Carton 24', facteur: 24, usage: 'ACHAT' },
  ],
  'UNI-KG': [
    { nom: 'Kg',      facteur: 1,  usage: 'ACHAT_VENTE' },
    { nom: 'Sac 5 kg',  facteur: 5,  usage: 'ACHAT_VENTE' },
    { nom: 'Sac 25 kg', facteur: 25, usage: 'ACHAT_VENTE' },
    { nom: 'Sac 50 kg', facteur: 50, usage: 'ACHAT' },
  ],
  'UNI-G': [
    { nom: 'Gramme',   facteur: 1,    usage: 'VENTE' },
    { nom: '100 g',    facteur: 100,  usage: 'VENTE' },
    { nom: 'Kg',       facteur: 1000, usage: 'ACHAT_VENTE' },
  ],
  'UNI-L': [
    { nom: 'Litre',     facteur: 1,  usage: 'ACHAT_VENTE' },
    { nom: 'Pack 6 L',  facteur: 6,  usage: 'VENTE' },
    { nom: 'Bidon 5 L', facteur: 5,  usage: 'ACHAT_VENTE' },
    { nom: 'Fût 20 L',  facteur: 20, usage: 'ACHAT' },
  ],
  'UNI-ML': [
    { nom: 'Millilitre', facteur: 1,    usage: 'VENTE' },
    { nom: '50 cl',      facteur: 500,  usage: 'ACHAT_VENTE' },
    { nom: 'Litre',      facteur: 1000, usage: 'ACHAT_VENTE' },
  ],
};

// Unité par défaut si rien n'est choisi
export const SUGGESTIONS_DEFAUT: ModeleCond[] = SUGGESTIONS_COND['UNI-PIECE'];

/** Construit la liste de conditionnements proposés pour un article (à modifier dans le formulaire) */
export function proposerConditionnements(codeArticle: string, uniteId?: string): Conditionnement[] {
  const modeles = (uniteId && SUGGESTIONS_COND[uniteId]) || SUGGESTIONS_DEFAUT;
  return modeles.map((m, i) => ({
    id: `CND-${codeArticle}-${i + 1}`,
    code_article: codeArticle,
    nom: m.nom,
    facteur_conversion: m.facteur,
    usage: m.usage,
    statut: 'ACTIF' as const,
  }));
}

// Code article / code-barres interne : 3 à 8 chiffres
export const CODE_ARTICLE_MIN = 3;
export const CODE_ARTICLE_MAX = 8;
export const CODE_ARTICLE_PATTERN = /^\d{3,8}$/;