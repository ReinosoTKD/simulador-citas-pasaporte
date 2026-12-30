const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../server");

let server;
let baseUrl;
let resetRound;

before(async () => {
  ({ server, resetRound } = createServer({ botsEnabled: false }));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(() => resetRound());

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function reserve(document, overrides = {}) {
  return fetch(`${baseUrl}/api/reservations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fullName: "Ada Ejemplo",
      document,
      province: "Pichincha",
      ...overrides
    })
  });
}

test("sirve la página y publica el estado inicial de la ronda", async () => {
  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Turno Libre/);
  assert.equal((await fetch(`${baseUrl}/server.js`)).status, 404);

  const response = await fetch(`${baseUrl}/api/status`);
  const status = await response.json();
  assert.equal(status.capacity, 8);
  assert.equal(status.available, 8);
});

test("valida los campos ficticios y no expone datos personales en estado", async () => {
  const invalid = await reserve("ABCD", { document: "12345678" });
  assert.equal(invalid.status, 400);

  const accepted = await reserve("TEST-A123");
  assert.equal(accepted.status, 201);
  const status = await (await fetch(`${baseUrl}/api/status`)).json();
  assert.equal(status.reserved, 1);
  assert.doesNotMatch(JSON.stringify(status), /Ada Ejemplo|TEST-A123/);
});

test("limita una reserva por documento y no permite superar la capacidad", async () => {
  assert.equal((await reserve("TEST-DUPE1")).status, 201);
  assert.equal((await reserve("TEST-DUPE1")).status, 409);
  for (let index = 0; index < 7; index += 1) {
    assert.equal((await reserve(`TEST-USER${index}`)).status, 201);
  }
  assert.equal((await reserve("TEST-EXTRA1")).status, 409);
  const status = await (await fetch(`${baseUrl}/api/status`)).json();
  assert.equal(status.reserved, 8);
  assert.equal(status.available, 0);
});
