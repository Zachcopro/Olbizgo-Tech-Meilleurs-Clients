# Olbizgo Tech · Top Clients Analytics (Nuxt 4 + Nitro API)

Solution complète, autonome et déployable sans base de données externe permettant d'identifier, classer et auditer les **meilleurs clients** à partir d'un export de transactions Mobile Money (`[OlbizTech]_transactions.csv`).

---

## 1. Fonctionnalités clés & Règles métier implémentées

### Identification & Fusion des clients (`CLIENT_NAME` + `XXX - CLIENT_NAME`)
- **Règle de déduplication :** les libellés `CLIENT_NAME` (ex. `DINOSAT`, `MBAPPE CABLE`) et `XXX - CLIENT_NAME` (ex. `68 - DINOSAT`, `147 - MBAPPE CABLE`) sont automatiquement rattachés au même client canonique (`^\s*([A-Za-z0-9_]+)\s+-\s+(.+?)\s*$`).
- **Protection des noms composés :** seuls les préfixes suivis du séparateur entouré d'espaces (` - `) sont extraits, afin de préserver intégralement les clients dont la raison sociale comporte un tiret interne (`GUY-SAT` / `78 - GUY-SAT`, `PRO-TECH` / `255 - PRO-TECH`, `GRACE-change  TV`, `PRO-SERVICE INTL MANAGEMENT`).
- **Auditabilité :** l'API (`labelBreakdown`) et le tiroir de détail client dans l'UI affichent le montant exact apporté par chaque libellé brut fusionné.

### Filtrage des transactions & Sélecteur de période
- **Transactions comptabilisées :** seules les transactions avec `status === 'Success'` (130 253 sur les 163 174 lignes de l'export) alimentent le chiffre d'affaires et le classement. Les statuts non aboutis (`Dropped`, `APIError`, `FAILED`, `WaitingForPIN`, etc.) sont comptés à part pour calculer le **taux de succès** de chaque client.
- **5 modes de période calendaires** (basés sur `created_on`, bornes inclusives) :
  1. **Aujourd'hui (`today`)** : `[J, J]`
  2. **Hier (`yesterday`)** : `[J-1, J-1]`
  3. **Semaine dernière (`last_week`)** : **`[J-7, J-1]`** *(7 jours complets — **journée en cours exclue**)*
  4. **28 derniers jours (`last_28_days`)** : **`[J-28, J-1]`** *(28 jours complets — **journée en cours exclue**)*
  5. **Plage personnalisée (`custom`)** : `[startDate, endDate]` entre deux dates calendaires `YYYY-MM-DD`.
- **Évaluation différée :** si l'application est ouverte à une date système postérieure à la fin du fichier CSV (`2026-12-11`), une bannière permet en un clic d'ancrer la date de référence (`asOf=2026-12-11`) sur le dernier jour de l'export ou de revenir à la date système réelle.

### Performance & Autonomie
- **Parseur CSV RFC-4180 sur mesure** : gère le BOM UTF-8 (`\uFEFF`), le séparateur `;`, et les champs d'erreur multilignes entre guillemets (159 lignes contenant des retours à la ligne dans `message`).
- **Indexation journalière en mémoire + cache disque (`.cache/`)** : chargement à froid des ~50 Mo en ~1,5 s, redémarrage à chaud en < 80 ms, temps de réponse API **< 10 ms**, **zéro module natif C++ (`node-gyp`)** et **zéro SGBD externe requis**.

### Hypothèses de lecture du sujet (à connaître avant d'évaluer)

- **Codes seuls (`147`) non fusionnés.** L'énoncé ne dit que « `CLIENT_NAME` et `XXX - CLIENT_NAME` désignent le même client ». Un libellé qui n'est qu'un code numérique (`147`, `313`, `347`…) n'est ni l'une ni l'autre de ces formes : il reste donc un client à part entière, sans rattachement deviné. Impact mesuré sur le jeu fourni : sur « 28 derniers jours », 17 codes seuls correspondent à un client nommé, soit 173 311 FCFA sur 41 003 118 FCFA (0,4 %) et aucun changement dans le Top 10 ; sur « Semaine dernière », aucun cas. Si le métier confirme qu'un code seul désigne le client portant ce code, la correction tient en quelques lignes dans `server/utils/clientNormalizer.ts` et `server/utils/analyticsEngine.ts` (table code → nom construite à l'indexation).
- **Seules les transactions `Success` comptent** dans les montants et le classement ; les échecs ne servent qu'au taux de succès.
- **« Semaine dernière » = 7 derniers jours complets** (`J-7` à `J-1`), pas la semaine calendaire lundi-dimanche.
- **Date de référence** : date du jour en fuseau `Africa/Douala`, ancrable sur la fin de l'export (`asOf=2026-12-11`).

