import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

async function availablePort() {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const {port} = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function startServer(dbPath, apps) {
  const port = await availablePort();
  const app = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {...process.env, PORT: String(port), DB_PATH: dbPath},
    stdio: ['ignore', 'pipe', 'pipe']
  });
  apps.push(app);
  let output = '';
  app.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  app.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });

  const url = `http://127.0.0.1:${port}/api/orders`;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (app.exitCode !== null) break;
    try {
      const response = await fetch(url);
      if (response.ok) return {app, url};
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`Server did not start. Output: ${output}`);
}

async function stopServer(app) {
  if (app.exitCode === null && app.signalCode === null) {
    const exited = once(app, 'exit');
    app.kill();
    await exited;
  }
}

async function postOrder(url, values) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      customer: 'Order test',
      phone: '0901234567',
      service: 'wash_dry',
      weight: 3,
      ...values
    })
  });
  return {response, order: await response.json()};
}

function localDateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function cleanup(dbPath, apps, t) {
  t.after(async () => {
    for (const app of apps) await stopServer(app);
    for (const suffix of ['', '-shm', '-wal']) rmSync(dbPath + suffix, {force: true});
  });
}

test('POST /api/orders keeps preview pricing and pickup dates for express and regular orders', async (t) => {
  const dbPath = join(root, `.orders-express-${process.pid}-${randomUUID()}.db`);
  const apps = [];
  cleanup(dbPath, apps, t);
  const {url} = await startServer(dbPath, apps);

  const regularFiveKg = await postOrder(url, {weight: 5});
  assert.equal(regularFiveKg.response.status, 201);
  assert.equal(regularFiveKg.order.total, 90000);
  assert.equal(regularFiveKg.order.express, false);
  assert.equal(regularFiveKg.order.pickupDate, localDateOffset(2));

  const expressThreeKg = await postOrder(url, {weight: 3, express: true});
  assert.equal(expressThreeKg.response.status, 201);
  assert.equal(expressThreeKg.order.total, 78000);
  assert.equal(expressThreeKg.order.express, true);
  assert.equal(expressThreeKg.order.pickupDate, localDateOffset(0));

  const expressFiveKg = await postOrder(url, {weight: 5, express: true});
  assert.equal(expressFiveKg.response.status, 201);
  assert.equal(expressFiveKg.order.total, 117000);
  assert.equal(expressFiveKg.order.express, true);
  assert.equal(expressFiveKg.order.pickupDate, localDateOffset(0));

  const explicitRegular = await postOrder(url, {weight: 3, express: false});
  assert.equal(explicitRegular.response.status, 201);
  assert.equal(explicitRegular.order.total, 60000);
  assert.equal(explicitRegular.order.express, false);
  assert.equal(explicitRegular.order.pickupDate, localDateOffset(2));

  const invalidExpress = await postOrder(url, {express: 'true'});
  assert.equal(invalidExpress.response.status, 400);

  const list = await (await fetch(url)).json();
  assert.equal(list.find((order) => order.id === expressThreeKg.order.id).express, true);
  assert.equal(list.find((order) => order.id === explicitRegular.order.id).express, false);
});

test('startup migration preserves legacy orders and prices and is repeatable', async (t) => {
  const dbPath = join(root, `.orders-migration-${process.pid}-${randomUUID()}.db`);
  const apps = [];
  cleanup(dbPath, apps, t);
  const legacyOrders = [
    {id: 1, customer: 'Old wash', phone: '0900000001', service: 'wash', weight: 3, total: 45000, status: 'delivered', received_date: '2026-01-01', pickup_date: '2026-01-03', delivered_date: '2026-01-03'},
    {id: 2, customer: 'Old iron', phone: '0900000002', service: 'wash_iron', weight: 2, total: 60000, status: 'ready', received_date: '2026-01-02', pickup_date: '2026-01-04', delivered_date: null},
    {id: 3, customer: 'Old dry seven', phone: '0900000003', service: 'wash_dry', weight: 7, total: 126000, status: 'washing', received_date: '2026-01-03', pickup_date: '2026-01-05', delivered_date: null},
    {id: 4, customer: 'Old dry five', phone: '0900000004', service: 'wash_dry', weight: 5, total: 100000, status: 'received', received_date: '2026-01-04', pickup_date: '2026-01-06', delivered_date: null},
    {id: 5, customer: 'Old repeat', phone: '0900000005', service: 'wash_dry', weight: 5, total: 100000, status: 'received', received_date: '2026-01-05', pickup_date: '2026-01-07', delivered_date: null}
  ];
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
    status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT
  )`);
  const insert = db.prepare(`INSERT INTO orders
    (id, customer, phone, service, weight, total, status, received_date, pickup_date, delivered_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const order of legacyOrders) {
    insert.run(order.id, order.customer, order.phone, order.service, order.weight, order.total,
      order.status, order.received_date, order.pickup_date, order.delivered_date);
  }
  db.close();

  async function assertLegacyOrders(url) {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const orders = (await response.json()).sort((a, b) => a.id - b.id);
    assert.equal(orders.length, legacyOrders.length);
    assert.deepEqual(orders.map((order) => ({
      id: order.id,
      customer: order.customer,
      phone: order.phone,
      service: order.service,
      weight: order.weight,
      total: order.total,
      status: order.status,
      receivedDate: order.receivedDate,
      pickupDate: order.pickupDate,
      deliveredDate: order.deliveredDate,
      express: order.express
    })), legacyOrders.map((order) => ({
      id: order.id,
      customer: order.customer,
      phone: order.phone,
      service: order.service,
      weight: order.weight,
      total: order.total,
      status: order.status,
      receivedDate: order.received_date,
      pickupDate: order.pickup_date,
      deliveredDate: order.delivered_date,
      express: false
    })));
  }

  const first = await startServer(dbPath, apps);
  await assertLegacyOrders(first.url);
  await stopServer(first.app);

  const second = await startServer(dbPath, apps);
  await assertLegacyOrders(second.url);
});
