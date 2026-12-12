# GUIDE DU COORDONNATEUR
### Groupe Secret de la Réussite (GSR) — *Méthode - Rigueur - Discipline*
*Plateforme de gestion administrative, pédagogique, financière et des Travaux Dirigés*

> **Version à jour au 12 décembre 2026.**
> Ce guide décrit le fonctionnement réel de la plateforme, écran par écran, sans jargon technique. Il remplace toutes les versions précédentes.
> Les adresses entre parenthèses (ex. `/admin/eleves/liste`) indiquent la page concernée, pour la retrouver rapidement.

---

## SOMMAIRE

1. [Votre rôle et ceux de votre équipe](#1-votre-rôle-et-ceux-de-votre-équipe)
2. [Connexion et sécurité de votre compte](#2-connexion-et-sécurité-de-votre-compte)
3. [Le tableau de bord](#3-le-tableau-de-bord)
4. [Les élèves](#4-les-élèves)
5. [Les paiements (frais de TD des élèves)](#5-les-paiements-frais-de-td-des-élèves)
6. [Les notes et les moyennes](#6-les-notes-et-les-moyennes)
7. [Les présences](#7-les-présences)
8. [Les récompenses d'excellence](#8-les-récompenses-dexcellence)
9. [Le Portail TD (professeurs et cours de TD)](#9-le-portail-td-professeurs-et-cours-de-td)
10. [La comptabilité et les deux caisses](#10-la-comptabilité-et-les-deux-caisses)
11. [Les statistiques](#11-les-statistiques)
12. [Les paramètres](#12-les-paramètres)
13. [La fin d'année scolaire](#13-la-fin-dannée-scolaire)
14. [L'assistant IA](#14-lassistant-ia)
15. [Le portail parents](#15-le-portail-parents)
16. [Situations pratiques : que faire si…](#16-situations-pratiques--que-faire-si)

---

## 1. VOTRE RÔLE ET CEUX DE VOTRE ÉQUIPE

### 1.1. Ce que vous seul pouvez faire
En tant que **Coordonnateur**, vous voyez tous les sites et toutes les données. Certaines actions vous sont **strictement réservées** :
- accorder ou annuler une **exonération** ou une **bourse** ;
- **supprimer définitivement** un élève ;
- **clôturer un semestre** et consulter le registre officiel des moyennes ;
- piloter la **fin d'année** ;
- gérer les **paramètres** (utilisateurs, sites, classes, frais, coefficients) et les **actualités** ;
- tout le **Portail TD** : planning, arbitrage, clôture des semaines, paiement des professeurs.

La **suppression d'un paiement** et la **dispense de la pénalité de réinscription** (500 F) sont partagées avec le Comptable.

### 1.2. Les 5 rôles de la plateforme
| Rôle | Périmètre | Ce qu'il peut faire |
|---|---|---|
| **Coordonnateur** | Tous les sites | Tout (voir ci-dessus). |
| **Comptable** | Tous les sites | Élèves, paiements (y compris suppression), dispense de la pénalité de réinscription, comptabilité, statistiques, récompenses, exports Excel. Pas de paramètres, pas de fin d'année, pas de Portail TD. |
| **Superviseur** | Un ou plusieurs sites assignés | Élèves (inscription, modification, suspension, réinscription), enregistrement des paiements, présences, notes, récompenses, statistiques. Ne supprime jamais un paiement, ne voit pas la comptabilité. |
| **Chef de site** | Un seul site | Présences, notes, consultation des élèves. Paiements en **lecture seule** (Historique, À jour, En retard — sans bouton ni export). Voit les élèves suspendus, les notifications et la galerie. Ne voit jamais les contacts des parents, la comptabilité ni les paramètres. |
| **Secrétaire** | Un seul site | Mêmes droits que le chef de site, **sauf** : aucun accès aux paiements et pas d'alerte de retard de paiement sur le tableau de bord. |

> Un compte Chef de site ou Secrétaire **sans site assigné** ne voit rien. Pensez à lui attribuer un site dans **Paramètres > Utilisateurs**.

---

## 2. CONNEXION ET SÉCURITÉ DE VOTRE COMPTE

### 2.1. Se connecter (`/admin/login`)
Saisissez votre **nom d'utilisateur** et votre **mot de passe**, puis cliquez sur **Se connecter**.

### 2.2. La double authentification (2FA)
Fortement recommandée pour votre compte. Elle s'active depuis **Mon compte** (`/admin/mon-compte`) :
1. Scannez le QR code avec **Google Authenticator** (ou saisissez la clé affichée).
2. Entrez le code à 6 chiffres affiché par l'application.
3. Une **fiche PDF de 5 codes de secours** (format `XXXX-XXXX`) se télécharge automatiquement. **Imprimez-la et rangez-la en lieu sûr.**

Ensuite, à chaque connexion, un écran vous demande le code à 6 chiffres de votre téléphone. **Tant que ce code n'est pas saisi, aucune page de l'administration n'est accessible**, même avec le bon mot de passe.

**Téléphone perdu ?** Sur cet écran, basculez vers la saisie d'un **code de secours** de votre fiche. Le code de secours sert à **réinitialiser** votre double authentification :
1. le lien avec l'ancien téléphone est supprimé, et **tous vos anciens codes de secours deviennent invalides** ;
2. vous êtes conduit directement sur **Mon compte**, et rien d'autre n'est accessible tant que ce n'est pas fait ;
3. vous réactivez la 2FA sur votre nouveau téléphone (QR code, puis code à 6 chiffres) et vous recevez une **nouvelle fiche de 5 codes**, à imprimer.

Depuis **Mon compte**, une fois connecté avec votre code à 6 chiffres, vous pouvez aussi **régénérer** vos codes de secours (les anciens deviennent invalides) ou **désactiver** la 2FA. Votre mot de passe est demandé.

> La double authentification reste **facultative**, mais elle est fortement recommandée pour les comptes qui ont accès à l'argent (Coordonnateur, Comptable).

### 2.3. Protection contre les intrusions
- **5 erreurs** de mot de passe à la suite depuis une même connexion bloquent les tentatives pendant **15 minutes**.
- **8 erreurs** à la suite sur un même compte, même depuis des appareils différents, bloquent ce compte **15 minutes**.
- Les codes de double authentification sont protégés de la même façon.

### 2.4. Déconnexion automatique
Après **20 minutes sans activité**, la session se ferme. Il suffit de vous reconnecter.

### 2.5. Mot de passe oublié
Sur l'écran de connexion, cliquez sur **Mot de passe oublié ?** et saisissez votre adresse e-mail. Vous recevez un lien pour choisir un nouveau mot de passe.

### 2.6. Mon compte (`/admin/mon-compte`)
- Changer votre mot de passe (ancien mot de passe demandé).
- Gérer votre double authentification (voir 2.2).
- Vous déconnecter.

### 2.7. Un collaborateur a perdu son téléphone
- **S'il a encore sa fiche de codes de secours** : il se débrouille seul, avec un code de secours (voir 2.2).
- **S'il a perdu son téléphone ET sa fiche** : dans **Paramètres > Utilisateurs**, utilisez **Réinitialiser la 2FA** sur son compte. Il pourra se reconnecter avec son seul mot de passe, puis réactiver la 2FA sur son nouveau téléphone.

---

## 3. LE TABLEAU DE BORD

Page d'accueil après connexion (`/admin/tableau-de-bord`).

### 3.1. Les indicateurs
- **Élèves actifs** : élèves actuellement en classe (les suspendus ne sont pas comptés).
- **Non à jour** :
  - du **1er au 15** du mois : nombre d'élèves suspendus pour défaut de paiement ;
  - à partir du **16** : on y ajoute les élèves actifs qui n'ont pas soldé le mois en cours.
  - Une variation par rapport au mois précédent est affichée.
- **Nouveaux élèves ce mois**.

### 3.2. Le graphique de répartition
Il montre la répartition des élèves par classe.

### 3.3. L'alerte « Retard de paiement »
Elle apparaît **à partir du 16 du mois** et liste les élèves actifs qui n'ont pas soldé le mois. Le lien **Voir tout** mène à **Paiements > En retard**.

---

## 4. LES ÉLÈVES

### 4.1. Inscrire un élève (`/admin/eleves/inscription`)
Renseignez :
- l'identité : nom, prénoms, sexe, date de naissance ;
- le collège d'origine ;
- le site et la classe ;
- l'**option** (`M1` à `M20`, `D1` à `D5`, `B1` à `B5`) ;
- les contacts des parents.

**Contacts des parents :** deux numéros possibles, **un seul suffit**, mais au moins un doit être joignable sur **WhatsApp**. Le format est celui du Bénin (`+229 01 XX XX XX XX`).

À l'enregistrement, le **matricule** est généré automatiquement.

### 4.2. Importer des élèves depuis Excel
Sur la même page, la section d'import accepte un fichier Excel de **5 Mo maximum** et **2 000 lignes maximum**. À la fin, un bilan indique les élèves créés et les lignes refusées, avec la raison.

### 4.3. Le matricule
Format : **initiale du site + mois + année + numéro à 4 chiffres**.
> Le matricule ne peut **jamais** être modifié, par personne. C'est lui qui relie un élève à ses paiements, notes et présences.

### 4.4. La liste des élèves (`/admin/eleves/liste`)
- **Recherche** par nom, prénom ou matricule.
- **Filtres** par site, classe et option.
- La liste est **paginée par 50** élèves.
- **Exporter** : télécharge en Excel **tous** les élèves correspondant aux filtres (pas seulement la page affichée).
- **Sélection groupée** : permet de sélectionner plusieurs élèves pour les supprimer (voir 4.7).
- Sur téléphone, chaque élève s'affiche en carte ; touchez-la pour faire apparaître les actions.

### 4.5. La fiche d'un élève (`/admin/eleves/[id]`)
Elle regroupe :
- son **identité** et ses contacts parents ;
- sa **suspension** éventuelle, avec le bouton **Réinscrire** ;
- ses **notes** ;
- ses **présences** ;
- ses **paiements**, avec une phrase sur le mois en cours : soldé, partiellement payé (montant payé et reste dû), non payé, ou exonéré ;
- ses **récompenses** ;
- son **compte parent**, avec un bouton de réinitialisation du mot de passe du parent.

C'est aussi depuis la fiche que vous accordez une **exonération** (voir 5.8) et que vous pouvez **supprimer** l'élève.

### 4.6. Modifier un élève
Le bouton **Modifier** permet de corriger l'identité, les contacts, l'option, ou de changer l'élève de classe ou de site. L'historique (paiements, présences, notes) est conservé et le matricule ne change pas.

### 4.7. Supprimer définitivement un ou plusieurs élèves (Coordonnateur uniquement)
- Depuis la fiche de l'élève, ou via **Sélection groupée** dans la liste.
- **Votre mot de passe est demandé.**
- **La suppression est refusée si un seul des élèves a un versement enregistré.** C'est une protection anti-fraude : on ne peut pas effacer un encaissement. Pour un élève qui a déjà payé, utilisez plutôt la suspension.
- Tout ce qui concerne l'élève est effacé (notes, présences, compte parent…). Une notification d'audit est envoyée au Coordonnateur et au Comptable.

### 4.8. Les élèves suspendus

#### 4.8.1. La suspension automatique pour impayé
- **Dans la nuit du 1er de chaque mois**, le système contrôle le **mois qui vient de se terminer**.
- Tout élève actif qui ne l'a pas soldé, et qui n'en est pas exonéré, est **suspendu** pour « Défaut de paiement », avec le montant dû.
- Une notification est envoyée au Coordonnateur, au Comptable, au Superviseur et au Chef de site (pas à la Secrétaire).
- Un élève suspendu n'apparaît plus sur la feuille d'appel.

#### 4.8.2. La suspension manuelle
Depuis la fiche de l'élève, bloc **Suspension**. Trois raisons sont possibles : **Maladie**, **Renvoi** ou **Autre**, avec un motif. Cette action est réservée au Coordonnateur, au Comptable et au Superviseur.

#### 4.8.3. La page des suspendus (`/admin/eleves/suspendus`)
- Une **recherche instantanée** filtre par nom, matricule, classe, site, raison ou motif.
- **Tous les rôles** peuvent consulter la page.
- Seuls le Coordonnateur, le Comptable et le Superviseur peuvent **Réinscrire** et **Exporter**. L'export Excel suit la recherche en cours.

#### 4.8.4. Réinscrire un élève suspendu
Cliquez sur **Réinscrire**. Le système regarde si l'élève est **venu en classe au moins une fois** pendant le mois impayé :
- **Il est venu** : le mois impayé reste dû et doit être réglé, **plus la pénalité de réinscription de 500 F**.
- **Il n'est jamais venu** : le mois impayé est **exonéré automatiquement**, et seule la pénalité de 500 F est due.

Seuls le Coordonnateur et le Comptable voient la case **« Dispenser de la pénalité de réinscription »**, qui ramène la pénalité à **0 F** sans motif à saisir. La notification de réinscription indique la dispense **et le nom de l'agent qui l'a accordée** : surveillez-les, une pénalité dispensée n'apparaît nulle part en comptabilité.

L'élève redevient **actif** et réapparaît sur les feuilles d'appel.

> **Important pour la présence :** un élève suspendu n'est pas sur la feuille d'appel. S'il vient en classe le jour où il régularise, enregistrez sa présence après coup avec **Présences > Régularisation** (voir 7.3). Sinon, le système croira qu'il n'est pas venu.

#### 4.8.5. Régularisation des paiements en ligne (`/admin/eleves/suspendus/regularisation`)
Ce cas est fréquent : le parent a payé par MoMo **la veille** de la suspension automatique, mais le paiement n'a pas été saisi à temps. Cette page traite les dossiers un par un :
- **Montant trop élevé** (le versement dépasserait les frais du mois) : l'enregistrement est bloqué.
- **Mois soldé à 100 %** : le versement est enregistré à la date de la veille, l'élève est **réactivé immédiatement**, **sans pénalité**, et la quittance est disponible.
- **Versement partiel** : l'acompte est enregistré, le montant dû est mis à jour, mais l'élève **reste suspendu**.

Cette page est accessible au Coordonnateur, au Comptable et au Superviseur.

---

## 5. LES PAIEMENTS (FRAIS DE TD DES ÉLÈVES)

### 5.1. L'année de paiement
L'année compte **8 mois** : Octobre, Novembre, Décembre, Janvier, Février, Mars, Avril, Mai. Le montant mensuel est fixé **par classe** (voir 12.2).

### 5.2. Enregistrer un paiement (`/admin/paiements/enregistrer`)
1. Recherchez l'élève (nom ou matricule).
2. Choisissez le **mois**. Un bandeau affiche aussitôt : **« Déjà payé : … F | Reste à payer : … F »**.
3. Saisissez le **montant**, la **date** et le **mode de paiement** : **Présentiel (espèces)** ou **MoMo**.
4. Validez, puis téléchargez la **quittance** grâce au bouton qui apparaît.

Règles :
- On peut payer **en plusieurs fois** (acomptes). Les versements s'additionnent jusqu'à solder le mois.
- On ne peut **jamais dépasser** le montant du mois.
- Un mois **exonéré ou offert** ne peut pas être encaissé.

### 5.3. L'offre multi-mois (onglet « Multi-mois promotion »)
Elle s'applique quand le parent paie **plusieurs mois consécutifs, en totalité et le même jour** (espèces ou MoMo, aucun acompte) :
- **3 à 5 mois payés** : **1 mois offert**, le mois suivant.
- **6 mois ou plus** : **2 mois offerts**, les deux mois suivants.

Les mois offerts ne génèrent **aucune entrée d'argent fictive** dans la caisse : ils sont seulement notés comme offerts.

Une **seule quittance regroupe** tous les mois payés et mentionne le ou les mois offerts. Son numéro est de la forme `Q-M3-2026-10-0042` (3 mois) ou `Q-M6-…` (6 mois).

**Annulation :** si la suppression d'un paiement fait redescendre l'élève sous 3 mois payés (ou sous 6), le ou les mois offerts sont **retirés automatiquement**, et la notification d'audit le signale.

### 5.4. La quittance PDF
- Format **A4 paysage**.
- Contenu : en-tête officiel, numéro `Q-AAAA-MM-XXXX`, identité de l'élève, détail de tous les versements du mois, et **cachet + signature du Coordonnateur**.
- Elle se télécharge depuis le formulaire d'encaissement et depuis **Paiements > À jour**.

### 5.5. Historique (`/admin/paiements/historique`)
- Tous les paiements, filtrables par site, classe et mois, avec la colonne **« Encaissé par »**.
- Export Excel disponible.
- C'est **ici** que l'on **supprime** un paiement erroné (voir 5.9).

### 5.6. À jour (`/admin/paiements/a-jour`)
- Liste des élèves ayant soldé le mois choisi, avec le bouton de téléchargement de la quittance.
- Les élèves **exonérés ou boursiers** ont une icône violette près de leur nom. S'ils n'ont rien versé, la colonne quittance indique « Dispensé ».
- Export Excel avec une colonne **Régime** (Standard / Exonéré-Boursier).

### 5.7. En retard (`/admin/paiements/en-retard`)
- **Du 1er au 15 du mois**, les retards du mois en cours ne s'affichent pas : c'est la période de grâce. Les impayés des mois précédents sont traités dans **Élèves suspendus**.
- **À partir du 16**, la page liste les élèves actifs qui n'ont pas soldé le mois, avec un bouton **Relancer sur WhatsApp**. Chaque relance est enregistrée.
- Filtres : mois, site et classe. Export Excel disponible.

### 5.8. Exonérations et bourses (Coordonnateur uniquement)
**Pour accorder** : depuis la **fiche de l'élève**, bouton d'exonération. Deux possibilités :
- **Exonération permanente** : les 8 mois de l'année en cours ;
- **Bourse scolaire** : de 1 à 8 mois, au choix.

Les mois accordés sont considérés comme réglés, **sans aucune entrée d'argent** en caisse. Aucune quittance n'est délivrée pour ces mois.

**Pour suivre et annuler** : la page **Paiements > Exonérations** (`/admin/paiements/exonerations`) récapitule les exonérations, bourses et mois offerts, avec des filtres, et permet d'**annuler** une exonération.

### 5.9. Supprimer un paiement erroné (Coordonnateur et Comptable)
1. Dans **Paiements > Historique**, cliquez sur le bouton de suppression du paiement.
2. Saisissez **votre mot de passe** et un **motif**.
3. Le paiement est retiré, la situation de l'élève est recalculée, et les mois offerts sont retirés si nécessaire (voir 5.3).
4. Une notification est envoyée au Coordonnateur et au Comptable uniquement.

La page **Paiements > Supprimés** (`/admin/paiements/supprimes`) conserve la trace de toutes les suppressions : qui, quand, et pourquoi.

---

## 6. LES NOTES ET LES MOYENNES

### 6.1. Les types de notes
Chaque matière, à chaque semestre (**S1** ou **S2**), peut recevoir les notes suivantes :
- 3 **interrogations** : `I1`, `I2`, `I3` ;
- 2 **devoirs** : `D1`, `D2` ;
- un **contrôle** : `Ctrl`.

Toutes sont notées sur 20.

### 6.2. Saisir les notes (`/admin/notes`)
1. Choisissez le **site**, la **classe** et le **semestre**. Un 4ᵉ filtre, **Option**, permet de n'afficher que les élèves d'une option.
2. Choisissez la **matière** dans les onglets.
3. Tapez les notes. **Chaque note est enregistrée dès que vous quittez la case** : il n'y a pas de bouton « Enregistrer ».

### 6.3. Le calcul des moyennes (`/admin/notes/moyennes`)
- **Moyenne de la matière** = moyenne de 3 éléments : (la moyenne des interrogations), D1 et D2. Les interrogations comptent donc ensemble comme un seul devoir. Le **Ctrl n'entre pas dans le calcul**.
- **Moyenne générale** = somme des (moyenne de la matière × coefficient), divisée par la somme des coefficients. Seules les matières qui ont des notes **et** un coefficient configuré sont prises en compte (voir 12.3).

### 6.4. Exporter le relevé des notes en PDF (Coordonnateur, Comptable, Superviseur)
Sur la page Notes, le bouton **Exporter PDF** (en haut à droite) télécharge le relevé complet d'une classe pour un semestre, au format A4 paysage.
1. Choisissez le **site**, la **classe** et le **semestre** : ces trois filtres sont **obligatoires** (le bouton reste grisé tant que le site et la classe ne sont pas choisis). L'**option** est facultative : si vous en choisissez une, seuls les élèves de cette option figurent dans le relevé.
2. Cliquez sur **Exporter PDF**. Le fichier porte un nom explicite, par exemple `Notes_Jericho_Terminale-D_S1_2026-2027.pdf`.

Le relevé contient :
- **une partie par matière enseignée dans la classe**, avec les colonnes I1, I2, I3, D1, D2, Ctrl et la moyenne de la matière. Une case vide signifie que la note n'a pas été saisie. Le Ctrl est affiché mais, comme à l'écran, n'entre pas dans la moyenne ;
- **une page récapitulative** : la moyenne de chaque matière (avec son coefficient) et la moyenne générale de chaque élève. Les calculs sont exactement ceux de la page Moyennes.

> Une matière est considérée comme **enseignée dans la classe** seulement si elle a un **coefficient** configuré pour cette classe (voir 12.3). Les matières sans coefficient n'apparaissent pas dans le relevé, même si des notes y ont été saisies. Si aucune matière n'a de coefficient, l'export est refusé avec un message qui renvoie vers **Paramètres > Coefficients**.

- Seule l'**année scolaire en cours** est exportée.
- Le Superviseur n'exporte que les classes de ses sites. Le Chef de site et le Secrétaire voient la page Notes mais n'ont pas le bouton d'export.
- Les élèves suspendus figurent dans le relevé, comme sur la page Notes.

### 6.5. Le registre officiel et la clôture du semestre (Coordonnateur uniquement)
- **Clôturer le semestre** fige les moyennes du semestre dans un registre officiel. Vous pouvez **relancer** la clôture après une correction de note : le registre est simplement mis à jour.
- **Suivi des moyennes** (`/admin/notes/suivi-moyennes`) affiche, par élève, la moyenne du S1, celle du S2 et la **moyenne annuelle : MA = (MS1 + MS2 × 2) ÷ 3** (le second semestre compte double).

> Les notes d'un élève **suspendu** sont conservées et comptées normalement, **sans aucune mention « Suspendu »** sur les registres scolaires.

---

## 7. LES PRÉSENCES

### 7.1. L'appel du jour (`/admin/presences`)
1. Choisissez le site et la classe. L'appel porte **toujours sur la date du jour**.
2. Tous les élèves actifs apparaissent cochés **présents**. **Décochez les absents.** Les boutons **Tout présent** et **Tout absent** sont disponibles.
3. Cliquez sur **Sauvegarder**. Rien n'est enregistré avant ce clic.

> **Un appel sauvegardé est définitif** pour cette classe et ce jour. La page affiche ensuite « Appel déjà effectué aujourd'hui », avec un lien vers l'écran de régularisation (ou « Retardataires » pour les autres rôles).

### 7.2. L'alerte d'assiduité
Lorsqu'un élève atteint sa **2ᵉ absence du mois**, une notification est envoyée au Coordonnateur, au Superviseur et au Chef de site. Elle est envoyée une seule fois, pas à chaque absence suivante.

### 7.3. Régularisation (Coordonnateur et Comptable) — onglet « Régularisation »
Page `/admin/presences/retardataires`. Elle sert à corriger une présence **après coup**, pour **n'importe quelle date passée** de l'année en cours :
1. Recherchez l'élève (nom ou matricule).
2. Choisissez la date.
3. Le système indique l'état actuel à cette date : *Non enregistré*, *Marqué absent* ou *Déjà présent*.
4. Validez pour marquer l'élève **présent**.

Cas typique : un élève suspendu qui vient le matin, régularise sa situation, et n'était pas sur la feuille d'appel.

Pour le Chef de site, la Secrétaire et le Superviseur, cet onglet s'appelle **Retardataires** : il sert seulement à marquer présent un élève arrivé après l'appel **du jour même**.

### 7.4. L'historique
- **Par classe** (`/admin/presences/historique/classe`) : choisissez un site, une classe et une date. Vous obtenez le total, les présents, les absents et le taux de présence, avec deux exports Excel (présents et absents). Si aucun appel n'a été fait ce jour-là, la page l'indique.
- **Par élève** (`/admin/presences/historique/eleve`) : choisissez un élève et un mois scolaire ; la liste des dates s'affiche avec le statut.

---

## 8. LES RÉCOMPENSES D'EXCELLENCE

### 8.1. Les règles (détection automatique à partir des notes)
- **Interrogation en Mathématiques, PCT ou SVT avec 20/20** : **200 F**.
- **Devoir (D1 ou D2), toutes matières, avec 18/20 ou plus** : **500 F**.

### 8.2. Payer les récompenses (`/admin/recompenses`)
Pour le mois choisi, la page liste les élèves qui ont droit à une récompense, avec le détail des notes concernées. Vous pouvez **payer** élève par élève, ou utiliser **Tout payer**. La page **Cumul** (`/admin/recompenses/cumul`) donne le total de l'année par élève.

### 8.3. Effet en comptabilité
Les récompenses payées comptent comme des **sorties** et diminuent la **Caisse courante** (voir 10).

---

## 9. LE PORTAIL TD (PROFESSEURS ET COURS DE TD)

Vous y accédez depuis le menu, **sans vous reconnecter** (`/td/coord/...`). Les professeurs, eux, ont leur propre espace (`/td/login`).

### 9.1. La vie d'une semaine TD
Une semaine va du **lundi au dimanche**. Les créneaux peuvent être placés **n'importe quel jour** de la semaine. Elle passe par 3 états :
1. **Brouillon** : vous créez la semaine et ses créneaux. Les professeurs ne voient rien.
2. **Publiée** : il faut au moins un créneau. Les créneaux deviennent visibles par les professeurs, qui peuvent postuler, et s'affichent sur la page publique **Programmes** du site.
3. **Clôturée** : à la fin de la semaine. **C'est irréversible** (voir 9.7).

### 9.2. Créer et modifier des créneaux (`/td/coord/planning`)
Pour chaque créneau : classe, matière, date, heure de début, heure de fin, et **montant de la rémunération**.

**Pas de chevauchement** : deux cours d'une même classe ne peuvent pas se superposer le même jour. Le système refuse la création.

**Modifier un créneau déjà publié :**
- *Personne n'a encore postulé* : la modification est libre.
- *Des candidatures sont en attente* : si le changement crée un conflit d'horaire pour un candidat, le système vous prévient. Vous pouvez alors revenir au formulaire, ou confirmer : les candidatures en attente sont annulées, et les professeurs pourront postuler de nouveau.
- *Un professeur est déjà validé* : il faut d'abord **Libérer** le créneau (voir 9.5).
- *Semaine clôturée* : aucune modification n'est possible.

### 9.3. Les candidatures des professeurs
- Les professeurs postulent depuis leur espace. Le créneau de leur matière principale leur est proposé en premier, mais ils peuvent postuler dans une autre matière.
- **3 candidatures en attente au maximum par créneau.** Au-delà, le créneau affiche « Complet (3/3) ». Il se rouvre si un candidat retire sa candidature.

### 9.4. L'arbitrage (`/td/coord/arbitrage`)
Pour chaque créneau ouvert :
- **Valider** l'un des candidats : les autres candidats de ce créneau sont refusés, ainsi que les autres candidatures de ce professeur qui tombent au même moment.
- **Affecter directement** n'importe quel professeur actif, même s'il n'a pas postulé (bouton **Affecter**). Les professeurs de la matière sont proposés en premier.

Dans les deux cas, le système **refuse** de valider un professeur déjà pris sur un autre cours au même moment.

### 9.5. Désistement ou absence d'un professeur : le bouton « Libérer »
Sur un créneau déjà attribué, cliquez sur **Libérer** et indiquez un motif. Utilisez-le :
- quand un professeur **prévient** qu'il ne pourra pas venir ;
- **ou quand il n'est pas venu** : motif **« Absence »**.

Effets :
- le professeur est retiré du créneau et **ne sera pas payé** pour cette séance ;
- le créneau redevient ouvert, et les anciens candidats encore disponibles sont remis en attente. Vous pouvez alors en valider un, ou **affecter directement** un remplaçant.

> **À faire AVANT de clôturer la semaine.** Une fois la semaine clôturée, plus rien ne peut être corrigé, et un professeur absent resté « validé » serait payé.

### 9.6. Le programme de la semaine
La page publique **Programmes** du site affiche les créneaux de la semaine **publiée**, avec un filtre par site. Quand vous la consultez **en étant connecté** à votre compte (ou avec un compte Comptable, Superviseur ou Chef de site), un bouton permet de **télécharger le programme en PDF**.

### 9.7. Clôturer la semaine : le moment où les professeurs sont payés
À la clôture :
- les créneaux restés **sans professeur** sont fermés, et leurs candidatures en attente sont refusées ;
- **chaque séance qui a un professeur validé devient due** à ce professeur. Elle s'ajoute à son solde et passe dans la **Caisse Prof** (voir 10).

> **Règle unique de rémunération :** une séance n'est payée que si **un professeur y est validé ET que sa semaine est clôturée**.
> - Un créneau vide n'est jamais compté.
> - Un professeur libéré (désistement ou absence) n'est jamais compté.
> - Tant que la semaine n'est pas clôturée, **rien n'est dû**, même si le professeur est déjà affecté.

**Avant de clôturer :** vérifiez que chaque cours a bien été assuré. Libérez ceux qui ne l'ont pas été.

### 9.8. Finance TD (`/td/coord/finance`)
Pour chaque **semaine clôturée** : total des rémunérations, nombre de créneaux pourvus, professeurs mobilisés, montant moyen, et détail par professeur et par classe. Ce sont les montants dus. Les paiements réels se gèrent dans **Paiements TD**.

### 9.9. Payer les professeurs : les retraits Mobile Money (`/td/coord/paiements`)
**Le solde d'un professeur** = toutes ses séances dues, moins ses retraits déjà payés, moins sa demande en cours. **Ce solde n'est jamais remis à zéro**, même au changement d'année : un gain non retiré reste disponible.

**Les règles de la demande, côté professeur :**
- seulement **du 28 au dernier jour du mois**, tous les mois de l'année (y compris pendant les vacances) ;
- **une seule demande par mois** ;
- **5 000 F minimum**, et jamais plus que son solde ;
- réseau **MTN MoMo**, **Moov Money** ou **Celtiis Cash**, vers le numéro de son choix.

**Votre traitement :**
1. Effectuez le transfert Mobile Money.
2. Ouvrez la demande, saisissez **obligatoirement la référence de transaction** donnée par l'opérateur, puis validez. La demande passe à « Payée ».
3. En cas de problème (numéro erroné, compte bloqué…), **rejetez** la demande avec un motif. Le montant redevient aussitôt disponible pour le professeur.

La page affiche 3 indicateurs : demandes en attente, paiements du mois, total décaissé. Une **recherche** filtre par professeur, numéro de demande, référence, téléphone ou réseau.

Le professeur dispose d'un bouton **WhatsApp** pré-rempli avec le numéro de sa demande, en cas de réclamation.

### 9.10. Les professeurs (`/td/coord/config/...`)
- **Inscriptions** : les professeurs peuvent s'inscrire eux-mêmes en ligne (`/td/inscription`). Vous **validez** ou **refusez** chaque inscription. Vous pouvez aussi créer un professeur directement.
- **Professeurs** : vous pouvez **réinitialiser son mot de passe**, et **désactiver** ou **réactiver** son compte (jamais de suppression). **Vous ne modifiez pas ses données personnelles** : c'est le professeur qui les met à jour lui-même dans son espace (nom, e-mail, téléphone, zone, matière).
- **Mot de passe oublié** : le professeur peut aussi le réinitialiser seul, par e-mail (lien valable 15 minutes).
- **Matières** et **Zones** : listes que vous gérez librement.

---

## 10. LA COMPTABILITÉ ET LES DEUX CAISSES

Page **Comptabilité** (`/admin/comptabilite`), réservée au Coordonnateur et au Comptable.

### 10.1. Les deux caisses
Les deux caisses représentent l'**argent réel** du groupe. Elles couvrent **toutes les années scolaires depuis le début** : elles **ne repartent pas à zéro** au changement d'année et ne changent pas quand vous choisissez une autre année ou un autre mois dans les filtres.

**Caisse courante — « Trésorerie disponible du groupe »**
```
Toutes les entrées   (paiements des élèves + pénalités de réinscription)
− Toutes les sorties (rémunérations TD dues + récompenses + dépenses annexes)
```
C'est l'argent dont le groupe dispose librement. Les rémunérations des professeurs en sont **déjà retirées** dès la clôture de leur semaine, même si elles ne sont pas encore versées.

**Caisse Prof — « Fonds réservé aux rémunérations des enseignants »**
```
Toutes les rémunérations TD dues − Tous les retraits déjà payés aux professeurs
```
C'est ce que le groupe **doit encore** aux professeurs. Ce montant est mis de côté.

> **Argent réellement détenu ≈ Caisse courante + Caisse Prof.**

### 10.2. Comment les caisses bougent
| Événement | Caisse courante | Caisse Prof |
|---|---|---|
| Un parent paie, une pénalité est encaissée | ↑ | — |
| Une dépense annexe ou une récompense est enregistrée | ↓ | — |
| Un prof est affecté à un créneau (semaine pas encore clôturée) | — | — |
| **La semaine TD est clôturée** | ↓ (séances dues) | ↑ (même montant) |
| Un prof est libéré avant la clôture (désistement, absence) | — | — |
| **Vous validez un retrait Mobile Money** | — | ↓ |
| Vous rejetez un retrait | — | — |
| Changement d'année scolaire | — (rien ne repart à zéro) | — |

### 10.3. La Synthèse et le graphique : le bilan d'une année
- La **Synthèse** donne le bilan de l'**année choisie**, ou d'un **mois** de cette année : entrées (paiements, pénalités), sorties (rémunérations professeurs, récompenses, dépenses annexes), et **Résultat net** (vert si positif, rouge si négatif).
- Le **graphique** compare entrées et sorties sur les 8 mois de l'année choisie.

C'est ici que vous lisez la performance d'une année. Les caisses, elles, donnent la trésorerie.

### 10.4. Les dépenses annexes
- **Ajouter** une dépense : catégorie (vous pouvez en créer de nouvelles à la volée), libellé, montant et date. **Modifier** ou **supprimer** en cas d'erreur.
- Une dépense est rattachée à **l'année affichée** au moment où vous l'ajoutez. En temps normal, laissez l'année en cours sélectionnée.
- **Exporter** télécharge le journal des dépenses en Excel.

---

## 11. LES STATISTIQUES

Page **Statistiques** (`/admin/statistiques`), avec des filtres par année, mois, site et classe :
- **Total encaissé**, **nombre de paiements**, **paiement moyen**, **part MoMo** ;
- **Taux de recouvrement** = encaissé ÷ attendu. L'attendu compte **tous les élèves inscrits, suspendus compris**, car leur dette existe toujours. Pour « Tous les mois », l'attendu porte sur les 8 mois ;
- deux graphiques : encaissements **par mois** et **par site**.

---

## 12. LES PARAMÈTRES

Réservés au Coordonnateur (`/admin/parametres/...`).

### 12.1. Utilisateurs (`/admin/parametres/utilisateurs`)
- **Créer** un compte : nom d'utilisateur, mot de passe initial, rôle, et site(s).
  - *Superviseur* : un ou plusieurs sites.
  - *Chef de site* et *Secrétaire* : un seul site, obligatoire.
- **Modifier**, **réinitialiser le mot de passe**, **réinitialiser la 2FA** (voir 2.7), **désactiver** ou **réactiver** (coupe l'accès immédiatement), **supprimer**.

### 12.2. Données scolaires (`/admin/parametres/donnees-scolaires`)
- **Sites** : nom et initiale (l'initiale sert au matricule).
- **Classes** : rattachées à un site, avec la **classe suivante** (pour la fin d'année) et les **frais mensuels de TD**.

> **Les frais d'une classe ne peuvent pas être modifiés pendant l'année en cours.** Le système refuse. La modification n'est possible qu'en période de fin d'année, une fois la revue démarrée (voir 13).

### 12.3. Coefficients (`/admin/parametres/coefficients`)
Le coefficient de chaque matière, classe par classe. Une matière **sans coefficient** n'entre pas dans la moyenne générale et n'apparaît pas dans le relevé PDF des notes (voir 6.4) : elle est considérée comme non enseignée dans cette classe.

### 12.4. Notifications (`/admin/notifications`)
La cloche en haut de l'écran. Chaque notification n'est montrée qu'aux rôles concernés :
- **Réinscription d'un élève suspendu** : Coordonnateur, Comptable, Superviseur, Chef de site.
- **Suppression d'un paiement** : Coordonnateur et Comptable uniquement.
- **2ᵉ absence du mois** : Coordonnateur, Superviseur, Chef de site.
- **Suspension automatique pour impayé** : Coordonnateur, Comptable, Superviseur, Chef de site.

### 12.5. Le site public : Actualités et Galerie
- **Actualités** (`/admin/actualites`, Coordonnateur uniquement) : rédiger, modifier et supprimer les articles du site.
- **Galerie** (`/admin/galerie`) : photos internes. Le Chef de site et la Secrétaire peuvent aussi en ajouter, et ne peuvent supprimer que leurs propres photos.

---

## 13. LA FIN D'ANNÉE SCOLAIRE

Page **Fin d'année** (`/admin/fin-annee`), réservée au Coordonnateur. Elle se fait en 3 étapes.

### 13.1. Démarrer la revue
L'année passe **« en pause »**. Le système propose une décision par défaut, **Passe**, pour les élèves dont la classe a une classe suivante. Pour les classes charnières sans suite définie, la décision reste vide et **c'est à vous de choisir**. La revue peut être **annulée** tant qu'elle n'est pas validée.

C'est aussi le moment de **modifier les frais des classes** si nécessaire (voir 12.2).

### 13.2. Les décisions de passage
Pour chaque élève : **Passe** (avec la classe de destination, même sur un autre site), **Redouble** ou **Sortant**. La validation n'est possible que lorsque tous les élèves ont une décision.

### 13.3. Valider la fin d'année
Saisissez le libellé et les dates de la nouvelle année, puis validez :
- l'ancienne année est terminée et la nouvelle devient l'année en cours ;
- les élèves changent de classe selon vos décisions.

> **Attention, définitif :** à la validation, les élèves **« Sortant »** et ceux **encore suspendus** sont **supprimés définitivement** du fichier, avec tout leur historique. Régularisez les suspendus qui doivent rester **avant** de valider.

### 13.4. Ce qui ne change pas au changement d'année
- **Les deux caisses** continuent sans repartir à zéro (voir 10.1).
- **Les soldes des professeurs** sont conservés : un gain non retiré reste disponible l'année suivante (voir 9.9).
- **Le Portail TD** n'est pas touché par la fin d'année.

---

## 14. L'ASSISTANT IA

Page **Agent IA** (`/admin/agent-ia`), ainsi qu'une bulle flottante disponible sur toutes les pages. Il est accessible au Coordonnateur, au Comptable et au Superviseur, qui ne voit que ses sites.

Posez vos questions en français. Exemples :
- *« Combien d'élèves sont suspendus pour impayé ? »*
- *« Montre-moi la fiche de l'élève [nom ou matricule]. »*
- *« Quel est notre taux de recouvrement pour novembre ? »*
- *« Fais-moi le bilan comptable de l'année. »* Il donne les **mêmes chiffres que la page Comptabilité**, deux caisses comprises. Réservé au Coordonnateur et au Comptable.
- *« Quel est le planning TD de la semaine ? »*

**L'assistant ne fait que lire.** Il ne peut rien modifier, supprimer ni encaisser. Les décisions restent les vôtres.

---

## 15. LE PORTAIL PARENTS

Page `/portail-parents`.

- **Créer son compte**, en deux étapes :
  1. le parent saisit le **matricule** de l'enfant ;
  2. il saisit le **numéro de téléphone donné à l'école lors de l'inscription**, puis choisit un **mot de passe d'au moins 8 caractères**. Pour l'aider, le début du numéro attendu s'affiche dans le champ, par exemple `01 97 •• •• ••`.

  Le numéro attendu est le **contact parent 1** de la fiche de l'élève, ou le **contact parent 2** si le 1 est vide. Le matricule seul ne suffit pas : il est imprimé sur les quittances, quelqu'un d'autre pourrait le connaître. Il y a un seul compte par matricule.
- **Se connecter** : avec le matricule et le mot de passe.
- **Comptes créés avant la mise à jour de sécurité de cette fonction** (création avec le seul matricule) : à la prochaine connexion, le parent doit **confirmer une fois** ce même numéro avant de voir le tableau de bord. Il ne le refait plus ensuite.
- **Mot de passe oublié** : le parent vous contacte. Vous le réinitialisez depuis la **fiche de l'élève**, bloc **Compte parent**.
- **Ce que le parent voit** : la situation de paiement mois par mois (payé, reste dû, exonéré), les présences, et un message si l'enfant est suspendu.
- **Ce que le parent ne voit pas** : les données des autres élèves, les professeurs, la comptabilité.

---

## 16. SITUATIONS PRATIQUES : QUE FAIRE SI…

### « Un parent dit avoir payé, mais son enfant est suspendu »
1. Fiche de l'élève, bloc **Paiements** : vérifiez le mois auquel le paiement a été attribué.
2. Si le paiement MoMo a été fait **la veille de la suspension** et n'a pas été saisi : utilisez **Élèves suspendus > Régularisation** (voir 4.8.5). L'élève est réactivé sans pénalité si le mois est soldé.
3. Sinon, enregistrez le paiement, puis **Réinscrire**. Cochez la dispense de pénalité si l'erreur vient de l'école.

### « Un paiement a été saisi avec une erreur »
1. **Paiements > Historique** : supprimez le paiement (mot de passe et motif).
2. **Paiements > Enregistrer** : ressaisissez-le correctement et remettez la nouvelle quittance au parent.

### « Un élève suspendu est venu en cours le jour où il a régularisé »
Après sa réinscription : **Présences > Régularisation**, choisissez l'élève et la date du jour, puis validez **Présent**.

### « Un professeur prévient qu'il ne pourra pas assurer son cours »
1. **Planning** : cliquez sur **Libérer** sur son créneau, avec le motif.
2. **Arbitrage** : validez un autre candidat, ou **affectez directement** un remplaçant.

### « Un professeur n'est pas venu »
**Avant de clôturer la semaine** : **Libérer** son créneau avec le motif **« Absence »**. Il ne sera pas payé pour cette séance. Si vous clôturez sans le faire, la séance lui sera due et ne pourra plus être corrigée.

### « Fin de semaine TD : que vérifier avant de clôturer ? »
1. Chaque cours a-t-il bien été assuré par le professeur validé ? Sinon : **Libérer** (motif « Absence »).
2. Puis **Clôturer la semaine**. Les séances deviennent dues et la Caisse Prof augmente d'autant.

### « Un professeur demande un retrait en juillet, ou l'année suivante »
C'est normal et autorisé. Son solde est conservé d'une année à l'autre. Traitez la demande comme d'habitude : transfert, puis référence à saisir. La Caisse Prof diminue du montant ; la Caisse courante ne bouge pas.

### « Nouvelle année : où est l'argent qui restait ? »
Dans la **Caisse courante**, qui ne repart pas à zéro. Une dépense faite avec cet argent se note normalement, sur l'année en cours. Pour voir le bilan de l'année précédente, choisissez-la dans le filtre : la **Synthèse** l'affichera.

### « Un collaborateur a perdu son téléphone de double authentification »
- S'il a sa fiche de codes de secours : il utilise un code, puis réactive la 2FA sur son nouveau téléphone (le système l'y oblige).
- Sinon : **Paramètres > Utilisateurs > Réinitialiser la 2FA**. Il se reconnecte avec son mot de passe et réactive la 2FA sur son nouveau téléphone.

### « Vous avez perdu votre propre téléphone de double authentification »
1. Sur l'écran du code, passez en mode **code de secours** et saisissez un code de votre fiche PDF.
2. Vous arrivez sur **Mon compte** : activez la 2FA sur votre nouveau téléphone.
3. **Imprimez la nouvelle fiche de codes** et détruisez l'ancienne, qui ne vaut plus rien.

### « Un parent n'arrive pas à créer son compte (numéro refusé) »
1. Ouvrez la **fiche de l'élève** et regardez les contacts parents. Le numéro attendu est le **contact parent 1**, ou le contact 2 si le 1 est vide.
2. Si le parent a changé de numéro, ou si le numéro enregistré est faux : **Modifier** la fiche de l'élève et corrigez le contact. Le parent peut réessayer aussitôt.
3. Après plusieurs erreurs, les essais sont bloqués 15 minutes : il suffit d'attendre.
4. Si le parent dit que **le compte existe déjà** alors qu'il ne l'a jamais créé, quelqu'un d'autre l'a peut-être créé avant lui : réinitialisez le mot de passe depuis la fiche de l'élève (bloc **Compte parent**) et donnez-le au parent.

### « Un élève change de site »
Fiche de l'élève, **Modifier** : choisissez la nouvelle classe sur le nouveau site. Son historique le suit et son matricule ne change pas.

---

> **Groupe Secret de la Réussite — Méthode - Rigueur - Discipline**
> Guide de référence de la plateforme GSR, à jour au 12 décembre 2026.
