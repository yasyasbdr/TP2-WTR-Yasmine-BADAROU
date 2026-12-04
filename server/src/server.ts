import express from "express";
import { Server, type Socket } from "socket.io";
import type { Participant } from "./types.js";
import type { Ack, FromParticipant, Reply, ToParticipant } from "./events.js";
import { connected, isRoom, membersOf, rooms } from "./rooms.js";
import { readText } from "./read.js";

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

// Un client bricolé peut oublier le callback, ça ne doit pas faire tomber le serveur
function answer(ack: Ack, reply: Reply) {
  if (typeof ack === "function") ack(reply);
}

// Participants

function sendMembers(room: string) {
  io.to(room).emit("room:members", { room, members: membersOf(room) });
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
  });

  socket.on("room:leave", (ack) => {
    leaveRoom(socket, participant);
    answer(ack, { ok: true });
  });

  socket.on("disconnect", () => {
    if (connected.get(pseudo)?.socketId !== socket.id) return;
    connected.delete(pseudo);
    leaveRoom(socket, participant);
  });
});
