// manuel.content.ts — contenu du manuel d'utilisation.
// Pour modifier le manuel, éditez uniquement ce fichier.
// Syntaxe : **gras**   `touche ou code`
// PAGE PUBLIQUE : ne jamais y mettre d'identifiants, de clés, de noms de feuilles ni d'information technique interne.

export type RoleMin = 'CAISSIER' | 'GERANT' | 'ADMIN';

export interface Bloc {
  t: 'p' | 'h' | 'steps' | 'list' | 'tip' | 'info' | 'warn' | 'ex' | 'table';
  v?: string;
  items?: string[];
  cols?: string[];
  rows?: string[][];
}
export interface Section { id: string; titre: string; icone: string; role: RoleMin; resume: string; blocs: Bloc[]; }
export interface Groupe { titre: string; sections: Section[]; }

export const MANUEL_VERSION = 'Décembre 2026';

const p = (v: string): Bloc => ({ t: 'p', v });
const h = (v: string): Bloc => ({ t: 'h', v });
const steps = (items: string[]): Bloc => ({ t: 'steps', items });
const list = (items: string[]): Bloc => ({ t: 'list', items });
const tip = (v: string): Bloc => ({ t: 'tip', v });
const info = (v: string): Bloc => ({ t: 'info', v });
const warn = (v: string): Bloc => ({ t: 'warn', v });
const ex = (v: string): Bloc => ({ t: 'ex', v });
const table = (cols: string[], rows: string[][]): Bloc => ({ t: 'table', cols, rows });