---

## 2. Prérequis

- **Node.js 20.19+ / 22 LTS / 24 LTS** (recommandé : **Node.js 22 LTS** ou **24 LTS**) et `npm`.
- **Fichier CSV des transactions :**
  - **Depuis l'archive ZIP livrée :** `data/[OlbizTech]_transactions.csv` est **déjà inclus**, vous pouvez passer directement à l'installation et au lancement.
  - **Depuis un clone Git :** placez `[OlbizTech]_transactions.csv` dans `data/[OlbizTech]_transactions.csv` (ou à la racine du projet, ou via la variable d'environnement `TRANSACTIONS_CSV_PATH`).
- *Note packaging :* `"overrides": { "rollup": "4.70.0" }` est épinglé dans `package.json` pour contourner un bug de résolution des binaires optionnels natifs de Rollup sous npm 11, garantissant un `npm ci` reproductible sur Linux (x64) et Windows.

---

## 3. Déploiement autonome sous Linux (Famille Debian : Debian / Ubuntu / Linux Mint)

### Étape 1 — Installer Node.js 22 LTS (si non installé ou si version < 20.19)

Ouvrez un terminal sur Debian 12, Ubuntu 22.04/24.04 ou Linux Mint 21/22 :

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs

# Vérifier les versions installées
node -v
npm -v
```

### Étape 2 — Préparer le projet et vérifier le fichier CSV

```bash
# Cloner le dépôt ou extraire l'archive ZIP, puis entrer dans le dossier
cd olbizgo-tech-top-clients

# Vérifier que le CSV est présent dans data/ (inclus par défaut dans le ZIP ; à copier si clone Git)
# Ou exporter : export TRANSACTIONS_CSV_PATH=/chemin/absolu/vers/[OlbizTech]_transactions.csv
ls -lh "data/[OlbizTech]_transactions.csv"
```

### Étape 3 — Installer les dépendances, exécuter les tests et compiler

```bash
npm ci
npm test
npm run build
```

### Étape 4 — Lancer le serveur autonome en production

Le build Nuxt 4 / Nitro génère un serveur autonome complet dans `.output/` (qui sert simultanément l'API REST et l'interface web) :

```bash
HOST=0.0.0.0 PORT=3000 npm start
# Équivalent direct :
# HOST=0.0.0.0 PORT=3000 node .output/server/index.mjs
```

- **Interface Web (UI) :** `http://localhost:3000`
- **API REST :** `http://localhost:3000/api/top-clients`
- **Vérification de santé :** `http://localhost:3000/api/health`

*(Optionnel — Service `systemd` pour exécution permanente en arrière-plan sous Debian/Ubuntu/Mint)* :
Créez `/etc/systemd/system/ikwen-analytics.service` pointant vers `ExecStart=/usr/bin/node /chemin/projet/.output/server/index.mjs` avec `WorkingDirectory=/chemin/projet` et `Environment=PORT=3000`, puis `sudo systemctl enable --now ikwen-analytics`.

---

## 4. Déploiement autonome sous Windows (Windows 10 / 11)

### Étape 1 — Installer Node.js LTS

- Téléchargez l'installateur officiel LTS depuis [https://nodejs.org](https://nodejs.org) **ou** via `winget` dans PowerShell / Invite de commandes :

```powershell
winget install OpenJS.NodeJS.LTS
```

Fermez puis rouvrez votre terminal et vérifiez :

```powershell
node -v
npm.cmd -v
```

> **Note PowerShell Windows :** Si la politique d'exécution PowerShell par défaut bloque `npm.ps1` (`PSSecurityException`), utilisez `npm.cmd` (ex. `npm.cmd install`) ou exécutez pour la session courante :
> ```powershell
> Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
> ```

### Étape 2 — Placer le fichier CSV, compiler et démarrer

Dans **PowerShell** (à la racine du projet contenant `data/[OlbizTech]_transactions.csv`) :

```powershell
# 1. Installer les dépendances
npm.cmd ci

# 2. Exécuter la suite de tests unitaires
npm.cmd test

# 3. Générer le build autonome de production (.output)
npm.cmd run build

# 4. Démarrer le serveur en production sur le port 3000
$env:PORT="3000"
# Optionnel si le CSV est dans un autre dossier :
# $env:TRANSACTIONS_CSV_PATH="C:\chemin\vers\[OlbizTech]_transactions.csv"
npm.cmd start
```

Dans **CMD (Invite de commandes classique)** :

```cmd
npm ci
npm test
npm run build
set PORT=3000
npm start
```

Ouvrez ensuite [http://localhost:3000](http://localhost:3000) dans votre navigateur.

---

## 5. Déploiement via Docker (Optionnel — Linux & Windows)

Si Docker est disponible sur la machine cible, une seule commande suffit :

```bash
docker compose up --build -d
```

L'application monte `./data/[OlbizTech]_transactions.csv` en lecture seule et expose le port `3000` (`http://localhost:3000`).

---

## 6. Documentation de l'API REST & Collection Postman

### Importer la collection Postman

1. Ouvrez **Postman**.
2. Cliquez sur **Import** et sélectionnez le fichier :
   `postman/OlbizTech_TopClients.postman_collection.json`
3. La variable de collection `{{baseUrl}}` est préconfigurée sur `http://localhost:3000` (et `{{referenceDate}}` sur `2026-12-11`).
4. Vous pouvez exécuter chaque requête individuellement ou lancer le **Collection Runner** : les 10 requêtes embarquent des assertions automatisées (`pm.test`).

### Endpoints disponibles

| Méthode | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | État du serveur, volumétrie CSV indexée, bornes `minDate` / `maxDate` et temps d'indexation. |
| `GET` | `/api/top-clients` | **Endpoint principal** : classement des meilleurs clients et synthèse KPI sur la période. |
| `GET` | `/api/clients/:clientKey` | Fiche détaillée d'un client (ventilation exacte des libellés fusionnés, opérateurs et 25 derniers paiements). |
| `GET` | `/api/top-clients/export` | Export téléchargeable `.csv` (UTF-8 avec BOM compatible Excel) du classement actif. |

### Paramètres de requête (`GET /api/top-clients`)

| Paramètre | Valeurs acceptées | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `period` | `today`, `yesterday`, `last_week`, `last_28_days`, `custom` | `last_28_days` | Période d'analyse (`custom` automatique si `startDate` & `endDate` sont fournis). |
| `startDate` | `YYYY-MM-DD` | — | Date de début calendaire (requise si `period=custom`). |
| `endDate` | `YYYY-MM-DD` | — | Date de fin calendaire incluse (requise si `period=custom`). |
| `limit` | `1` à `500` | `20` | Nombre de clients retournés par page. |
| `offset` | `>= 0` | `0` | Décalage de pagination. |
| `sortBy` | `amount`, `transactions` | `amount` | Critère de classement (`amount` en FCFA ou nombre de transactions `Success`). |
| `wallet` | `all`, `orange-money`, `mtn-momo` | `all` | Filtre par portefeuille Mobile Money. |
| `search` | Texte libre | — | Recherche insensible à la casse sur le nom du client ou son code `XXX`. |
| `asOf` | `YYYY-MM-DD` | Date du jour (`Africa/Douala`) | Surcharge optionnelle de la date de référence « Aujourd'hui ». |

#### Exemples `curl`

```bash
# 28 derniers jours (hors journée en cours)
curl "http://localhost:3000/api/top-clients?period=last_28_days&limit=10"

# Semaine dernière (hors journée en cours)
curl "http://localhost:3000/api/top-clients?period=last_week"

# Plage calendaire personnalisée couvrant la transition CLIENT_NAME -> XXX - CLIENT_NAME
curl "http://localhost:3000/api/top-clients?period=custom&startDate=2026-11-20&endDate=2026-11-30"

# Fiche détaillée d'un client consolidé
curl "http://localhost:3000/api/clients/DINOSAT?period=custom&startDate=2026-11-20&endDate=2026-11-30"
```

---

## 7. Tests Unitaires & Intégration (`Vitest`)

```bash
npm test
```

La suite vérifie :
- **`tests/unit/csvParser.test.ts`** : gestion du BOM UTF-8, séparateur `;`, guillemets échappés et messages d'erreurs multilignes.
- **`tests/unit/clientNormalizer.test.ts`** : fusion `CLIENT_NAME` / `XXX - CLIENT_NAME` et préservation des noms composés (`GUY-SAT`, `PRO-TECH`, `GRACE-change  TV`).
- **`tests/unit/periodResolver.test.ts`** : calcul exact des 5 périodes, exclusion stricte de la journée en cours sur `last_week` et `last_28_days`, passages d'année et rejet `400` des dates calendaires impossibles (`2026-02-30`) ou inversées.
- **`tests/unit/analyticsEngine.test.ts`** : exclusion des statuts échoués, agrégation multi-libellés, filtres opérateurs, pagination et export CSV.
- **`tests/unit/realDatasetSmoke.test.ts`** : test sur l'export réel complet (163 174 lignes), vérifiant la précision des compteurs, le décodage des caractères spéciaux (`HORIZON+`, `ETS NSAIVETH&CO`, `FOP’S COMMUNICATION`, `DIFFÉRENCE TV`) et un temps de requête < 50 ms.

---

## 8. Structure du projet (Nuxt 4)

```text
├── app/
│   ├── assets/css/main.css            # Tokens visuels Tailwind CSS v4 & règles d'accessibilité
│   ├── components/
│   │   ├── PeriodSelector.vue         # Sélecteur des 5 modes de période & validation calendaire
│   │   ├── KpiSummaryGrid.vue         # Indicateurs clés (CA FCFA, Transactions, Clients, Mix OM/MTN)
│   │   ├── AnalyticsCharts.vue        # Top 10 horizontal & histogramme journalier interactif
│   │   ├── TopClientsTable.vue        # Tableau desktop & cartes mobiles (< 768px) + recherche/tri
│   │   └── ClientDetailDrawer.vue     # Tiroir d'audit des libellés fusionnés & derniers paiements
│   ├── composables/useTopClients.ts   # État réactif synchronisé à l'URL, useFetch SSR & annulation
│   └── pages/index.vue                # Vue principale du tableau de bord
├── server/
│   ├── api/
│   │   ├── health.get.ts              # GET /api/health
│   │   ├── top-clients.get.ts         # GET /api/top-clients
│   │   ├── top-clients/export.get.ts  # GET /api/top-clients/export
│   │   └── clients/[clientKey].get.ts # GET /api/clients/:clientKey
│   ├── middleware/cors.ts             # En-têtes CORS lecture pour outils externes / Postman
│   ├── plugins/01.preload-index.ts    # Préchargement de l'index CSV au démarrage Nitro
│   └── utils/
│       ├── csvParser.ts               # Parseur RFC-4180 haute vitesse par tranches mémoire
│       ├── clientNormalizer.ts        # Normalisation CLIENT_NAME / XXX - CLIENT_NAME
│       ├── periodResolver.ts          # Calculs calendaires UTC sans dérive de fuseau
│       ├── analyticsEngine.ts         # Moteur d'indexation journalière & requêtes < 10 ms
│       ├── queryValidator.ts          # Validation stricte des paramètres HTTP (erreurs 400)
│       └── transactionStore.ts        # Singleton Nitro + cache disque auto-invalidé (.cache/)
├── shared/
│   ├── types/analytics.ts             # Contrats TypeScript partagés API <-> UI
│   └── utils/formatters.ts            # Formatage monétaire FCFA, dates et pourcentages fr-FR
├── postman/
│   └── OlbizTech_TopClients.postman_collection.json
└── tests/unit/                        # Suite complète de tests Vitest
```
