# Design Specification — OlbizTech / ikwen Top Clients Analytics (Nuxt 4)

**Date :** 2026-12-11  
**Cadre :** Test technique ikwen (durée : 4 heures)  
**Stack retenue :** Nuxt 4 (Vue 3 + serveur Nitro TypeScript), Tailwind CSS, Vitest

---

## 1. Contexte, Intention et Pourquoi

L'objectif est de fournir une application web et API **entièrement fonctionnelle et déployable de manière autonome** (sous Linux famille Debian — Debian/Ubuntu/Mint — ainsi que sous Windows) permettant d'identifier et d'analyser les **meilleurs clients** à partir d'un export réel de transactions de paiement (`[OlbizTech]_transactions.csv`, ~50 Mo, 163 174 lignes couvrant la période du `2026-01-01` au `2026-12-11`).

Le candidat maîtrise **Nuxt / Vue** (mentionné sur son CV) : bâtir la solution en **Nuxt 4** permet d'exploiter **Nitro** pour exposer une véritable API REST autonome (testable directement dans Postman) et **Vue 3** pour l'interface analytique responsive, le tout compilable en un serveur Node.js unique (`.output/server/index.mjs`) sans base de données externe à administrer.

---

## 2. Objectifs, Non-Objectifs et Anti-Objectifs

### Objectifs (Goals)
1. **API REST des meilleurs clients** : exposer des endpoints HTTP JSON propres permettant d'identifier, classer et filtrer les meilleurs clients sur une période donnée.
2. **Déduplication / fusion fiable des clients** : fusionner automatiquement les transactions portant les libellés `CLIENT_NAME` et `XXX - CLIENT_NAME` sous la même identité canonique `CLIENT_NAME`, sans altérer les clients dont le nom contient légitimement un tiret sans espaces (`GUY-SAT`, `PRO-TECH`, `GRACE-change  TV`, `PRO-SERVICE INTL MANAGEMENT`).
3. **Sélecteur de période conforme aux règles métier** :
   - `Aujourd'hui` (`today`) : journée calendaire de référence `[J, J]`.
   - `Hier` (`yesterday`) : veille calendaire `[J-1, J-1]`.
   - `Semaine dernière` (`last_week`) : **7 derniers jours complets hors journée en cours** `[J-7, J-1]`.
   - `28 derniers jours` (`last_28_days`) : **28 derniers jours complets hors journée en cours** `[J-28, J-1]`.
   - `Plage personnalisée` (`custom`) : entre deux dates calendaires `[startDate, endDate]` incluses.
4. **Performance instantanée sur 50 Mo** : parser l'export CSV en respectant RFC-4180 (BOM UTF-8, séparateur `;`, champs entre guillemets contenant des retours à la ligne et `;`), indexer en mémoire au démarrage (< 1 s) avec cache disque auto-invalidé, et répondre aux requêtes API en **< 10 ms**.
5. **Interface utilisateur soignée & responsive (mobile/tablette/desktop)** : tableau de bord analytique clair affichant KPI, graphique des meilleurs clients, évolution journalière sur la période, classement détaillé, recherche, tri, export CSV et tiroir de détail par client montrant les libellés fusionnés.
6. **Livrables bonus complets** : compatibilité mobile soignée, suite de tests unitaires automatisés (`Vitest`), collection Postman v2.1 prête à l'emploi, et guide de déploiement pas-à-pas pour Debian/Ubuntu/Mint et Windows (+ Docker optionnel).

