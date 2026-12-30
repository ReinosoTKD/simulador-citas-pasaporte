const form = document.querySelector("#booking-form");
const submitButton = document.querySelector("#submit-button");
const message = document.querySelector("#form-message");
const activityList = document.querySelector("#activity-list");
const provinceList = [...document.querySelector("#province").options].map((option) => option.value).filter(Boolean);
const staticMode = location.hostname.endsWith(".github.io");
const slotLimit = 8;
const botCount = 20;
let currentRound = null;
let completed = false;
let browserRound;

function createBrowserRound() {
  return {
    id: Math.random().toString(36).slice(2, 10),
    reservations: [],
    documents: new Set(),
    activity: [],
    timers: []
  };
}

function addBrowserActivity(participant, result) {
  browserRound.activity.push({ participant, result, time: new Date().toISOString() });
  if (browserRound.activity.length > 60) browserRound.activity.shift();
}

function browserStatus() {
  return {
    roundId: browserRound.id,
    capacity: slotLimit,
    reserved: browserRound.reservations.length,
    available: slotLimit - browserRound.reservations.length,
    reservations: browserRound.reservations,
    activity: browserRound.activity.slice(-12).reverse()
  };
}

function makeBrowserReservation(data, participant) {
  if (browserRound.documents.has(data.document)) {
    return { status: 409, body: { error: "Este documento ya tiene una reserva en esta ronda." } };
  }
  if (browserRound.reservations.length >= slotLimit) {
    addBrowserActivity(participant, "Sin cupos");
    return { status: 409, body: { error: "La ronda ya no tiene cupos disponibles." } };
  }

  browserRound.documents.add(data.document);
  const ticket = `TL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  browserRound.reservations.push({
    ticket,
    participant,
    time: new Date().toISOString()
  });
  addBrowserActivity(participant, "Cita confirmada");
  return {
    status: 201,
    body: {
      message: "¡Cita confirmada! Guarda tu código de prueba.",
      ticket,
      province: data.province
    }
  };
}

function scheduleBrowserBots() {
  for (let index = 1; index <= botCount; index += 1) {
    const delay = 1_500 + Math.floor(Math.random() * 33_500);
    browserRound.timers.push(setTimeout(() => {
      const participant = `Bot ${String(index).padStart(2, "0")}`;
      if (browserRound.reservations.length >= slotLimit) {
        addBrowserActivity(participant, "Llegó tarde");
      } else {
        makeBrowserReservation({
          document: `TEST-BOT${String(index).padStart(2, "0")}`,
          province: provinceList[index % provinceList.length]
        }, participant);
      }
    }, delay));
  }
}

function resetBrowserRound() {
  if (browserRound) browserRound.timers.forEach(clearTimeout);
  browserRound = createBrowserRound();
  addBrowserActivity("Sistema", "Nueva ronda");
  scheduleBrowserBots();
  return browserStatus();
}

function apiFetch(url, options = {}) {
  if (!staticMode) return fetch(url, options);

  let result;
  if (url.endsWith("/api/status") && options.method !== "POST") {
    result = { status: 200, body: browserStatus() };
  } else if (url.endsWith("/api/reset") && options.method === "POST") {
    result = { status: 200, body: resetBrowserRound() };
  } else if (url.endsWith("/api/reservations") && options.method === "POST") {
    result = makeBrowserReservation(JSON.parse(options.body), "Participante");
  } else {
    result = { status: 404, body: { error: "Ruta no encontrada." } };
  }
  return Promise.resolve({
    ok: result.status >= 200 && result.status < 300,
    status: result.status,
    json: async () => result.body
  });
}

function renderStatus(status) {
  currentRound = status.roundId;
  document.querySelector("#available-count").textContent = status.available;
  document.querySelector("#capacity-count").textContent = status.capacity;
  document.querySelector("#reserved-label").textContent = `${status.reserved} ${status.reserved === 1 ? "reservado" : "reservados"}`;
  const progress = document.querySelector("#progress-fill");
  progress.style.width = `${status.reserved / status.capacity * 100}%`;
  progress.parentElement.setAttribute("aria-valuemax", status.capacity);
  progress.parentElement.setAttribute("aria-valuenow", status.reserved);

  if (status.activity.length === 0) {
    activityList.innerHTML = '<li class="empty-feed">Aún no hay actividad. ¡Puedes ser el primero!</li>';
    return;
  }
  activityList.innerHTML = status.activity.map((item) => {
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

async function refreshStatus() {
  try {
    const response = await apiFetch("/api/status", { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo consultar la ronda.");
    const status = await response.json();
    if (currentRound && currentRound !== status.roundId) {
      completed = false;
      submitButton.disabled = false;
      submitButton.querySelector("span").textContent = "Solicitar cita";
      message.className = "form-message";
      message.textContent = "Comenzó una nueva ronda. Puedes volver a participar.";
    }
    renderStatus(status);
    if (status.available === 0) {
      submitButton.disabled = true;
      submitButton.querySelector("span").textContent = "Ronda completa";
    } else if (!completed) {
      submitButton.disabled = false;
      submitButton.querySelector("span").textContent = "Solicitar cita";
    }
  } catch {
    message.className = "form-message";
    message.textContent = "No hay conexión con el simulador. Comprueba que el servidor siga activo.";
  }
}

form.addEventListener("submit", async (event) => {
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

  submitButton.disabled = true;
  submitButton.querySelector("span").textContent = "Enviando…";
  message.className = "form-message";
  message.textContent = "";
  try {
    const response = await apiFetch("/api/reservations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fullName, document: documentId, province })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "No se pudo completar la reserva.");
    completed = true;
    message.className = "form-message success";
    message.textContent = `${result.message} Código: ${result.ticket}. Provincia: ${result.province}.`;
    submitButton.querySelector("span").textContent = "Turno confirmado";
    form.reset();
    await refreshStatus();
  } catch (error) {
    message.className = "form-message";
    message.textContent = error.message;
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Intentar de nuevo";
    await refreshStatus();
  }
});

document.querySelector("#reset-round").addEventListener("click", async () => {
  try {
    const response = await apiFetch("/api/reset", { method: "POST" });
    if (!response.ok) throw new Error("No se pudo reiniciar la ronda.");
    const status = await response.json();
    completed = false;
    form.reset();
    message.className = "form-message";
    message.textContent = "";
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Solicitar cita";
    renderStatus(status);
  } catch (error) {
    message.className = "form-message";
    message.textContent = error.message;
  }
});

if (staticMode) resetBrowserRound();
refreshStatus();
setInterval(refreshStatus, 1200);
