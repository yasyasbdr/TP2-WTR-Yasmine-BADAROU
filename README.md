# TP noté 2 - Web Temps Réel - Yasmine BADAROU

Lien de mon dépôt Git : https://github.com/yasyasbdr/TP2-WTR-Yasmine-BADAROU

## Lancement

```bash
docker compose up --build -d
```

- Participants : http://localhost:3000
- Animateur : http://localhost:3000/admin

**Token de test de l'animateur : `animateuradmin`**

Pour utiliser un autre token, copier `.env.example` en `.env` et modifier `ADMIN_TOKEN`.

## Événements socket.io

Les participants utilisent le namespace `/` et se connectent avec `auth: { pseudo, session }`. `session` est un identifiant propre à l'onglet, qui permet de reprendre son pseudo après une coupure. L'animateur utilise le namespace `/admin` avec `auth: { token }`. Un refus de connexion arrive dans `connect_error`, avec la raison.

Types utilisés dans les tableaux :

```ts
type Reply = { ok: true } | { ok: false; reason: string };
type Result = { choice: string; count: number };
type PollView = { poll: Poll; results: Result[]; remainingMs: number | null }; // null : pas de durée, ou sondage clos
```

### Client vers serveur

Le serveur répond à chacun de ces événements par un ack de type `Reply`.

| Namespace | Nom | Sens | Données |
|---|---|---|---|
| `/` | `room:join` | Rejoindre une salle et quitter la précédente | `room: string` |
| `/` | `room:leave` | Quitter sa salle | aucune |
| `/` | `vote` | Voter | `{ pollId: number, choice: string }` |
| `/admin` | `poll:open` | Ouvrir un sondage, avec une durée facultative | `{ room: string, question: string, choices: string[], seconds: number \| null }` |
| `/admin` | `poll:close` | Clore le sondage ouvert d'une salle | `room: string` |
| `/admin` | `message:send` | Écrire à un participant d'une salle | `{ room: string, pseudo: string, text: string }` |

### Serveur vers client

| Nom | Sens | Données | Destinataire |
|---|---|---|---|
| `rooms:list` | Liste des salles | `string[]` | Le participant qui se connecte |
| `room:members` | Liste des présents | `{ room: string, members: string[] }` | La salle |
| `poll:current` | Dernier sondage de la salle et vote déjà fait | `PollView & { myChoice: string \| null }`, ou `null` | Le participant qui arrive dans la salle |
| `poll:opened` | Un sondage vient d'ouvrir | `PollView` | La salle |
| `poll:results` | Résultats après un vote accepté | `{ pollId: number, results: Result[] }` | La salle |
| `poll:closed` | Sondage clos, résultats finaux | `PollView` | La salle |
| `message:private` | Message de l'animateur | `text: string` | Un seul participant |
| `rooms:overview` | État de toutes les salles : présents, nombre de votants et sondage | `{ room: string, members: string[], voted: number \| null, current: PollView \| null }[]` | L'animateur |

## Exigences et bonus

- **Terminés :** F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, B1, B2, B3, B4
- **Non terminés :** aucun
