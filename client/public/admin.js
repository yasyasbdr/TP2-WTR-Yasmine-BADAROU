let adminSocket = null;
let overview = [];
let receivedAt = 0;

function connect(token) {
  adminSocket?.disconnect();
  adminSocket = io(`${SERVER_URL}/admin`, {
    transports: ["websocket"],
    auth: { token },
    reconnectionDelayMax: 3000,
  });

  adminSocket.on("connect", () => {
    sessionStorage.setItem("token", token);
    $("status").textContent = "connecté";
    showNotice($("login-notice"), "");
    showPanel(true);
  });

  adminSocket.on("connect_error", (err) => {
    // active reste vrai quand c'est le réseau : socket.io réessaie tout seul
    if (adminSocket.active) {
      showNotice($("login-notice"), "Serveur injoignable, nouvel essai en cours...", true);
      return;
    }
    sessionStorage.removeItem("token");
    showPanel(false);
    showNotice($("login-notice"), err.message, true);
  });

  adminSocket.on("disconnect", () => {
    $("status").textContent = "connexion perdue, reconnexion en cours...";
  });

  adminSocket.on("rooms:overview", (rooms) => {
    overview = rooms;
    receivedAt = Date.now();
    render();
  });
}

function showPanel(visible) {
  $("login").hidden = visible;
  $("me").hidden = !visible;
  $("panel").hidden = !visible;
}

// Met à jour une liste déroulante sans perdre la sélection
function fillSelect(select, values) {
  const selected = select.value;
  select.replaceChildren();
  for (const value of values) add(select, "option", value).value = value;
  if (values.includes(selected)) select.value = selected;
}

function fillMembers() {
  const room = overview.find((r) => r.room === $("message-room").value);
  fillSelect($("message-pseudo"), room?.members ?? []);
}

function render() {
  const names = overview.map((r) => r.room);
  fillSelect($("poll-room"), names);
  fillSelect($("message-room"), names);
  fillMembers();

  $("rooms").replaceChildren();
  for (const { room, members, voted, current } of overview) {
    const card = add($("rooms"), "section", "", "card");
    add(card, "h2", room);
    add(card, "p", `Présents : ${members.length}${voted === null ? "" : `, dont ${voted} ayant déjà voté`}`);
    if (members.length) add(card, "p", members.join(", "), "muted");

    if (!current) {
      add(card, "p", "Aucun sondage pour le moment.", "muted");
      continue;
    }

    add(card, "p", current.poll.question, "question");
    const state = add(card, "p", current.poll.open ? "Sondage ouvert " : "Sondage clos, résultats finaux", "muted");
    if (current.remainingMs !== null) {
      add(state, "span", "", "timer").dataset.endsAt = receivedAt + current.remainingMs;
    }
    showResults(add(card, "ul", "", "results"), current.results);

    if (current.poll.open) {
      add(card, "button", "Clore le sondage").onclick = () => closePoll(room);
    }
  }
  renderTimers();
}

function closePoll(room) {
  adminSocket.emit("poll:close", room, (reply) => {
    showNotice($("close-notice"), reply.ok ? `Sondage clos dans ${room}` : reply.reason, !reply.ok);
  });
}

function renderTimers() {
  for (const timer of document.querySelectorAll("[data-ends-at]")) {
    timer.textContent = `(temps restant : ${secondsLeft(Number(timer.dataset.endsAt))})`;
  }
}
setInterval(renderTimers, 250);

$("login").addEventListener("submit", (e) => {
  e.preventDefault();
  connect($("token").value.trim());
});

$("logout").onclick = () => {
  adminSocket.disconnect();
  sessionStorage.removeItem("token");
  $("token").value = "";
  showPanel(false);
};

$("message-room").onchange = fillMembers;

$("poll-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const room = $("poll-room").value;
  const inputs = [...document.querySelectorAll(".choice")];
  const poll = {
    room,
    question: $("question").value,
    choices: inputs.map((input) => input.value.trim()).filter((choice) => choice !== ""),
    seconds: $("seconds").value === "" ? null : Number($("seconds").value),
  };

  adminSocket.emit("poll:open", poll, (reply) => {
    showNotice($("poll-notice"), reply.ok ? `Sondage ouvert dans ${room}` : `Refusé : ${reply.reason}`, !reply.ok);
    if (!reply.ok) return;
    for (const input of [$("question"), $("seconds"), ...inputs]) input.value = "";
  });
});

$("message-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const message = { room: $("message-room").value, pseudo: $("message-pseudo").value, text: $("message-text").value };

  adminSocket.emit("message:send", message, (reply) => {
    showNotice($("message-notice"), reply.ok ? `Message envoyé à ${message.pseudo}` : `Refusé : ${reply.reason}`, !reply.ok);
    if (reply.ok) $("message-text").value = "";
  });
});

const savedToken = sessionStorage.getItem("token");
if (savedToken) connect(savedToken);
