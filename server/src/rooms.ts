import type { Participant } from "./types.js";

export const rooms = ["Naruto", "Tokyo Revenger", "HunterxHunter", "Violet Evergarden"];

export function isRoom(value: unknown): value is string {
  return typeof value === "string" && rooms.includes(value);
}

type Connected = { participant: Participant; socketId: string; session: string };

// Les participants connectés en ce moment, rangés par pseudo
export const connected = new Map<Participant["pseudo"], Connected>();

export function membersOf(room: string) {
  return [...connected.values()].filter((c) => c.participant.room === room).map((c) => c.participant.pseudo);
}