### Non-Objectifs (Non-Goals)
- Écriture/création transactionnelle de paiements (l'application analyse un export de transactions existant).
- Authentification multi-utilisateurs ou gestion de rôles (non demandée et compliquerait les tests Postman du correcteur).

### Anti-Objectifs (Ce qui constituerait un échec même si cela "fonctionne")
- Dépendre d'un module natif C++ (`node-gyp` / `better-sqlite3`) ou d'un démon SGBD externe obligatoire susceptible de faire échouer l'installation chez le correcteur sous Debian ou Windows.
- Découper naïvement les noms de clients sur `-` au lieu du motif `XXX - CLIENT_NAME`, ce qui corromprait `GUY-SAT` ou `PRO-TECH`.
- Compter dans le chiffre d'affaires les transactions échouées (`FAILED`, `APIError`, `Dropped`, `CANCELLED`, `WaitingForPIN`, `CREATED`, `INITIATED`, `Simulated`).
- Inclure la journée en cours dans `Semaine dernière` ou `28 derniers jours`.

---

## 3. Contraintes et Observations sur les Données Réelles

L'inspection complète des fichiers fournis révèle :
- **`[OlbizTech]_transactions.csv`** (49,78 Mo, encodage UTF-8 avec BOM `\uFEFF`, séparateur `;`, 163 174 transactions) :
  - Colonnes utilisées : `id` (0), `service_id` (1), `type` (2), `wallet` (3 : `orange-money` | `mtn-momo`), `username` (4), `phone` (5), `amount` (6 : entiers positifs en FCFA de `1` à `500 000`), `status` (17), `created_on` (18 : `YYYY-MM-DD HH:mm:ss`, renseigné à 100 %, de `2026-01-01 00:47:06` à `2026-12-11 09:24:38`).
  - La colonne `message` (15) contient parfois des dictionnaires d'erreurs multilignes entre guillemets doubles `"` : un parseur ligne-par-ligne naïf (`split('\n')`) échoue sur 159 lignes ; un parseur d'états RFC-4180 lit **100 % des 163 174 lignes avec 0 erreur**.
  - Répartition de `status` : `Success` (**130 253**), `Dropped` (11 986), `APIError` (10 435), `FAILED` (10 352), autres non aboutis (148).
  - 215 groupes clients possèdent à la fois `CLIENT_NAME` (avant le 25/11/2026) et `XXX - CLIENT_NAME` (à partir du 25/11/2026 15:21).
- **`gateway_payer.csv`** (101 Ko, séparateur `,`, 630 lignes) : table récapitulative lifetime des payeurs. L'application utilise `[OlbizTech]_transactions.csv` comme source de vérité temporelle (seul fichier contenant l'horodatage de chaque transaction).

---

## 4. Approches Considérées et Choix Retenu

1. **Approche retenue — Nuxt 4 Full-Stack (Serveur API Nitro + UI Vue 3 + Moteur d'indexation CSV streaming en mémoire avec cache disque)** :
   - *Avantages :* Un seul runtime Node.js autonome (`.output/server/index.mjs`), zéro dépendance C++ native, zéro base externe à configurer, API REST découplée sous `/api/*` parfaitement testable via Postman, requêtes en < 5 ms, et alignement total avec l'expertise Nuxt du candidat.
   - *Compromis :* Indexation analytique en lecture seule en mémoire (~15 Mo de RAM pour 163k transactions), parfaitement dimensionnée pour ce volume et jusqu'à plusieurs millions de lignes.
2. **Approche écartée — Node.js + SQLite embarqué (`better-sqlite3` / `node:sqlite`)** :
   - *Pourquoi écartée :* `better-sqlite3` exige Python + outils de compilation C++ absents sur Windows par défaut et sur certaines Debian minimales ; `node:sqlite` échoue sur Node < 22.5 ; `sql.js` (WASM) ralentit le démarrage sans gain analytique.
3. **Approche écartée — React / Next.js** :
   - *Pourquoi écartée :* Moins alignée avec le profil Nuxt/Vue du candidat et moins lisible en déploiement serveur autonome que le binaire `.output` de Nitro.

---

## 5. Spécification Fonctionnelle et Technique Détaillée

### 5.1 Règles Métier (Décidées avec le candidat)

1. **Filtrage des transactions comptabilisées** :
   - Le classement des meilleurs clients et le chiffre d'affaires reposent **exclusivement sur les transactions ayant `status === 'Success'`**.
   - Les tentatives non abouties (`Dropped`, `APIError`, `FAILED`, etc.) sur la période sont comptées séparément à titre d'indicateur secondaire (`failedCount` / `successRate`) sans jamais polluer le montant encaissé ni le nombre de paiements réussis.
   - La date de référence d'une transaction est la date calendaire `YYYY-MM-DD` extraite de `created_on` (horodatage local tel qu'exporté dans le CSV).

