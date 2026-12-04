let socket = null;
let allRooms = [];
let myRoom = sessionStorage.getItem("room");
let current = null; // { poll, results, myChoice, endsAt }

// Cet identifiant prouve au serveur que c'est bien le même onglet qui revient
if (!sessionStorage.getItem("session")) {
  sessionStorage.setItem("session", crypto.getRandomValues(new Uint32Array(4)).join("-"));
}

function connect(pseudo) {
  socket?.disconnect();
  socket = io(SERVER_URL, {
    transports: ["websocket"],
    auth: { pseudo, session: sessionStorage.getItem("session") },
    reconnectionDelayMax: 3000,
  });

  socket.on("connect", () => {
    sessionStorage.setItem("pseudo", pseudo);
    $("my-pseudo").textContent = pseudo;
    $("status").textContent = "connecté";
    showNotice($("login-notice"), "");
    $("login").hidden = true;
    $("me").hidden = false;
    $("lounge").hidden = false;

    // Après une coupure ou un rechargement, on retourne tout seul dans sa salle
    if (myRoom) joinRoom(myRoom);
  });

  socket.on("connect_error", (err) => {
    // active reste vrai quand c'est le réseau : socket.io réessaie tout seul
    if (socket.active) {
      $("status").textContent = "reconnexion en cours...";
      showNotice($("login-notice"), "Serveur injoignable, nouvel essai en cours...", true);
      return;
    }
    backToLogin(err.message);
  });

  socket.on("disconnect", (reason) => {
    $("status").textContent = "connexion perdue, reconnexion en cours...";
    renderRooms();
    renderPoll();
    if (reason === "io server disconnect") backToLogin("Vous vous êtes connecté dans un autre onglet");
  });

  socket.on("rooms:list", (rooms) => {
    allRooms = rooms;
    renderRooms();
  });

  socket.on("room:members", ({ room, members }) => {
    if (room !== myRoom) return;
    $("count").textContent = members.length;
    $("members").replaceChildren();
    for (const name of members) add($("members"), "li", name === pseudo ? `${name} (vous)` : name);
  });

  socket.on("poll:current", (view) => setPoll(view, view?.myChoice));
  socket.on("poll:opened", (view) => {
    showNotice($("vote-notice"), "");
    setPoll(view);
  });
  socket.on("poll:closed", (view) => setPoll(view, current?.myChoice));

  socket.on("poll:results", ({ pollId, results }) => {
    if (current?.poll.id !== pollId) return;
    current.results = results;
    renderPoll();
  });

  socket.on("message:private", (text) => {
    $("messages-card").hidden = false;
    const line = add($("messages"), "li", `${new Date().toLocaleTimeString()} : ${text}`);
    $("messages").prepend(line);
  });
}

function backToLogin(reason = "") {
  $("login").hidden = false;
  $("me").hidden = true;
  $("lounge").hidden = true;
  showNotice($("login-notice"), reason, true);
}

function joinRoom(room) {
  socket.emit("room:join", room, (reply) => {
    showNotice($("room-notice"), reply.ok ? "" : reply.reason, true);
    if (!reply.ok) return;
    if (room !== myRoom) showNotice($("vote-notice"), "");
    setRoom(room);
  });
}

function setRoom(room) {
  myRoom = room;
  if (room) sessionStorage.setItem("room", room);
  else sessionStorage.removeItem("room");
  $("room").hidden = !room;
  $("room-name").textContent = room ?? "";
  renderRooms();
}

function renderRooms() {
  $("rooms").replaceChildren();
  for (const room of allRooms) {
    const button = add($("rooms"), "button", room, room === myRoom ? "" : "light");
    button.disabled = room === myRoom || !socket.connected;
    button.onclick = () => joinRoom(room);
  }
}

function setPoll(view, myChoice = null) {
  current = view && {
    ...view,
    myChoice,
    endsAt: view.remainingMs === null ? null : Date.now() + view.remainingMs,
  };
  renderPoll();
}

function renderPoll() {
  $("no-poll").hidden = current !== null;
  $("poll").hidden = current === null;
  if (!current) return;

  const { poll, results, myChoice } = current;
  $("question").textContent = poll.question;
  $("poll-state").textContent = poll.open ? "Sondage ouvert" : "Sondage clos, résultats finaux";

  $("choices").replaceChildren();
  if (poll.open) {
    for (const choice of poll.choices) {
      const button = add($("choices"), "button", choice, choice === myChoice ? "" : "light");
      button.disabled = myChoice !== null || !socket.connected;
      button.onclick = () => vote(choice);
    }
  }
  showResults($("results"), results, myChoice);
  renderTimer();
}

function vote(choice) {
  const voted = current;
  socket.emit("vote", { pollId: voted.poll.id, choice }, (reply) => {
    showNotice($("vote-notice"), reply.ok ? "Vote accepté" : `Vote refusé : ${reply.reason}`, !reply.ok);
    if (reply.ok && current?.poll.id === voted.poll.id) current.myChoice = choice;
    renderPoll();
  });
}

function renderTimer() {
  const running = current?.poll.open && current.endsAt !== null;
  $("timer").textContent = running ? `Temps restant : ${secondsLeft(current.endsAt)}` : "";
}
setInterval(renderTimer, 250);

$("login").addEventListener("submit", (e) => {
  e.preventDefault();
  connect($("pseudo").value.trim());
});

$("leave").onclick = () => {
  if (!socket.connected) return;
  socket.emit("room:leave", () => {
    setRoom(null);
    setPoll(null);
  });
};

$("logout").onclick = () => {
  socket.disconnect();
  sessionStorage.removeItem("pseudo");
  setRoom(null);
  setPoll(null);
  $("messages").replaceChildren();
  $("messages-card").hidden = true;
  backToLogin();
};

const savedPseudo = sessionStorage.getItem("pseudo");
if (savedPseudo) {
  $("pseudo").value = savedPseudo;
  connect(savedPseudo);
}
