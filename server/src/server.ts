import express from "express";
import { Server, type Namespace, type Socket } from "socket.io";
import type { Participant, Poll } from "./types.js";
import type { Ack, FromAdmin, FromParticipant, Reply, RoomOverview, ToAdmin, ToParticipant } from "./events.js";
import { connected, isRoom, membersOf, rooms } from "./rooms.js";
import { castVote, choiceOf, countVotes, createPoll, lastPoll, openPollOf, viewOf } from "./polls.js";
import { readField, readText } from "./read.js";

// Sans token configuré, n'importe qui pourrait entrer : on préfère ne pas démarrer
const ADMIN_TOKEN = process.env.ADMIN_TOKEN;
if (!ADMIN_TOKEN) throw new Error("La variable ADMIN_TOKEN est obligatoire");

const app = express();

app.get("/", (_req, res) => {
  res.json({ message: "Serveur de sondages en ligne" });
});

const PORT = Number(process.env.PORT) || 3001;
const server = app.listen(PORT, () => console.log(`http://localhost:${PORT}`));

// WebSocket uniquement : par défaut socket.io commence en long polling
const io = new Server<FromParticipant, ToParticipant>(server, {
  cors: { origin: "*" },
  transports: ["websocket"],
  pingInterval: 10000,
  pingTimeout: 5000,
});
const admin: Namespace<FromAdmin, ToAdmin> = io.of("/admin");

// Un client bricolé peut oublier le callback, ça ne doit pas faire tomber le serveur
function answer(ack: Ack, reply: Reply) {
  if (typeof ack === "function") ack(reply);
}

function overview(): RoomOverview[] {
  return rooms.map((room) => {
    const members = membersOf(room);
    const poll = lastPoll(room);
    return {
      room,
      members,
      voted: poll?.open ? members.filter((pseudo) => choiceOf(poll, pseudo) !== null).length : null,
      current: poll ? viewOf(poll) : null,
    };
  });
}

function refreshAdmin() {
  admin.emit("rooms:overview", overview());
}

// Participants

function sendMembers(room: string) {
  io.to(room).emit("room:members", { room, members: membersOf(room) });
  refreshAdmin();
}

function sendCurrentPoll(socket: Socket<FromParticipant, ToParticipant>, room: string, pseudo: string) {
  const poll = lastPoll(room);
  socket.emit("poll:current", poll ? { ...viewOf(poll), myChoice: choiceOf(poll, pseudo) } : null);
}

function leaveRoom(socket: Socket, participant: Participant) {
  const room = participant.room;
  if (!room) return;
  void socket.leave(room);
  participant.room = null;
  sendMembers(room);
}

io.use((socket, next) => {
  const pseudo = readText(socket.handshake.auth, "pseudo");
  const session = readText(socket.handshake.auth, "session");

  if (!pseudo) return next(new Error("Le pseudo est obligatoire"));
  if (pseudo.length > 30) return next(new Error("Le pseudo est trop long (30 caractères maximum)"));

  // La même session qui revient après une coupure peut reprendre son pseudo
  const owner = connected.get(pseudo);
  if (owner && (!session || owner.session !== session)) {
    return next(new Error(`Le pseudo « ${pseudo} » est déjà pris`));
  }
  next();
});

io.on("connection", (socket) => {
  const pseudo = readText(socket.handshake.auth, "pseudo");
  const session = readText(socket.handshake.auth, "session");

  // L'ancienne connexion est peut-être morte sans que le serveur l'ait encore vu
  const old = connected.get(pseudo);
  if (old) io.sockets.sockets.get(old.socketId)?.disconnect(true);

  const participant: Participant = { pseudo, room: null };
  connected.set(pseudo, { participant, socketId: socket.id, session });
  socket.emit("rooms:list", rooms);

  socket.on("room:join", (room, ack) => {
    if (!isRoom(room)) return answer(ack, { ok: false, reason: "Cette salle n'existe pas" });

    if (participant.room !== room) leaveRoom(socket, participant);
    void socket.join(room);
    participant.room = room;

    answer(ack, { ok: true });
    sendMembers(room);
    sendCurrentPoll(socket, room, pseudo);
  });

  socket.on("room:leave", (ack) => {
    leaveRoom(socket, participant);
    answer(ack, { ok: true });
  });

  socket.on("vote", (data, ack) => {
    const result = castVote(participant, data);
    if (!result.ok) return answer(ack, result);

    const { poll } = result;
    answer(ack, { ok: true });
    io.to(poll.room).emit("poll:results", { pollId: poll.id, results: countVotes(poll) });
    refreshAdmin();
  });

  socket.on("disconnect", () => {
    if (connected.get(pseudo)?.socketId !== socket.id) return;
    connected.delete(pseudo);
    leaveRoom(socket, participant);
  });
});

// Animateur

const timers = new Map<Poll["id"], NodeJS.Timeout>();

function closePoll(poll: Poll) {
  clearTimeout(timers.get(poll.id));
  timers.delete(poll.id);
  poll.open = false;
  io.to(poll.room).emit("poll:closed", viewOf(poll));
  refreshAdmin();
}

admin.use((socket, next) => {
  const token = readText(socket.handshake.auth, "token");
  if (token !== ADMIN_TOKEN) return next(new Error("Token incorrect, accès refusé"));
  next();
});

admin.on("connection", (socket) => {
  socket.emit("rooms:overview", overview());

  socket.on("poll:open", (data, ack) => {
    const created = createPoll(data);
    if (!created.ok) return answer(ack, created);

    const { poll, seconds } = created;
    if (seconds !== null) timers.set(poll.id, setTimeout(() => closePoll(poll), seconds * 1000));

    answer(ack, { ok: true });
    io.to(poll.room).emit("poll:opened", viewOf(poll));
    refreshAdmin();
  });

  socket.on("poll:close", (room, ack) => {
    const poll = isRoom(room) ? openPollOf(room) : undefined;
    if (!poll) return answer(ack, { ok: false, reason: "Aucun sondage ouvert dans cette salle" });

    closePoll(poll);
    answer(ack, { ok: true });
  });

  socket.on("message:send", (data, ack) => {
    const room = readField(data, "room");
    const text = readText(data, "text");
    const target = connected.get(readText(data, "pseudo"));

    if (!isRoom(room)) return answer(ack, { ok: false, reason: "Cette salle n'existe pas" });
    if (!target || target.participant.room !== room) {
      return answer(ack, { ok: false, reason: "Ce participant n'est plus dans la salle" });
    }
    if (!text || text.length > 300) {
      return answer(ack, { ok: false, reason: "Le message doit faire entre 1 et 300 caractères" });
    }

    io.to(target.socketId).emit("message:private", text);
    answer(ack, { ok: true });
  });
});
