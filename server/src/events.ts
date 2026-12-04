import type { Participant, Poll, Vote } from "./types.js";

export type Result = { choice: Vote["choice"]; count: number };

// remainingMs vaut null quand le sondage n'a pas de durée
export type PollView = { poll: Poll; results: Result[]; remainingMs: number | null };

export type RoomOverview = {
  room: string;
  members: Participant["pseudo"][];
  voted: number | null; // null si aucun sondage n'est ouvert
  current: PollView | null;
};

export type Reply = { ok: true } | { ok: false; reason: string };
export type Ack = (reply: Reply) => void;

// Ce qui vient du navigateur reste unknown tant qu'on ne l'a pas vérifié
export type FromParticipant = {
  "room:join": (room: unknown, ack: Ack) => void;
  "room:leave": (ack: Ack) => void;
  vote: (data: unknown, ack: Ack) => void;
};

export type ToParticipant = {
  "rooms:list": (rooms: string[]) => void;
  "room:members": (data: { room: string; members: Participant["pseudo"][] }) => void;
  "poll:current": (data: (PollView & { myChoice: Vote["choice"] | null }) | null) => void;
  "poll:opened": (view: PollView) => void;
  "poll:results": (data: { pollId: Poll["id"]; results: Result[] }) => void;
  "poll:closed": (view: PollView) => void;
  "message:private": (text: string) => void;
};

export type FromAdmin = {
  "poll:open": (data: unknown, ack: Ack) => void;
  "poll:close": (room: unknown, ack: Ack) => void;
  "message:send": (data: unknown, ack: Ack) => void;
};

export type ToAdmin = {
  "rooms:overview": (rooms: RoomOverview[]) => void;
};
