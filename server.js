const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const PORT = Number(process.env.PORT) || 3000;
const SLOT_LIMIT = 8;
const BOT_COUNT = 20;
const BOT_WAVE_MS = 35_000;
const PUBLIC_DIR = __dirname;
const PROVINCES = [
  "Azuay",
  "Bolívar",
  "Cañar",
  "Carchi",
  "Chimborazo",
  "Cotopaxi",
  "El Oro",
  "Esmeraldas",
  "Galápagos",
  "Guayas",
  "Imbabura",
  "Loja",
  "Los Ríos",
  "Manabí",
  "Morona Santiago",
  "Napo",
  "Orellana",
  "Pastaza",
  "Pichincha",
  "Santa Elena",
  "Santo Domingo de los Tsáchilas",
  "Sucumbíos",
  "Tungurahua",
  "Zamora Chinchipe"
];

function createRound() {
  return {
    id: randomBytes(4).toString("hex"),
    reservations: [],
    documents: new Set(),
    feed: [],
    timers: []
  };
}

function safeStatus(round) {
  return {
    roundId: round.id,
    capacity: SLOT_LIMIT,
    reserved: round.reservations.length,
    available: SLOT_LIMIT - round.reservations.length,
    reservations: round.reservations.map(({ ticket, participant, time }) => ({
      ticket,
      participant,
      time
    })),
    activity: round.feed.slice(-12).reverse()
  };
}

function createServer({ botsEnabled = true } = {}) {
  let round = createRound();

  function recordActivity(participant, result) {
    round.feed.push({
      participant,
      result,
      time: new Date().toISOString()
    });
    if (round.feed.length > 60) round.feed.shift();
  }

  function reserve({ fullName, document, province }, participant = "Participante") {
    if (round.documents.has(document)) {
      return { status: 409, body: { error: "Este documento ya tiene una reserva en esta ronda." } };
    }
    if (round.reservations.length >= SLOT_LIMIT) {
      recordActivity(participant, "Sin cupos");
      return { status: 409, body: { error: "La ronda ya no tiene cupos disponibles." } };
    }

    round.documents.add(document);
    const reservation = {
      ticket: `TL-${randomBytes(3).toString("hex").toUpperCase()}`,
      participant,
      time: new Date().toISOString()
    };
    round.reservations.push(reservation);
    recordActivity(participant, "Cita confirmada");
    return {
      status: 201,
      body: {
        message: "¡Cita confirmada! Guarda tu código de prueba.",
        ticket: reservation.ticket,
        province
      }
    };
  }

  function scheduleBots() {
    if (!botsEnabled) return;
    for (let index = 1; index <= BOT_COUNT; index += 1) {
      const delay = 3_000 + Math.floor(Math.random() * (BOT_WAVE_MS - 3_000));
      const timer = setTimeout(() => {
        if (round.reservations.length >= SLOT_LIMIT) {
          recordActivity(`Bot ${String(index).padStart(2, "0")}`, "Llegó tarde");
          return;
        }
        const document = `TEST-BOT${String(index).padStart(2, "0")}`;
        const province = PROVINCES[index % PROVINCES.length];
        reserve(
          { fullName: `Bot Simulado ${index}`, document, province },
          `Bot ${String(index).padStart(2, "0")}`
        );
      }, delay);
      timer.unref();
      round.timers.push(timer);
    }
  }

  function resetRound() {
    for (const timer of round.timers) clearTimeout(timer);
    round = createRound();
    recordActivity("Sistema", "Nueva ronda");
    scheduleBots();
    return round;
  }

  function sendJson(response, status, body) {
    response.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    });
    response.end(JSON.stringify(body));
  }

  async function readJson(request) {
    let raw = "";
    for await (const chunk of request) {
      raw += chunk;
      if (raw.length > 8_192) {
        const error = new Error("La solicitud supera el tamaño permitido.");
        error.status = 413;
        throw error;
      }
    }
    try {
      return JSON.parse(raw);
    } catch {
      const error = new Error("El cuerpo debe ser JSON válido.");
      error.status = 400;
      throw error;
    }
  }

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "GET" && url.pathname === "/api/status") {
      sendJson(response, 200, safeStatus(round));
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/reservations") {
      try {
        const data = await readJson(request);
        const fullName = typeof data.fullName === "string" ? data.fullName.trim() : "";
        const document = typeof data.document === "string" ? data.document.trim().toUpperCase() : "";
        const province = typeof data.province === "string" ? data.province : "";
        const validName = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{2,69}$/u.test(fullName)
          && fullName.trim().split(/\s+/).length >= 2;
        if (!validName || !/^TEST-[A-Z0-9]{4,10}$/.test(document) || !PROVINCES.includes(province)) {
          sendJson(response, 400, {
            error: "Completa dos nombres o apellidos, un documento TEST- ficticio y una provincia válida."
          });
          return;
        }
        const result = reserve({ fullName, document, province });
        sendJson(response, result.status, result.body);
      } catch (error) {
        sendJson(response, error.status || 400, { error: error.message });
      }
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/reset") {
      resetRound();
      sendJson(response, 200, safeStatus(round));
      return;
    }
    if (request.method === "GET" && !url.pathname.startsWith("/api/")) {
      const requestedPath = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      if (!["index.html", "styles.css", "app.js"].includes(requestedPath)) {
        response.writeHead(404).end("Not found");
        return;
      }
      const filePath = path.resolve(PUBLIC_DIR, requestedPath);
      if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
        response.writeHead(403).end("Forbidden");
        return;
      }
      fs.readFile(filePath, (error, content) => {
        if (error) {
          response.writeHead(404).end("Not found");
          return;
        }
        const type = filePath.endsWith(".css") ? "text/css"
          : filePath.endsWith(".js") ? "text/javascript"
            : filePath.endsWith(".html") ? "text/html" : "application/octet-stream";
        response.writeHead(200, {
          "content-type": `${type}; charset=utf-8`,
          "x-content-type-options": "nosniff"
        });
        response.end(content);
      });
      return;
    }
    sendJson(response, 404, { error: "Ruta no encontrada." });
  });

  scheduleBots();
  return { server, resetRound };
}

if (require.main === module) {
  const { server } = createServer();
  server.listen(PORT, () => {
    console.log(`Turno Libre está disponible en http://localhost:${PORT}`);
  });
}

module.exports = { createServer };
