# TP noté 2 - Web Temps Réel - Yasmine BADAROU

Lien de mon dépôt Git : https://github.com/yasyasbdr/TP2-WTR-Yasmine-BADAROU

Ce projet est un outil de sondages en direct pour un salon de conférences. Dans chaque salle, un animateur pose une question à choix, les participants présents votent depuis leur téléphone et tout le monde voit les résultats évoluer sans recharger la page.

## Comment lancer mon projet

```bash
docker compose up --build -d
```

| Adresse | Rôle |
|---|---|
| http://localhost:3000 | Page des participants |
| http://localhost:3000/admin | Page de l'animateur |
| http://localhost:3001 | Serveur socket.io |

**Token de test de l'animateur : `animateur-2026`**

Aucun fichier `.env` n'est nécessaire : le token de test est utilisé par défaut. Pour en choisir un autre, il suffit de copier `.env.example` en `.env`, de modifier `ADMIN_TOKEN` et de relancer la commande.

Pour arrêter le projet : `docker compose down`.

Pour lancer le projet sans Docker, dans deux terminaux (Git Bash, macOS ou Linux) :

```bash
cd server && npm install && ADMIN_TOKEN=animateur-2026 npm run dev
cd client && npm install && npm start
```

Le typage se vérifie avec `npm run check` dans le dossier `server`.

## Organisation du projet

Le client et le serveur sont deux applications séparées, chacune avec son `package.json`, son `Dockerfile` et son propre serveur.

| Fichier | Contenu |
|---|---|
| `server/src/types.ts` | Les trois types fournis par le sujet |
| `server/src/events.ts` | Le type de chaque événement socket.io |
| `server/src/rooms.ts` | Les salles et les participants connectés |
| `server/src/polls.ts` | Les sondages, les votes et leurs règles |
| `server/src/read.ts` | La lecture des données envoyées par le navigateur |
| `server/src/server.ts` | Express, les middlewares et les événements |
| `client/server.js` | Le serveur Express qui envoie les pages |
| `client/public` | Les deux pages, en HTML et JavaScript simple |

Technologies : Node.js 22, Express 5, TypeScript et socket.io 4. Les données restent en mémoire.

## Connexion

Tout passe par socket.io, avec `transports: ["websocket"]` des deux côtés. Par défaut, socket.io commence en long polling, ce que le sujet interdit.

| Namespace | Pour qui | Données dans `auth` | Raisons de refus, reçues dans `connect_error` |
|---|---|---|---|
| `/` | Participants | `{ pseudo: string, session: string }` | Pseudo absent, vide, trop long ou déjà pris |
| `/admin` | Animateur | `{ token: string }` | Token absent ou incorrect |

`session` est un identifiant tiré au hasard par l'onglet. Il permet de reprendre son pseudo après une coupure, même si le serveur croit encore l'ancienne connexion active. Un autre navigateur n'a pas cet identifiant, son pseudo est donc refusé.

## Événements socket.io

Les événements envoyés par le client reçoivent une réponse directe (ack) :

```ts
type Reply = { ok: true } | { ok: false; reason: string };
```

Les sondages sont envoyés sous cette forme :

```ts
type Result = { choice: string; count: number };
type PollView = { poll: Poll; results: Result[]; remainingMs: number | null };
```

`remainingMs` est le temps restant en millisecondes, ou `null` si le sondage n'a pas de durée ou s'il est clos.

### Du participant vers le serveur (namespace `/`)

| Nom | Sens | Données | Réponse |
|---|---|---|---|
| `room:join` | Rejoindre une salle, en quittant la précédente | `room: string` | `Reply`, refus si la salle n'existe pas |
| `room:leave` | Quitter sa salle | aucune | `Reply` |
| `vote` | Voter | `{ pollId: number, choice: string }` | `Reply`, refus si le sondage est inconnu ou clos, le choix inconnu, le participant hors de la salle ou le vote déjà fait |

### Du serveur vers le participant (namespace `/`)

| Nom | Sens | Données | Qui le reçoit |
|---|---|---|---|
| `rooms:list` | Les salles du salon | `string[]` | Le participant qui se connecte |
| `room:members` | Les présents de la salle | `{ room: string, members: string[] }` | La salle |
| `poll:current` | Le dernier sondage de la salle, avec son propre vote | `PollView & { myChoice: string \| null }`, ou `null` | Le participant qui arrive |
| `poll:opened` | Un sondage vient d'ouvrir | `PollView` | La salle |
| `poll:results` | Un vote vient d'être accepté | `{ pollId: number, results: Result[] }` | La salle |
| `poll:closed` | Le sondage est clos, avec les résultats finaux | `PollView` | La salle |
| `message:private` | Un message de l'animateur | `text: string` | Un seul participant |

### De l'animateur vers le serveur (namespace `/admin`)

| Nom | Sens | Données | Réponse |
|---|---|---|---|
| `poll:open` | Ouvrir un sondage | `{ room: string, question: string, choices: string[], seconds: number \| null }` | `Reply`, refus si le sondage est invalide ou si un autre est déjà ouvert dans la salle |
| `poll:close` | Clore le sondage ouvert d'une salle | `room: string` | `Reply`, refus si aucun sondage n'est ouvert |
| `message:send` | Écrire à un participant présent dans une salle | `{ room: string, pseudo: string, text: string }` | `Reply`, refus si le participant n'est plus dans la salle ou si le message est vide ou trop long |

### Du serveur vers l'animateur (namespace `/admin`)

| Nom | Sens | Données | Qui le reçoit |
|---|---|---|---|
| `rooms:overview` | L'état de toutes les salles, renvoyé à chaque changement | `{ room: string, members: string[], voted: number \| null, current: PollView \| null }[]` | Les animateurs connectés |

`voted` est le nombre de présents qui ont déjà voté, ou `null` si aucun sondage n'est ouvert dans la salle.

## Exigences et bonus

| Exigence | État |
|---|---|
| F1 - Pseudo contrôlé à la connexion, raison du refus affichée | Terminé |
| F2 - Au moins 3 salles, une seule à la fois | Terminé (4 salles) |
| F3 - Liste des présents à jour | Terminé |
| F4 - Espace animateur protégé par un token | Terminé |
| F5 - Ouverture d'un sondage, confirmée ou refusée avec la raison | Terminé |
| F6 - Clôture et résultats finaux | Terminé |
| F7 - Sondage reçu à l'ouverture et à l'arrivée dans la salle | Terminé |
| F8 - Réponse directe à chaque vote | Terminé |
| F9 - Résultats en direct dans la salle et chez l'animateur uniquement | Terminé |
| F10 - Un seul vote par pseudo et par sondage | Terminé |
| B1 - Retour automatique dans la salle après une coupure | Terminé |
| B2 - Durée du sondage et temps restant | Terminé |
| B3 - Présents et votants par salle, en direct | Terminé |
| B4 - Message à un seul participant | Terminé |

Toutes les exigences et tous les bonus sont terminés.

Pour tester B1 : voter, puis passer l'onglet Réseau des DevTools en « Hors connexion » une vingtaine de secondes, et revenir en ligne. On peut aussi taper `socket.io.engine.close()` dans la console.

## Limites

Les données étant en mémoire, les sondages et les votes sont perdus si le serveur redémarre.

Le vote est lié au pseudo, comme demandé : une personne qui revient avec un autre pseudo peut voter à nouveau.