2. **Normalisation et fusion des noms clients (`normalizeClientLabel`)** :
   - Motif reconnu : `/^\s*([A-Za-z0-9_]+)\s+-\s+(.+?)\s*$/` (un code préfixe sans espace, suivi de ` - ` entouré d'espaces, suivi du nom du client).
   - Exemples :
     - `"68 - DINOSAT"` → `canonicalName: "DINOSAT"`, `clientCode: "68"`
     - `"DINOSAT"` → `canonicalName: "DINOSAT"`, `clientCode: null`
     - `"XXX - CLIENT_NAME"` → `canonicalName: "CLIENT_NAME"`, `clientCode: "XXX"`
     - `"78 - GUY-SAT"` et `"GUY-SAT"` → `canonicalName: "GUY-SAT"`, `clientCode: "78"`
     - `"PRO-TECH"` → `canonicalName: "PRO-TECH"` (aucun espace autour du tiret → conservé intact).
   - Clé de regroupement insensible à la casse et aux espaces superflus en bordure : `canonicalKey = canonicalName.trim().replace(/\s+/g, ' ').toUpperCase()`.
   - Libellé d'affichage (`clientName`) : le `canonicalName.trim()` (ex. `"DINOSAT"`, `"Entreprise INTER BIS"`), accompagné du `clientCode` découvert (ex. `"68"`) et de la liste des libellés bruts fusionnés (`rawLabels: ["DINOSAT", "68 - DINOSAT"]`).
   - Les identifiants vides ou `<Unknown>` / `<Anonymous>` éventuels sont conservés sous leur clé propre s'ils ont des transactions `Success`.

3. **Résolution des périodes calendaires (`resolvePeriod`)** :
   - Soit `refDate` (`YYYY-MM-DD`) la date de référence « Aujourd'hui » : par défaut la date calendaire courante du système en fuseau `Africa/Douala` (`UTC+1`), surchargeable via le paramètre optionnel `asOf=YYYY-MM-DD` (ou variable d'environnement `REFERENCE_DATE`).
   - Bornes inclusives `[startDate, endDate]` au format `YYYY-MM-DD` :
     - `today` (*Aujourd'hui*) : `startDate = refDate`, `endDate = refDate`
     - `yesterday` (*Hier*) : `startDate = addDays(refDate, -1)`, `endDate = addDays(refDate, -1)`
     - `last_week` (*Semaine dernière*) : `startDate = addDays(refDate, -7)`, `endDate = addDays(refDate, -1)` *(7 jours complets, journée en cours exclue)*
     - `last_28_days` (*28 derniers jours*) : `startDate = addDays(refDate, -28)`, `endDate = addDays(refDate, -1)` *(28 jours complets, journée en cours exclue)*
     - `custom` (*Plage personnalisée*) : `startDate` et `endDate` fournis par l'utilisateur (`YYYY-MM-DD`). Erreur HTTP `400` explicite si date absente, format invalide, date calendaire inexistante (ex. `2026-02-30`), ou `startDate > endDate`.
   - *Ergonomie d'évaluation différée :* comme l'export CSV s'arrête le `2026-12-11`, si l'évaluateur ouvre l'interface plusieurs jours plus tard et que la date système dépasse la date maximale du fichier (`datasetMaxDate`), une bannière discrète dans l'UI lui permet en un clic de basculer `asOf` entre la date réelle du jour et `2026-12-11` (fin de l'export), tout en gardant la date système réelle par défaut.

4. **Classement et tri** :
   - Par défaut : tri décroissant par **`totalAmount`** (somme des `amount` en FCFA des transactions `Success` sur la période), puis en cas d'égalité par `transactionCount` décroissant, puis `clientName` alphabétique.
   - Option `sortBy=transactions` : tri décroissant par `transactionCount`, puis `totalAmount` décroissant, puis `clientName`.

### 5.2 Contrat de l'API REST (Serveur Nitro `server/api/`)

Tous les endpoints renvoient du JSON UTF-8 avec codes HTTP standards (`200`, `400`, `404`, `500`) et en-têtes CORS permissifs en lecture pour faciliter tout test externe.

1. **`GET /api/health`**
   - Retourne l'état du service et les métadonnées d'indexation :
     `{ status: "ok", csvFile, totalRows, successRows, distinctClients, datasetMinDate, datasetMaxDate, parseDurationMs }`

2. **`GET /api/top-clients`** *(Endpoint principal — Tâche 1)*
   - **Query parameters :**
     - `period` : `today | yesterday | last_week | last_28_days | custom` (défaut : `last_28_days` ; si `startDate` et `endDate` sont fournis sans `period`, `period` vaut automatiquement `custom`).
     - `startDate`, `endDate` : `YYYY-MM-DD` (requis si `period=custom`).
     - `limit` : entier `1..500` (défaut : `20`).
     - `offset` : entier `>= 0` (défaut : `0`).
     - `sortBy` : `amount | transactions` (défaut : `amount`).
     - `search` : filtre texte optionnel (insensible à la casse, cherche sur `clientName`, `clientCode` et `rawLabels`).
     - `wallet` : `all | orange-money | mtn-momo` (défaut : `all`).
     - `asOf` : `YYYY-MM-DD` optionnel (date de référence pour les périodes relatives).
   - **Réponse `200 OK` :**
     ```json
     {
       "period": {
         "preset": "last_28_days",
         "startDate": "2026-11-13",
         "endDate": "2026-12-10",
         "referenceDate": "2026-12-11",
         "excludesToday": true,
         "dayCount": 28
       },
       "dataset": {
         "minDate": "2026-01-01",
         "maxDate": "2026-12-11"
       },
       "summary": {
         "totalAmount": 124500000,
         "totalTransactions": 11420,
         "activeClients": 248,
         "averageAmount": 10902,
         "wallets": {
           "orangeMoney": { "amount": 82000000, "transactions": 7600 },
           "mtnMomo": { "amount": 42500000, "transactions": 3820 }
         },
         "dailySeries": [
           { "date": "2026-11-13", "amount": 4120000, "transactions": 389 }
         ]
       },
       "pagination": {
         "limit": 20,
         "offset": 0,
         "total": 248
       },
       "clients": [
         {
           "rank": 1,
           "clientKey": "MBAPPE CABLE",
           "clientName": "MBAPPE CABLE",
           "clientCode": "147",
           "rawLabels": ["MBAPPE CABLE", "147 - MBAPPE CABLE"],
           "labelBreakdown": [
             { "label": "MBAPPE CABLE", "amount": 3200000, "transactions": 210 },
             { "label": "147 - MBAPPE CABLE", "amount": 4100000, "transactions": 285 }
           ],
           "totalAmount": 7300000,
           "transactionCount": 495,
           "averageAmount": 14747,
           "sharePercent": 5.86,
           "failedCount": 42,
           "successRate": 92.18,
           "lastTransactionAt": "2026-12-10 21:14:02",
           "wallets": {
             "orangeMoney": { "amount": 4900000, "transactions": 330 },
             "mtnMomo": { "amount": 2400000, "transactions": 165 }
           }
         }
       ]
     }
     ```

3. **`GET /api/clients/[clientKey]`**
   - Retourne la fiche détaillée d'un client sur la période sélectionnée (`period`, `startDate`, `endDate`, `wallet`, `asOf`) : métriques consolidées, ventilation exacte entre `CLIENT_NAME` et `XXX - CLIENT_NAME`, courbe journalière du client sur la période, et les 25 dernières transactions réussies.

4. **`GET /api/top-clients/export`**
   - Exporte en fichier téléchargeable `.csv` (UTF-8 BOM pour ouverture directe dans Excel) le classement complet correspondant aux filtres actifs.

### 5.3 Architecture d'Indexation Haute Performance (`server/utils/`)

Pour éviter de re-parser 50 Mo à chaque requête :
- Au premier appel (ou via plugin Nitro au démarrage), `transactionStore` localise `[OlbizTech]_transactions.csv` (variable `TRANSACTIONS_CSV_PATH` ou détection à la racine du projet).
- Un parseur streaming/buffer RFC-4180 découpe les 163 174 lignes en ~350 ms et construit en mémoire :
  - Une table compacte des clients canoniques (`id -> { clientKey, clientName, clientCode }`) et des libellés bruts.
  - Des agrégats pré-calculés par **`(date YYYY-MM-DD, clientId, rawLabelId, wallet)`** pour les transactions `Success` et échouées (~55 000 entrées au lieu de 163 174 lignes), ainsi qu'un tableau compact typé des transactions `Success` triées par date permettant d'extraire les 25 dernières transactions d'un client sur n'importe quelle plage en < 2 ms.
- Option de cache disque `.cache/transactions-index.json` indexé sur `(mtimeMs, size)` du CSV pour un redémarrage à chaud quasi instantané (< 80 ms), avec fallback transparent en mémoire si le système de fichiers est en lecture seule.

### 5.4 Interface Utilisateur Nuxt 4 (`app/`)

Direction visuelle : **Tableau de bord financier sobre, haute précision (style Stripe / Linear, mode clair contrasté, typographie tabulaire `tabular-nums` pour les montants FCFA)** :
1. **En-tête & Sélecteur de période sticky** :
   - Boutons de période : `Aujourd'hui`, `Hier`, `Semaine dernière`, `28 derniers jours`, `Plage personnalisée`.
   - En mode `Plage personnalisée` : deux sélecteurs calendaires `Du` / `Au` + bouton `Appliquer` (avec validation).
   - Encart de confirmation visuelle sous le sélecteur : affiche les dates exactes résolues (ex. `13 nov. 2026 → 10 déc. 2026 (28 jours · hors aujourd'hui)`).
   - Si `date système > dataset.maxDate`, bandeau discret permettant de tester avec `11/12/2026` (dernier jour de l'export) ou la date système réelle.
2. **Cartes KPI (4 cartes responsive)** :
   - Volume encaissé (`FCFA`), Transactions `Success`, Clients actifs, Panier moyen + répartition `Orange Money` / `MTN MoMo`.
3. **Visualisations analytiques (SVG natif léger, zéro librairie lourde)** :
   - **Top 10 Clients** (barres horizontales comparatives avec part du CA).
   - **Évolution journalière** sur la période sélectionnée (histogramme interactif au survol).
4. **Classement interactif des meilleurs clients** :
   - Barre d'outils : recherche instantanée (nom ou code `XXX`), filtre opérateur (`Tous` / `Orange Money` / `MTN MoMo`), tri (`Montant FCFA` / `Nb transactions`), sélecteur `Top 10 / 20 / 50 / 100`, bouton `Exporter CSV`.
   - **Vue Desktop** : tableau riche avec médaille/rang `#1..N`, nom client + badge code `#147` + indicateur `2 libellés fusionnés` au survol/clic, montant total FCFA, nombre de paiements, part `%`, barre de mix Orange/MTN, dernier paiement.
   - **Vue Mobile (< 768px)** : cartes empilées ergonomiques sans défilement horizontal forcé, sélecteur de période tactile adapté aux petits écrans.
   - **Tiroir latéral (Drawer) de détail client** au clic sur une ligne : preuve visuelle immédiate de la fusion `CLIENT_NAME` + `XXX - CLIENT_NAME` (montant apporté par chaque libellé brut), historique journalier du client et dernières transactions.

---

## 6. Livrables, Tests et Déploiement Autonome

- **Tests unitaires (`Vitest`)** :
  - `tests/unit/csvParser.test.ts` : BOM UTF-8, séparateur `;`, guillemets échappés `""`, messages d'erreur multilignes contenant `;` et `\n`.
  - `tests/unit/clientNormalizer.test.ts` : fusion `CLIENT_NAME` + `XXX - CLIENT_NAME`, préservation de `GUY-SAT`, `PRO-TECH`, `GRACE-change  TV`, `PRO-SERVICE INTL MANAGEMENT`, insensibilité à la casse/espaces.
  - `tests/unit/periodResolver.test.ts` : `today`, `yesterday`, exclusion stricte du jour en cours sur `last_week` (`J-7..J-1`) et `last_28_days` (`J-28..J-1`), passage de mois/année, validation `custom` et rejet des dates invalides (`startDate > endDate`).
  - `tests/unit/analyticsEngine.test.ts` : exclusion des statuts non-`Success`, agrégation multi-libellés, tri montant vs transactions, filtre wallet, pagination et totaux exacts.
- **Collection Postman** :
  - `postman/OlbizTech_TopClients.postman_collection.json` (format v2.1) couvrant `/api/health`, les 5 modes de période sur `/api/top-clients`, recherche/tri/pagination, `/api/clients/:clientKey`, export CSV, et cas d'erreur `400`, avec scripts de tests Postman intégrés.
- **Déploiement autonome** :
  - Scripts `npm run dev`, `npm run build`, `npm start` (`node .output/server/index.mjs`), `npm test`.
  - `Dockerfile` + `docker-compose.yml` optionnels.
  - `README.md` complet en français détaillant l'installation et l'exécution pas-à-pas sous **Debian / Ubuntu / Linux Mint** et sous **Windows (PowerShell / CMD)**, la documentation de l'API, les choix d'architecture et l'import de la collection Postman.

---

## 7. Ce qui est laissé à l'appréciation de l'implémenteur (Builder's Calls)

- Palette exacte des nuances neutres/accents Tailwind (dans le respect d'un design financier sobre à fort contraste WCAG AA).
- Structure interne des fichiers de composants Vue sous `app/components/` (découpage modulaire propre).
- Format exact de sérialisation du fichier de cache `.cache/` (tant qu'il s'invalide automatiquement sur `mtime` + `size` du CSV).