export const GROUPES: Groupe[] = [

  // ════════════════════════════════════════════════════════════════
  {
    titre: 'Pour commencer',
    sections: [
      {
        id: 'presentation', titre: 'Présentation', icone: 'fa-circle-info', role: 'CAISSIER',
        resume: "L'application gère les ventes en caisse, le catalogue, les stocks, les approvisionnements, les inventaires, les fournisseurs et le suivi de l'activité.",
        blocs: [
          p("L'application fonctionne dans un navigateur, sur **tablette** comme sur **ordinateur**. Elle permet de :"),
          list([
            "**Vendre** : encaisser avec un lecteur de codes-barres, la caméra ou la saisie manuelle, au détail ou en gros ;",
            "**Gérer les articles** : produits emballés ou vendus en vrac, avec plusieurs conditionnements (pièce, pack, carton, sac…) ;",
            "**Suivre le stock** : entrées, ventes, corrections et alertes de rupture ;",
            "**Approvisionner** : enregistrer chaque livraison avec son fournisseur, son lot et sa date de péremption ;",
            "**Contrôler** : inventaires, historique des ventes et journal d'activité de chaque utilisateur.",
          ]),
          h('Comment lire ce manuel'),
          p("Chaque section indique le profil auquel elle s'adresse. Utilisez la recherche et le filtre de profil en haut de page pour n'afficher que ce qui vous concerne."),
          info("Les montants sont exprimés en francs (F)."),
        ],
      },
      {
        id: 'concepts', titre: 'Notions essentielles', icone: 'fa-lightbulb', role: 'CAISSIER',
        resume: "Quatre idées suffisent pour comprendre toute l'application : l'unité de stock, le conditionnement, les tarifs détail et gros, le mouvement de stock.",
        blocs: [
          h("L'unité de stock"),
          p("Le stock de chaque article est **toujours compté dans une seule unité** : la pièce, le gramme, le kilogramme, le millilitre ou le litre. C'est l'unité de référence de l'article."),
          h('Le conditionnement'),
          p("Un conditionnement est une façon de vendre ou d'acheter l'article : à l'unité, par pack, par carton, par sac… Chaque conditionnement possède un **facteur** : le nombre d'unités de stock qu'il contient."),
          table(['Conditionnement', 'Facteur', 'Effet sur le stock'], [
            ['Pièce', '1', '1 vendu = 1 pièce retirée'],
            ['Pack de 6', '6', '1 vendu = 6 pièces retirées'],
            ['Carton de 24', '24', '1 vendu = 24 pièces retirées'],
          ]),
          ex("Stock : 120 pièces. Vente de 2 packs de 6 → 12 pièces retirées → stock restant : 108 pièces."),
          h('Détail et gros'),
          p("Chaque article a un prix **détail** et un prix **gros** (pour 1 unité de stock), ainsi qu'un **seuil** : la quantité à partir de laquelle le prix de gros s'applique en vente grossiste. Les prix des packs et des cartons sont calculés automatiquement."),
          h('Le vrac'),
          p("Pour un article en kilogramme, gramme, litre ou millilitre, la quantité peut être décimale (0,5 kg). Pour un article compté à la pièce, seules les quantités entières sont acceptées."),
          h('Les mouvements de stock'),
          p("Chaque variation du stock est enregistrée comme un **mouvement** : **Entrée** (approvisionnement), **Vente** ou **Correction** (inventaire ou ajustement). L'historique permet de retracer toute évolution d'un stock."),
        ],
      },
      {
        id: 'connexion', titre: 'Connexion et session', icone: 'fa-right-to-bracket', role: 'CAISSIER',
        resume: "Chaque personne se connecte avec son propre compte. Toute vente, tout approvisionnement et tout inventaire est enregistré à son nom.",
        blocs: [
          steps([
            "Ouvrez l'application dans le navigateur.",
            "Saisissez votre **identifiant** et votre **mot de passe**, puis validez.",
            "Le catalogue se charge en premier. Les ventes et mouvements du mois se chargent ensuite en arrière-plan : quelques secondes peuvent être nécessaires avant que tous les écrans soient complets.",
          ]),
          h('La session'),
          list([
            "Elle reste ouverte tant que vous êtes actif. Après **20 minutes sans aucune action** (clic, frappe, toucher, défilement), vous êtes déconnecté automatiquement.",
            "Actualiser la page ne vous déconnecte pas. Fermer l'onglet ou le navigateur met fin à la session.",
            "La connexion nécessite Internet.",
          ]),
          warn("Le panier en cours n'est pas conservé après une déconnexion. Terminez ou annulez vos ventes avant de vous éloigner."),
          tip("Déconnectez-vous en fin de service et ne partagez jamais votre mot de passe."),
        ],
      },
      {
        id: 'roles', titre: 'Profils et droits', icone: 'fa-user-shield', role: 'CAISSIER',
        resume: "Trois profils : caissier, gérant et administrateur. Un bouton ou un écran absent est réservé à un profil supérieur.",
        blocs: [
          table(['Action', 'Caissier', 'Gérant', 'Admin'], [
            ['Vendre à la caisse, imprimer un reçu', '✓', '✓', '✓'],
            ['Consulter le catalogue et les stocks', '✓', '✓', '✓'],
            ["Consulter l'historique des ventes", '✓', '✓', '✓'],
            ['Créer un conditionnement à la caisse', '—', '✓', '✓'],
            ['Créer ou modifier un article', '—', '✓', '✓'],
            ['Approvisionner un article', '—', '✓', '✓'],
            ['Réaliser un inventaire', '—', '✓', '✓'],
            ['Créer ou modifier un fournisseur', '—', '✓', '✓'],
            ['Supprimer un article ou un fournisseur', '—', '—', '✓'],
            ["Voir les prix d'achat, marges et bénéfices", '—', '—', '✓'],
            ["Gérer les comptes et consulter le journal d'activité", '—', '—', '✓'],
            ['Annuler un ticket (retour en stock)', '—', '✓', '✓'],
          ]),
          info("Les droits sont contrôlés par l'application. Si un écran ou un bouton n'apparaît pas, demandez à l'administrateur."),
        ],
      },
      {
        id: 'demarrage', titre: 'Démarrage rapide', icone: 'fa-rocket', role: 'CAISSIER',
        resume: "Les premières actions à connaître pour chaque profil.",
        blocs: [
          h('Caissier : une première vente en 5 étapes'),
          steps([
            "Ouvrez la **Caisse** et choisissez **Vente détail** (ou **Vente grossiste**).",
            "Scannez le code-barres de l'article, ou tapez son code ou son nom puis appuyez sur `Entrée`.",
            "Ajustez la quantité et le conditionnement (pack, carton) directement sur la ligne du panier.",
            "Saisissez le **montant reçu**, ou touchez un billet suggéré.",
            "Touchez **Valider** : la monnaie à rendre s'affiche en grand. Imprimez le reçu si le client le souhaite.",
          ]),
          h('Gérant : mettre le catalogue en route'),
          steps([
            "Créez vos **fournisseurs** (page Fournisseurs). Vous pouvez aussi les créer au moment d'un approvisionnement.",
            "Créez chaque **article** : identification, prix pour 1 unité, conditionnements.",
            "Enregistrez la première livraison avec **Approvisionner** : quantité, prix d'achat, fournisseur.",
            "Imprimez les **codes-barres** des articles (icône code-barres du catalogue ou export Word).",
            "Réglez les **seuils d'alerte** pour être prévenu avant la rupture.",
            "Planifiez des **inventaires** réguliers pour contrôler les stocks.",
          ]),
          h('Administrateur'),
          list([
            "Créez les comptes de vos collaborateurs avec le bon rôle (section Comptes utilisateurs).",
            "Consultez les marges dans l'historique et le journal d'activité de chaque utilisateur.",
          ]),
        ],
      },
    ],
  },

  // ════════════════════════════════════════════════════════════════
  {
    titre: 'Vendre en caisse',
    sections: [
      {
        id: 'caisse', titre: 'La caisse : ajouter des articles', icone: 'fa-cash-register', role: 'CAISSIER',
        resume: "La caisse est conçue pour la tablette (boutons larges, caméra) comme pour l'ordinateur (lecteur USB, raccourcis clavier).",
        blocs: [
          h("L'écran"),
          list([
            "**À gauche** : type de vente, barre de saisie, quantité et panier.",
            "**À droite** : total, montant reçu, monnaie à rendre et bouton de validation. Cette colonne reste visible pendant que le panier défile.",
          ]),
          h('Ajouter un article'),
          table(['Méthode', 'Comment faire'], [
            ['Lecteur USB', "Visez le code-barres : l'article est ajouté immédiatement, quel que soit l'endroit où se trouve le curseur."],
            ['Caméra', "Passez en mode **Caméra** et présentez le code devant l'objectif : un bip confirme l'ajout."],
            ['Code saisi', "Tapez le code (3 à 8 chiffres) puis `Entrée`."],
            ['Recherche par nom', "Tapez au moins 2 lettres : une liste apparaît. Touchez l'article, ou utilisez `↑` `↓` puis `Entrée`."],
          ]),
          h('Quantité avant ajout'),
          p("Le champ **Quantité** s'applique au prochain article ajouté, puis revient à 1. Pratique pour un article en plusieurs exemplaires : saisissez 6, puis scannez une fois. Les décimales ne sont acceptées que pour les articles en vrac (poids ou volume)."),
          tip("Scanner deux fois le même article additionne les quantités sur la même ligne."),
          h('Mode de lecture'),
          p("Deux boutons en haut de l'écran : **Scanner / clavier** et **Caméra**. Le choix est mémorisé sur l'appareil : une tablette tactile démarre en caméra, un ordinateur en scanner USB."),
        ],
      },
      {
        id: 'caisse-panier', titre: 'Panier, quantités et conditionnements', icone: 'fa-cart-shopping', role: 'CAISSIER',
        resume: "Chaque ligne se modifie directement : quantité, conditionnement, suppression.",
        blocs: [
          p("Chaque ligne affiche le nom de l'article, le prix unitaire, le tarif appliqué (**Détail** ou **Gros**), la quantité et le sous-total."),
          list([
            "**− / +** : retire ou ajoute 1 à la quantité. Retirer la dernière unité supprime la ligne.",
            "**Saisie directe** : touchez le nombre pour taper une quantité (décimale pour le vrac).",
            "**✕** : retire la ligne.",
            "**Vider** et **Annuler la vente** demandent une confirmation pour éviter une erreur.",
          ]),
          h('Vendre par pack ou par carton'),
          steps([
            "Ajoutez l'article : il est ajouté à l'unité par défaut.",
            "Sur sa ligne, touchez le conditionnement voulu, par exemple **Pack 6** ou **Carton 24**.",
            "Le prix et le total sont recalculés, et l'équivalent en unités s'affiche (« = 12 pce »).",
          ]),
          ex("2 packs de 6 vendus : le panier affiche 2 × Pack 6 et 12 pièces sont retirées du stock."),
          p("Un même article peut figurer sur plusieurs lignes avec des conditionnements différents. Le stock est vérifié sur l'ensemble de ces lignes."),
          h('Créer un conditionnement à la caisse (gérant et administrateur)'),
          steps([
            "Touchez **+ Conditionnement** sur la ligne de l'article.",
            "Choisissez un modèle rapide, ou saisissez un **nom** et un **facteur** (nombre d'unités contenues).",
            "Vérifiez l'aperçu des prix, puis touchez **Créer**.",
            "Le conditionnement est appliqué à la ligne et reste disponible pour les ventes suivantes.",
          ]),
          info("Les prix du nouveau conditionnement sont calculés à partir de ceux de l'article. Un article ancien, créé avant les conditionnements, reçoit automatiquement une unité de base (facteur 1), sans aucun changement de prix ni de stock."),
          warn("Une quantité qui dépasse le stock disponible est refusée, en tenant compte de ce qui est déjà dans le panier."),
        ],
      },
      {
        id: 'caisse-tarifs', titre: 'Tarifs détail et grossiste', icone: 'fa-tags', role: 'CAISSIER',
        resume: "Le type de vente se choisit en haut de la caisse. Changer de type recalcule immédiatement tout le panier.",
        blocs: [
          table(['Type de vente', 'Prix appliqué'], [
            ['Détail', 'Toujours le prix de détail.'],
            ['Grossiste, quantité ≥ seuil', 'Prix de gros.'],
            ['Grossiste, quantité < seuil', "Prix de détail. La ligne indique « gros dès N »."],
          ]),
          ex("Article à 1 200 F au détail et 1 000 F en gros dès 10 unités. En vente grossiste : 10 unités → 1 000 F l'unité ; 9 unités → 1 200 F l'unité."),
          info("Le seuil s'exprime dans le conditionnement vendu : si 10 unités sont requises, il faut 2 packs de 6 pour atteindre le tarif de gros."),
          p("À la validation, tous les prix sont recalculés à partir des données à jour du catalogue : le tarif calculé à ce moment fait foi."),
        ],
      },
      {
        id: 'caisse-paiement', titre: 'Paiement, validation et reçu', icone: 'fa-money-bill-wave', role: 'CAISSIER',
        resume: "Le paiement enregistré est en espèces. La monnaie à rendre s'affiche en grand après la validation.",
        blocs: [
          h('Encaisser'),
          steps([
            "Vérifiez le **total** affiché à droite.",
            "Saisissez le **montant reçu**, ou touchez **Exact** ou un billet suggéré (arrondi au billet supérieur : 500, 1 000, 2 000, 5 000, 10 000 F).",
            "La **monnaie à rendre** s'affiche. Si le montant est insuffisant, la mention **Il manque** apparaît et la validation est bloquée.",
            "Touchez **Valider**.",
          ]),
          tip("Laisser le montant vide équivaut à un paiement exact."),
          h('Après la validation'),
          list([
            "Un encadré vert affiche le **numéro de ticket** et la **monnaie à rendre** en grand format.",
            "Le panier est vidé, prêt pour le client suivant.",
            "Touchez **Imprimer le reçu** pour ouvrir le reçu. L'encadré disparaît dès l'ajout d'un nouvel article.",
          ]),
          warn("Si la validation échoue (par exemple « Stock insuffisant »), rien n'est enregistré et le panier est conservé : corrigez, puis validez à nouveau."),
          info("Chaque vente enregistre le ticket, ses lignes (prix, conditionnement et code lu), les mouvements de stock et le nom du caissier."),
        ],
      },
      {
        id: 'scan', titre: 'Lecture des codes-barres', icone: 'fa-barcode', role: 'CAISSIER',
        resume: "Deux modes : lecteur USB ou Bluetooth (comme un clavier) et caméra de la tablette ou de l'ordinateur.",
        blocs: [
          h('Lecteur USB ou Bluetooth'),
          list([
            "Branchez ou associez le lecteur : il fonctionne comme un clavier.",
            "Touchez **Scanner / clavier** si le mode caméra est actif.",
            "Vous pouvez scanner à tout moment, même si le curseur est dans un autre champ : les caractères du lecteur ne s'y inscrivent pas. La saisie normale au clavier n'est jamais bloquée.",
          ]),
          h('Caméra'),
          list([
            "Autorisez l'accès à la caméra lorsque le navigateur le demande.",
            "Placez le code dans le cadre, bien éclairé, à 10 ou 20 cm.",
            "Touchez l'éclair pour allumer la lampe torche (si l'appareil en dispose).",
            "Plusieurs caméras ? Choisissez-la dans la liste sous l'image.",
            "Un même code n'est pris en compte qu'une fois tant qu'il reste devant l'objectif.",
          ]),
          warn("La caméra ne fonctionne que sur une connexion sécurisée (HTTPS)."),
          info("Formats lus : Code 128 (celui des étiquettes de l'application), Code 39, EAN-13, EAN-8 et QR code. Le code-barres d'un article est son **code article** (3 à 8 chiffres)."),
        ],
      },
      {
        id: 'raccourcis', titre: "Raccourcis clavier et confort d'utilisation", icone: 'fa-keyboard', role: 'CAISSIER',
        resume: "Des raccourcis pour aller vite à l'ordinateur, et des réglages pensés pour le toucher sur tablette.",
        blocs: [
          table(['Touche', 'Action'], [
            ['`F2`', 'Placer le curseur dans la barre de saisie / scan'],
            ['`F4`', 'Placer le curseur dans « Montant reçu »'],
            ['`F9`', 'Valider la vente'],
            ['`Entrée`', "Ajouter l'article saisi ; dans « Montant reçu », valider la vente"],
            ['`↑` `↓`', 'Parcourir les résultats de recherche'],
            ['`Échap`', 'Effacer la saisie'],
          ]),
          h('Sur tablette'),
          list([
            "Les boutons font au moins 44 px pour un usage au doigt.",
            "Le clavier à l'écran ne s'ouvre pas automatiquement : touchez la barre de saisie pour le faire apparaître.",
            "Préférez le mode **paysage** pour voir le panier et le paiement côte à côte.",
          ]),
        ],
      },
      {
        id: 'recu', titre: 'Reçu et réimpression', icone: 'fa-receipt', role: 'CAISSIER',
        resume: "Le reçu peut être imprimé après la vente ou plus tard depuis l'historique, y compris pour un mois passé.",
        blocs: [
          p("Le reçu reprend l'en-tête du magasin, le numéro de ticket, la date, le caissier, chaque ligne (quantité, conditionnement, prix, tarif), le total, le montant reçu et la monnaie rendue."),
          steps([
            "Depuis la caisse : touchez **Imprimer le reçu** après la validation.",
            "Depuis l'historique : touchez l'icône imprimante sur la ligne du ticket.",
            "Touchez **Imprimer** : seul le reçu est imprimé, au format ticket 80 mm ou A4 selon l'imprimante choisie.",
          ]),
          tip("Pour une imprimante ticket, sélectionnez-la dans la boîte de dialogue d'impression et désactivez les en-têtes et pieds de page du navigateur."),
          info("Les anciens tickets restent consultables et imprimables. Un ticket d'un mois passé est retrouvé automatiquement."),
        ],
      },
    ],
  },

  // ════════════════════════════════════════════════════════════════
  {
    titre: 'Catalogue et stock',
    sections: [
      {
        id: 'catalogue', titre: 'Le catalogue', icone: 'fa-boxes-stacked', role: 'CAISSIER',
        resume: "Tous les articles avec leur prix, leur stock et leur niveau d'alerte.",
        blocs: [
          h('Rechercher et filtrer'),
          list([
            "Recherche par **code ou nom**.",
            "Filtre **En alerte** ou **Stock OK**.",
            "Pagination réglable : 5, 10, 20 ou 50 lignes.",
          ]),
          h("Niveaux d'alerte"),
          table(['Badge', 'Condition', 'Signification'], [
            ['En stock', 'stock supérieur à 1,5 × le seuil', 'Situation normale'],
            ['Stock faible', 'stock entre le seuil et 1,5 × le seuil', 'Prévoir un réapprovisionnement (ligne jaune)'],
            ['Rupture imminente', 'stock inférieur ou égal au seuil', 'Réapprovisionner rapidement (ligne rouge)'],
          ]),
          p("Le nombre d'articles en alerte est rappelé en haut de la page."),
          h('Les boutons de chaque ligne'),
          table(['Bouton', 'Action', 'Profil'], [
            ['Œil', 'Ouvrir la fiche détaillée', 'Tous'],
            ['Code-barres', "Télécharger l'étiquette (SVG)", 'Tous'],
            ['Flèche vers le haut', 'Approvisionner', 'Gérant, admin'],
            ['Presse-papiers coché', "Inventaire de l'article", 'Gérant, admin'],
            ['Crayon', 'Modification rapide', 'Gérant, admin'],
            ['Corbeille', 'Supprimer (avec confirmation)', 'Admin'],
          ]),
          p("**Nouveau** (en haut à droite) ouvre la page de création d'un article. **Export Word (page)** génère un document avec les codes-barres des articles affichés sur la page courante."),
          warn("La suppression d'un article est définitive. Les ventes passées conservent le nom et le prix enregistrés au moment de la vente."),
        ],
      },
      {
        id: 'article-creation', titre: 'Créer un article', icone: 'fa-plus', role: 'GERANT',
        resume: "La page de création est organisée en cinq étapes. Les messages d'aide sous chaque champ vous guident.",
        blocs: [
          h('1. Identification'),
          list([
            "**Code article** : de 3 à 8 chiffres, unique. Il sert de code-barres. La baguette magique génère un code libre de 8 chiffres. Un code déjà utilisé est refusé.",
            "**Nom** : des propositions apparaissent dès 2 lettres (articles déjà au catalogue, ce qui évite les doublons). **Chercher en ligne** interroge la base Open Food Facts. La première lettre passe automatiquement en majuscule.",
            "**Description** : facultative. Cliquez dans le champ pour voir des descriptions déjà utilisées, notamment dans la même catégorie.",
            "**Catégorie** : à choisir dans la liste (Boissons, Épicerie, Produits laitiers, Hygiène, Entretien…).",
            "**Unité de stock** : pièce, gramme, kilogramme, millilitre ou litre. Elle détermine la façon de compter le stock et propose des conditionnements adaptés. Elle ne peut plus être modifiée une fois définie.",
          ]),
          info("Les suggestions en ligne ne sont demandées que lorsque vous cliquez sur « Chercher en ligne » : le texte saisi n'est envoyé qu'à ce moment. Elles couvrent surtout les produits alimentaires."),
          h('2. Tarification'),
          p("Saisissez les prix d'**une seule unité de stock** (par exemple 1 bouteille) : prix de vente au détail, prix de vente en gros, et quantité à partir de laquelle le prix de gros s'applique. Le prix de gros ne peut pas dépasser le prix de détail."),
          info("Le prix d'achat ne se saisit pas ici : il est renseigné à chaque approvisionnement."),
          h('3. Conditionnements'),
          p("Voir la section « Conditionnements et calcul des prix »."),
          h('4. Approvisionnement (facultatif)'),
          p("À la création, le stock démarre à 0. Touchez **Ajouter un premier approvisionnement** pour enregistrer la première livraison : elle est enregistrée avec l'article. Vous pouvez aussi approvisionner plus tard."),
          h('5. Seuils de stock'),
          list([
            "**Seuil d'alerte** (obligatoire) : en dessous, l'article passe en alerte.",
            "**Stock maximum** (facultatif).",
          ]),
          h('Enregistrer'),
          table(['Bouton', 'Effet'], [
            ['Enregistrer', 'Enregistre et retourne au catalogue'],
            ['Enr. + Nouveau', "Enregistre et vide le formulaire pour saisir l'article suivant"],
            ['Enr. + Modifier', 'Enregistre et reste sur la page pour poursuivre'],
          ]),
          tip("Après « Enr. + Modifier », patientez quelques secondes avant de modifier l'article ou de l'approvisionner : l'enregistrement est transmis en arrière-plan."),
        ],
      },
      {
        id: 'article-tarifs', titre: 'Conditionnements et calcul des prix', icone: 'fa-calculator', role: 'GERANT',
        resume: "Les prix des packs et des cartons se calculent tout seuls à partir des prix de l'unité. Ils ne se saisissent pas à la main.",
        blocs: [
          p("Dès que vous choisissez l'unité de stock, une liste de conditionnements usuels est proposée (pour une pièce : Pièce, Pack 6, Pack 12, Carton 12, Carton 24). Vous pouvez tout modifier avant d'enregistrer."),
          table(['Colonne', 'Rôle'], [
            ['Nom', 'Libellé affiché en caisse'],
            ['Facteur', "Nombre d'unités de stock contenues (carton de 24 = 24). Fixé à 1 sur la première ligne"],
            ['Usage', "**Achat + vente**, **Vente** ou **Achat** : où le conditionnement est proposé (caisse pour la vente, approvisionnement pour l'achat)"],
            ['P. détail, P. gros, Gros dès', 'Calculés automatiquement, non modifiables'],
          ]),
          h('Formules'),
          list([
            "Prix détail du conditionnement = prix détail de l'unité × facteur.",
            "Prix gros du conditionnement = prix gros de l'unité × facteur.",
            "Seuil de gros = seuil de l'unité ÷ facteur, arrondi à l'entier supérieur (1 au minimum).",
          ]),
          ex("Pièce : détail 1 200 F, gros 1 000 F dès 10 unités. Pack 6 → 7 200 F au détail, 6 000 F en gros dès 2 packs. Carton 24 → 28 800 F au détail, 24 000 F en gros dès 1 carton."),
          h('Gérer la liste'),
          list([
            "**Ajouter un conditionnement** : nouvelle ligne à compléter (nom et facteur obligatoires).",
            "**Retirer** : un conditionnement jamais enregistré est supprimé ; un conditionnement déjà enregistré est **désactivé** (il n'est plus proposé mais reste visible dans l'historique des ventes).",
            "La première ligne (facteur 1) est l'unité de base : elle ne peut pas être retirée.",
          ]),
          tip("Les prix des conditionnements suivent toujours ceux de l'unité : modifiez le prix de l'article et ils sont recalculés."),
        ],
      },
      {
        id: 'article-modification', titre: 'Modifier un article', icone: 'fa-pen', role: 'GERANT',
        resume: "Une modification rapide pour les prix et les informations, une page complète pour les conditionnements.",
        blocs: [
          h('Modification rapide (crayon du catalogue)'),
          p("Elle permet de changer le nom, la description, la catégorie, les prix de vente et les seuils. Si les prix changent, les prix de tous les conditionnements sont recalculés automatiquement."),
          p("Le **stock** et le **prix d'achat** ne se modifient pas ici : ils évoluent uniquement par approvisionnement, inventaire ou correction."),
          h("Page complète de l'article"),
          list([
            "Elle permet en plus de gérer les conditionnements (ajout, désactivation) et d'approvisionner.",
            "Le **code article** et l'**unité de stock** ne sont plus modifiables une fois définis.",
            "À la première modification d'un article ancien, une unité de base (facteur 1) est créée avec ses prix actuels. Son stock et ses prix ne changent pas.",
          ]),
          info("Les articles créés avant l'arrivée des conditionnements continuent de fonctionner à l'identique. Leur unité n'est pas imposée : elle reste « non définie » tant que vous n'en choisissez pas une."),
        ],
      },
      {
        id: 'article-detail', titre: "Fiche détaillée d'un article", icone: 'fa-eye', role: 'CAISSIER',
        resume: "Tout ce qui concerne un article sur une seule page : informations, conditionnements, livraisons et mouvements.",
        blocs: [
          p("Touchez l'icône œil du catalogue. En haut de la fiche, les boutons **Approvisionner**, **Inventaire** et **Modifier** sont réservés au gérant et à l'administrateur."),
          h('Onglet Résumé'),
          list([
            "Stock actuel avec son niveau d'alerte, seuil d'alerte et stock maximum.",
            "Prix de détail et de gros pour 1 unité.",
            "Tableau des conditionnements : facteur, usage, prix, stock équivalent, statut.",
            "**Administrateur uniquement** : dernier prix d'achat, marge détail et valeur du stock au prix d'achat.",
          ]),
          h('Onglet Approvisionnements (gérant, admin)'),
          p("Historique des livraisons : date, fournisseur, référence du bon de livraison, quantité reçue, quantité ajoutée au stock, lot, péremption et utilisateur. Les prix et montants sont réservés à l'administrateur."),
          table(['Péremption', 'Affichage'], [
            ['Dépassée', 'Rouge'],
            ['Dans moins de 30 jours', 'Orange'],
            ['Au-delà', 'Normal'],
          ]),
          h('Onglet Mouvements (gérant, admin)'),
          p("Toutes les variations du stock de l'article, mois par mois (12 derniers mois), avec les totaux des entrées, des ventes et des corrections."),
        ],
      },
      {
        id: 'appro', titre: 'Approvisionner le stock', icone: 'fa-arrow-up', role: 'GERANT',
        resume: "Un approvisionnement enregistre une livraison reçue : il augmente le stock et met à jour le dernier prix d'achat.",
        blocs: [
          p("Accès : bouton flèche vers le haut du catalogue, bouton **Approvisionner** de la fiche de l'article, ou étape 4 du formulaire de création."),
          steps([
            "Choisissez le **conditionnement reçu** (seuls ceux d'achat sont proposés).",
            "Indiquez la **quantité reçue** (en nombre de conditionnements) et le **prix d'achat** d'un conditionnement.",
            "Contrôlez le résumé : unités ajoutées, nouveau stock, prix d'achat par unité, marge estimée.",
            "Choisissez le **fournisseur** (ou créez-le avec **Nouveau**) et, si besoin, la référence du bon de livraison.",
            "Facultatif : **lot** et **date de péremption** (une date déjà passée est refusée).",
            "Validez.",
          ]),
          ex("Réception de 5 cartons de 24 bouteilles à 12 000 F le carton : +120 bouteilles en stock, prix d'achat unitaire 500 F, montant total 60 000 F."),
          h('Ce qui est enregistré'),
          list([
            "L'approvisionnement (fournisseur, lot, péremption, montants, utilisateur).",
            "Une **entrée de stock** liée à cet approvisionnement.",
            "La mise à jour du stock et du **dernier prix d'achat** de l'article.",
          ]),
          info("Pour un article ancien sans conditionnement, l'unité de base « Unité (×1) » est utilisée."),
          tip("Créer un fournisseur depuis cette fenêtre ne fait pas perdre la saisie en cours : le nouveau fournisseur est sélectionné automatiquement."),
        ],
      },
      {
        id: 'fournisseurs', titre: 'Fournisseurs', icone: 'fa-truck', role: 'GERANT',
        resume: "La liste des fournisseurs avec leur activité : nombre d'approvisionnements, dernière livraison et total acheté.",
        blocs: [
          list([
            "**Rechercher** par nom, téléphone ou adresse.",
            "**Dérouler** une ligne (chevron) pour voir les 8 derniers approvisionnements.",
            "**Nouveau fournisseur** et **Modifier** : le nom est obligatoire et unique, le téléphone et l'adresse sont facultatifs. Le numéro est cliquable pour appeler depuis un mobile ou une tablette.",
            "**Supprimer** (administrateur) : une confirmation est demandée.",
            "Le **total acheté** est visible par l'administrateur uniquement.",
          ]),
          warn("Un fournisseur déjà utilisé dans un approvisionnement ne peut pas être supprimé : l'historique perdrait son nom. Vous pouvez en revanche le renommer."),
        ],
      },
      {
        id: 'inventaires', titre: 'Inventaires', icone: 'fa-clipboard-check', role: 'GERANT',
        resume: "L'inventaire compare le stock réel (compté) au stock de l'application et corrige les écarts.",
        blocs: [
          h('Liste des inventaires'),
          list([
            "Filtre par **dates** (champs Du et Au) ou par raccourcis : **Aujourd'hui**, **7 jours**, **Ce mois**, **Tout**.",
            "Recherche par article, code, utilisateur ou numéro d'inventaire.",
            "Touchez une ligne pour voir le détail article par article : stock système, compté, écart.",
            "Administrateur : valeur estimée des écarts (au dernier prix d'achat).",
          ]),
          h('Réaliser un inventaire'),
          steps([
            "Touchez **Nouvel inventaire**.",
            "Ajoutez les articles à compter : **scan** du code-barres, **recherche** par nom ou code, ou **catégorie entière**.",
            "Pour chaque article, saisissez la **quantité comptée**. L'écart s'affiche aussitôt (OK, ou + / −).",
            "Touchez **Valider l'inventaire** et confirmez.",
          ]),
          h('Ce qu\'il faut savoir'),
          list([
            "Le **stock système** est relevé au moment où vous saisissez le comptage. À la validation, la correction appliquée est l'écart (compté − stock système) ajouté au stock du moment : les ventes faites pendant le comptage ne sont pas écrasées.",
            "Les lignes laissées sans quantité sont **ignorées** : aucune correction n'est faite.",
            "Chaque écart crée un mouvement de type **Correction** (motif « INVENTAIRE »).",
            "Le **brouillon est sauvegardé automatiquement** sur l'appareil : vous le retrouvez si la page est fermée ou si vous êtes déconnecté (même compte, même appareil).",
            "Un inventaire est limité à 800 lignes : au-delà, validez puis recommencez.",
          ]),
          warn("Si un message indique que des ventes ont eu lieu depuis le comptage et que le stock deviendrait négatif, recomptez l'article concerné."),
          h("Inventaire d'un seul article"),
          p("L'icône presse-papiers du catalogue, ou le bouton **Inventaire** de la fiche, ouvre une fenêtre : saisissez la quantité comptée, l'écart et le nouveau stock s'affichent, puis enregistrez."),
          tip("Comptez de préférence hors des heures de pointe, rayon par rayon, en ajoutant une catégorie entière à la fois."),
        ],
      },
      {
        id: 'codes-barres', titre: 'Codes-barres et étiquettes', icone: 'fa-barcode', role: 'CAISSIER',
        resume: "Le code-barres d'un article est son code article, imprimé en Code 128.",
        blocs: [
          list([
            "**Une étiquette** : icône code-barres du catalogue, qui télécharge un fichier SVG (impression nette à toute taille).",
            "**Plusieurs étiquettes** : **Export Word (page)** crée un document avec les articles de la page affichée, trois étiquettes par ligne, prêt à imprimer. Augmentez le nombre de lignes par page (jusqu'à 50) pour en exporter davantage.",
          ]),
          tip("Imprimez les étiquettes sur du papier mat et collez-les à plat : un code froissé ou brillant se lit mal."),
        ],
      },
    ],
  },

  // ════════════════════════════════════════════════════════════════
  {
    titre: 'Suivi et contrôle',
    sections: [
      {
        id: 'historique', titre: 'Historique des ventes', icone: 'fa-clock-rotate-left', role: 'CAISSIER',
        resume: "Chiffre d'affaires, tickets, ventes par article et mouvements de stock, sur la journée ou sur un mois.",
        blocs: [
          info("Selon la configuration de votre installation, cet écran peut être réservé à certains profils."),
          h('Choisir la période'),
          p("Boutons **Aujourd'hui** et les 12 derniers mois. Les mois passés sont chargés à la demande ; un message s'affiche si la période est indisponible."),
          h('Indicateurs'),
          list([
            "**Chiffre d'affaires**, **nombre de tickets** (dont grossistes).",
            "**Administrateur** : coût d'achat **estimé** (au dernier prix d'achat connu), bénéfice brut et marge.",
            "**Répartition** entre ventes au détail et ventes en gros.",
          ]),
          h('Trois onglets'),
          table(['Onglet', 'Contenu'], [
            ['Par ticket', "Liste des tickets. Touchez une ligne pour le détail, l'icône imprimante pour le reçu. Total de la période en bas."],
            ['Par article', "Quantités vendues (en unités de stock), chiffre d'affaires et, pour l'administrateur, coût et bénéfice. Canal : Détail, ou Mixte si au moins une vente en gros."],
            ['Mouvements', 'Entrées, ventes et corrections de stock avec la quantité signée, la référence (ticket, approvisionnement, inventaire) et le motif.'],
          ]),
          h('Exporter'),
          p("Le bouton **Exporter** produit un fichier CSV de l'onglet affiché, avec les filtres appliqués. Il s'ouvre directement dans Excel."),
          info("Une vente de 2 packs de 6 compte pour 12 unités dans « Par article » ; le détail du conditionnement figure sur le ticket."),
          h('Annuler un ticket (gérant et administrateur)'),
          steps([
            "Dans l'onglet **Par ticket**, touchez l'icône **interdit** de la ligne du ticket.",
            "Contrôlez le récapitulatif : articles et quantités qui reviennent en stock.",
            "Choisissez ou saisissez le **motif**, puis touchez **Confirmer l'annulation**.",
          ]),
          list([
            "Le ticket reste consultable : il est marqué **Annulé**, sort du chiffre d'affaires et des statistiques, et son reçu porte la mention « TICKET ANNULÉ ». Le filtre **Annulés** les isole.",
            "Chaque article revient en stock (mouvement de type Correction, référence = n° du ticket).",
            "Un ticket ne peut être annulé **qu'une seule fois**.",
          ]),
          warn("L'application ne gère pas la caisse d'argent : remboursez le client séparément. Une connexion Internet est nécessaire pour annuler."),

        ],
      },
    ],
  },

  // ════════════════════════════════════════════════════════════════
  {
    titre: 'Administration',
    sections: [
      {
        id: 'utilisateurs', titre: 'Comptes utilisateurs', icone: 'fa-users', role: 'ADMIN',
        resume: "Créer, modifier et supprimer les comptes, avec le rôle adapté à chaque personne.",
        blocs: [
          list([
            "**Nouvel utilisateur** : nom complet, identifiant, mot de passe et rôle.",
            "**Modifier** : laissez le mot de passe vide pour le conserver. Un nouveau mot de passe est enregistré de façon chiffrée.",
            "**Supprimer** : une confirmation est demandée. L'historique des ventes conserve le nom du caissier.",
          ]),
          table(['Rôle', 'Usage'], [
            ['CAISSIER', 'Ventes'],
            ['GERANT', 'Ventes, articles, stocks, approvisionnements, inventaires, fournisseurs'],
            ['ADMIN', "Accès total : prix d'achat, marges, comptes et journal d'activité"],
          ]),
          tip("Un compte par personne. Modifiez ou supprimez un compte dès qu'un collaborateur change de fonction ou quitte l'entreprise."),
          warn("Choisissez des mots de passe longs et uniques."),
        ],
      },
      {
        id: 'audit', titre: "Fiche utilisateur et journal d'activité", icone: 'fa-list-check', role: 'ADMIN',
        resume: "Toute l'activité d'un utilisateur, mois par mois : ventes, stock, modifications et connexions.",
        blocs: [
          p("L'icône horloge d'un compte ouvre sa fiche."),
          list([
            "**Sélecteur de mois** : les 12 derniers mois.",
            "**Synthèse** : nombre de ventes et chiffre d'affaires, opérations de stock, modifications, connexions.",
            "**Filtre par type** (Ventes, Stock, Articles, Fournisseurs, Utilisateurs, Connexions), recherche libre et pagination.",
          ]),
          h('Ce qui est tracé'),
          table(['Activité', 'Disponible depuis'], [
            ['Ventes', 'Historique complet'],
            ['Approvisionnements, inventaires, corrections et entrées de stock', 'Historique complet'],
            ['Connexions et déconnexions (dont déconnexion pour inactivité)', 'Mise en service du journal'],
            ['Création, modification, suppression d\'articles, de fournisseurs et de comptes ; conditionnements créés à la caisse', 'Mise en service du journal'],
          ]),
          info("Le journal ne contient rien avant sa mise en service : les anciennes connexions ou modifications d'articles ne peuvent pas être reconstituées."),
        ],
      },
    ],
  },

  // ════════════════════════════════════════════════════════════════
  {
    titre: 'Fonctionnement et aide',
    sections: [
      {
        id: 'synchro', titre: 'Enregistrement et synchronisation', icone: 'fa-rotate', role: 'CAISSIER',
        resume: "Vos actions sont visibles tout de suite à l'écran, puis transmises en arrière-plan au registre central.",
        blocs: [
          list([
            "Les écritures partent dans l'ordre où elles ont été faites.",
            "Sans Internet, elles **attendent** dans l'appareil et sont envoyées dès le retour de la connexion.",
            "Les données sont chargées à la connexion. Un écran ne se rafraîchit pas tout seul avec ce qui a été fait sur un autre appareil : **rechargez la page** pour récupérer les données les plus récentes, notamment avant un inventaire ou un approvisionnement.",
          ]),
          warn("Avant de vous déconnecter ou de fermer l'application, attendez quelques secondes que les enregistrements soient transmis. Ne vous déconnectez pas pendant une coupure Internet."),
          tip("Laissez 5 à 10 secondes entre la création d'un article et sa première modification ou son premier approvisionnement."),
          info("Si plusieurs appareils vendent les mêmes articles en même temps, les stocks affichés peuvent différer jusqu'au rechargement. En cas d'écart, un inventaire rétablit la situation."),
        ],
      },
      {
        id: 'materiel', titre: 'Tablette, ordinateur et matériel', icone: 'fa-desktop', role: 'CAISSIER',
        resume: "Recommandations pour un usage fluide en magasin.",
        blocs: [
          table(['Élément', 'Recommandation'], [
            ['Tablette', 'Utilisation en paysage conseillée. Caméra pour scanner, boutons adaptés au toucher.'],
            ['Ordinateur', 'Lecteur USB et raccourcis clavier pour une caisse rapide.'],
            ['Navigateur', 'Version récente de Chrome ou Edge recommandée.'],
            ['Lecteur de codes-barres', 'Tout lecteur USB ou Bluetooth en mode clavier, avec touche Entrée en fin de lecture (réglage par défaut).'],
            ['Imprimante', 'Imprimante ticket 80 mm, ou imprimante classique A4.'],
            ['Connexion', "Internet requis pour se connecter. Pendant la journée, une coupure ne bloque pas les ventes : elles sont mises en attente."],
          ]),
          tip("Si votre navigateur propose « Installer l'application », vous pouvez l'ajouter à l'écran d'accueil de la tablette."),
        ],
      },
      {
        id: 'bonnes-pratiques', titre: 'Bonnes pratiques au quotidien', icone: 'fa-circle-check', role: 'CAISSIER',
        resume: "Les habitudes qui évitent la plupart des erreurs.",
        blocs: [
          h('À l\'ouverture'),
          list(["Connectez-vous avec votre propre compte.", "Vérifiez le mode de lecture (scanner ou caméra) et faites un test de scan."]),
          h('Pendant la journée'),
          list([
            "Scannez plutôt que de taper : c'est plus rapide et sans erreur.",
            "Vérifiez la monnaie affichée avant de la rendre.",
            "Signalez au gérant les articles en alerte.",
          ]),
          h('À la fermeture'),
          list(["Terminez ou annulez la vente en cours.", "Attendez quelques secondes que tout soit transmis, puis déconnectez-vous."]),
          h('Pour le gérant'),
          list([
            "Approvisionnez dès la réception, avec le numéro du bon de livraison.",
            "Renseignez le lot et la péremption des produits frais.",
            "Faites des inventaires réguliers, rayon par rayon.",
            "Consultez les alertes de stock chaque matin.",
          ]),
        ],
      },
      {
        id: 'depannage', titre: 'Dépannage', icone: 'fa-screwdriver-wrench', role: 'CAISSIER',
        resume: "Les messages et situations les plus fréquents, avec leur solution.",
        blocs: [
          table(['Problème', 'Cause probable', 'Solution'], [
            ['« Article introuvable » au scan', "Le code n'existe pas dans le catalogue, ou l'étiquette vient d'un autre système", "Vérifiez le code dans le catalogue. Réimprimez l'étiquette depuis l'application."],
            ['« Stock insuffisant »', "Le stock de l'application est inférieur à la quantité demandée (panier compris)", "Consultez la fiche de l'article. Approvisionnez, ou faites un inventaire si le stock réel est plus élevé."],
            ['« Quantité entière requise »', "L'article est compté à la pièce", 'Saisissez un nombre entier.'],
            ['La caméra ne démarre pas', 'Autorisation refusée, connexion non sécurisée, ou caméra utilisée par une autre application', "Autorisez la caméra dans les réglages du navigateur, fermez l'autre application, puis touchez « Réessayer »."],
            ["Le lecteur USB n'ajoute rien", 'Mode caméra actif, ou lecteur non configuré en mode clavier', "Touchez « Scanner / clavier ». Testez le lecteur dans un éditeur de texte."],
            ['Impossible de valider la vente', 'Le montant reçu est inférieur au total', 'Corrigez le montant, ou videz le champ pour un paiement exact.'],
            ["Le prix d'un pack ne correspond pas à ce que j'attendais", "Les prix des conditionnements sont calculés à partir du prix de l'unité", "Modifiez le prix de l'unité de l'article : les conditionnements suivent."],
            ["Suppression d'un fournisseur refusée", 'Il figure dans des approvisionnements', 'Conservez-le (vous pouvez le renommer).'],
            ['Un écran est vide juste après la connexion', "Les données se chargent en arrière-plan", 'Patientez quelques secondes, puis rechargez la page si besoin.'],
            ["Les stocks diffèrent d'un autre appareil", 'Chaque appareil charge ses données à la connexion', "Rechargez la page. En cas d'écart persistant, faites un inventaire."],
            ['Déconnexion inattendue', 'Vingt minutes sans aucune action', 'Reconnectez-vous. Terminez vos ventes régulièrement.'],
            ['Suggestions en ligne indisponibles', 'Hors connexion, trop de recherches rapprochées, ou service momentanément indisponible', 'Saisissez le nom à la main, ou réessayez dans une minute.'],
            ['Inventaire « enregistré mais corrections interrompues »', "Une interruption est survenue pendant l'application des corrections", "Notez l'article cité dans le message et corrigez les articles restants par un inventaire article par article."],
          ]),
          p("Si le problème persiste, notez le message exact affiché et contactez le responsable ou l'assistance."),
        ],
      },
      {
        id: 'glossaire', titre: 'Glossaire', icone: 'fa-book', role: 'CAISSIER',
        resume: "Les termes utilisés dans l'application.",
        blocs: [
          table(['Terme', 'Définition'], [
            ['Article', 'Produit géré par l\'application, identifié par son code article.'],
            ['Code article', 'Référence unique de 3 à 8 chiffres. Elle sert aussi de code-barres.'],
            ['Unité de stock', 'Unité unique dans laquelle le stock est compté : pièce, g, kg, ml ou L.'],
            ['Conditionnement', "Façon de vendre ou d'acheter un article : unité, pack, carton, sac…"],
            ['Facteur', "Nombre d'unités de stock contenues dans un conditionnement."],
            ['Tarif détail / gros', "Prix de vente standard / prix réduit à partir d'un seuil de quantité."],
            ['Seuil de gros', "Quantité à partir de laquelle le prix de gros s'applique en vente grossiste."],
            ['Vrac', 'Article vendu au poids ou au volume, avec des quantités décimales.'],
            ['Stock système', "Stock calculé par l'application."],
            ['Stock compté', 'Stock réel constaté lors d\'un inventaire.'],
            ['Écart', 'Différence entre le stock compté et le stock système.'],
            ['Approvisionnement', "Enregistrement d'une livraison reçue d'un fournisseur."],
            ['Mouvement', "Trace d'une variation de stock : Entrée, Vente ou Correction."],
            ['Lot / péremption', "Numéro de production d'une livraison / date limite de consommation."],
            ["Seuil d'alerte", "Niveau de stock en dessous duquel l'article est signalé."],
            ['Ticket / reçu', "Enregistrement d'une vente / document remis au client."],
            ['Brouillon', "Saisie en cours sauvegardée automatiquement sur l'appareil (inventaire)."],
          ]),
        ],
      },
    ],
  },
];