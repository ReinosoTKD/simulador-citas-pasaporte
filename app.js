const form = document.querySelector("#booking-form");
const submitButton = document.querySelector("#submit-button");
const message = document.querySelector("#form-message");
const activityList = document.querySelector("#activity-list");
const provinceList = [...document.querySelector("#province").options].map((option) => option.value).filter(Boolean);
const slotLimit = 8;
const botCount = 20;
let completed = false;
let round;

function createRound() {
  return {
    reservations: [],
    documents: new Set(),
    activity: [],
    timers: []
  };
}

function addActivity(participant, result) {
  round.activity.push({ participant, result, time: new Date().toISOString() });
  if (round.activity.length > 60) round.activity.shift();
}

function reserve(documentId, province, participant) {
  if (round.documents.has(documentId)) {
    addActivity(participant, "Documento repetido");
    return { error: "Este documento ya tiene una reserva en esta ronda." };
  }
  if (round.reservations.length >= slotLimit) {
    addActivity(participant, "Sin cupos");
    return { error: "La ronda ya no tiene cupos disponibles." };
  }

  round.documents.add(documentId);
  const ticket = `TL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  round.reservations.push({ participant, ticket, time: new Date().toISOString() });
  addActivity(participant, "Cita confirmada");
  return { ticket, province };
}

function scheduleBots() {
  for (let index = 1; index <= botCount; index += 1) {
    const delay = 1_500 + Math.floor(Math.random() * 33_500);
    round.timers.push(setTimeout(() => {
      const participant = `Bot ${String(index).padStart(2, "0")}`;
      if (round.reservations.length >= slotLimit) {
        addActivity(participant, "Llegó tarde");
      } else {
        reserve(
          `TEST-BOT${String(index).padStart(2, "0")}`,
          provinceList[index % provinceList.length],
          participant
        );
      }
    }, delay));
  }
}

function renderStatus() {
  const reserved = round.reservations.length;
  const available = slotLimit - reserved;
  document.querySelector("#available-count").textContent = available;
  document.querySelector("#capacity-count").textContent = slotLimit;
  document.querySelector("#reserved-label").textContent = `${reserved} ${reserved === 1 ? "reservado" : "reservados"}`;

  const progress = document.querySelector("#progress-fill");
  progress.style.width = `${reserved / slotLimit * 100}%`;
  progress.parentElement.setAttribute("aria-valuemax", slotLimit);
  progress.parentElement.setAttribute("aria-valuenow", reserved);

  if (available === 0) {
    submitButton.disabled = true;
    submitButton.querySelector("span").textContent = "Ronda completa";
  } else if (completed) {
    submitButton.disabled = true;
    submitButton.querySelector("span").textContent = "Turno confirmado";
  } else {
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Solicitar cita";
  }

  if (round.activity.length === 0) {
    activityList.innerHTML = '<li class="empty-feed">Aún no hay actividad. ¡Puedes ser el primero!</li>';
    return;
  }
  activityList.innerHTML = round.activity.slice(-12).reverse().map((item) => {
    const resultClass = item.result === "Cita confirmada" ? "success" : "";
    const time = new Date(item.time).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    return `<li><span>${escapeHtml(item.participant)} <span class="feed-result ${resultClass}">${escapeHtml(item.result)}</span></span><time>${time}</time></li>`;
  }).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function startRound() {
  if (round) round.timers.forEach(clearTimeout);
  round = createRound();
  completed = false;
  addActivity("Sistema", "Nueva ronda");
  scheduleBots();
  renderStatus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!form.reportValidity() || completed) return;

  const fullName = form.elements.fullName.value.trim();
  const documentId = form.elements.document.value.trim().toUpperCase();
  const province = form.elements.province.value;
  if (fullName.split(/\s+/).length < 2) {
    message.className = "form-message";
    message.textContent = "Ingresa al menos dos palabras en nombres y apellidos.";
    return;
  }
  if (!/^TEST-[A-Z0-9]{4,10}$/.test(documentId)) {
    message.className = "form-message";
    message.textContent = "Usa un documento ficticio: TEST- seguido de 4 a 10 letras o números.";
    return;
  }
  if (!provinceList.includes(province)) {
    message.className = "form-message";
    message.textContent = "Selecciona una provincia válida.";
    return;
  }

  const result = reserve(documentId, province, "Participante");
  if (result.error) {
    message.className = "form-message";
    message.textContent = result.error;
  } else {
    completed = true;
    message.className = "form-message success";
    message.textContent = `¡Cita confirmada! Guarda tu código de prueba. Código: ${result.ticket}. Provincia: ${result.province}.`;
    form.reset();
  }
  renderStatus();
});

document.querySelector("#reset-round").addEventListener("click", () => {
  form.reset();
  message.className = "form-message";
  message.textContent = "";
  startRound();
});

startRound();
setInterval(renderStatus, 1200);
