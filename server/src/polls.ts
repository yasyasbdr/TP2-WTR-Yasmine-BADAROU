import type { Participant, Poll, Vote } from "./types.js";
import type { PollView, Result } from "./events.js";
import { isRoom } from "./rooms.js";
import { readField, readText } from "./read.js";

const polls: Poll[] = [];
const votes: Vote[] = [];
const endTimes = new Map<Poll["id"], number>();

// Le dernier sondage de la salle, même clos, pour garder les résultats finaux affichés
export function lastPoll(room: string) {
  return polls.findLast((p) => p.room === room);
}

export function openPollOf(room: string) {
  return polls.find((p) => p.room === room && p.open);
}

export function choiceOf(poll: Poll, pseudo: Participant["pseudo"]) {
  return votes.find((v) => v.pollId === poll.id && v.pseudo === pseudo)?.choice ?? null;
}

export function countVotes(poll: Poll): Result[] {
  return poll.choices.map((choice) => ({
    choice,
    count: votes.filter((v) => v.pollId === poll.id && v.choice === choice).length,
  }));
}

export function viewOf(poll: Poll): PollView {
  const end = endTimes.get(poll.id);
  const remainingMs = poll.open && end !== undefined ? Math.max(0, end - Date.now()) : null;
  return { poll, results: countVotes(poll), remainingMs };
}

type Refusal = { ok: false; reason: string };

function refuse(reason: string): Refusal {
  return { ok: false, reason };
}

export function createPoll(data: unknown): { ok: true; poll: Poll; seconds: number | null } | Refusal {
  const room = readField(data, "room");
  const question = readText(data, "question");
  const sentChoices = readField(data, "choices");
  const seconds = readField(data, "seconds") ?? null;

  if (!isRoom(room)) return refuse("Cette salle n'existe pas");
  if (!question) return refuse("Il manque la question");
  if (question.length > 200) return refuse("La question est trop longue (200 caractères maximum)");

  if (!Array.isArray(sentChoices) || sentChoices.length < 2 || sentChoices.length > 4) {
    return refuse("Il faut entre 2 et 4 choix");
  }
  const choices = sentChoices.map((c: unknown) => (typeof c === "string" ? c.trim() : ""));
  if (choices.some((c) => !c || c.length > 100)) return refuse("Chaque choix doit faire entre 1 et 100 caractères");
  if (new Set(choices).size !== choices.length) return refuse("Deux choix sont identiques");

  if (seconds !== null && (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 5 || seconds > 3600)) {
    return refuse("La durée doit être un nombre entier entre 5 et 3600 secondes");
  }
  if (openPollOf(room)) return refuse("Un sondage est déjà ouvert dans cette salle");

  const poll: Poll = { id: polls.length + 1, room, question, choices, open: true };
  polls.push(poll);
  if (seconds !== null) endTimes.set(poll.id, Date.now() + seconds * 1000);
  return { ok: true, poll, seconds };
}

export function castVote(participant: Participant, data: unknown): { ok: true; poll: Poll } | Refusal {
  const poll = polls.find((p) => p.id === readField(data, "pollId"));
  const choice = readField(data, "choice");

  if (!poll) return refuse("Ce sondage n'existe pas");
  if (participant.room !== poll.room) return refuse("Vous n'êtes pas dans la salle de ce sondage");
  if (!poll.open) return refuse("Ce sondage est clos");
  if (typeof choice !== "string" || !poll.choices.includes(choice)) return refuse("Ce choix n'existe pas");
  if (choiceOf(poll, participant.pseudo) !== null) return refuse("Vous avez déjà voté");

  votes.push({ pollId: poll.id, pseudo: participant.pseudo, choice });
  return { ok: true, poll };
}
