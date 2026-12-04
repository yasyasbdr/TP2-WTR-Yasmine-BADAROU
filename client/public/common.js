// Le serveur tourne sur la même machine, port 3001 (marche aussi depuis un téléphone du réseau)
const SERVER_URL = `http://${location.hostname}:3001`;

const $ = (id) => document.getElementById(id);

// textContent partout : un pseudo ou une question ne peut pas injecter de HTML
function add(parent, tag, text = "", className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  parent.append(element);
  return element;
}

function showNotice(element, text, isError = false) {
  element.textContent = text;
  element.className = isError ? "notice error" : "notice success";
}

function showResults(list, results, myChoice = null) {
  list.replaceChildren();
  const total = results.reduce((sum, r) => sum + r.count, 0);

  for (const { choice, count } of results) {
    const percent = total ? Math.round((count / total) * 100) : 0;
    const line = add(list, "li", "", choice === myChoice ? "mine" : "");
    const label = add(line, "div", "", "label");
    add(label, "span", choice === myChoice ? `${choice} (votre vote)` : choice);
    add(label, "span", `${count} vote${count > 1 ? "s" : ""}, ${percent} %`);
    add(add(line, "div", "", "bar"), "div").style.width = `${percent}%`;
  }
}

function secondsLeft(endsAt) {
  const total = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
