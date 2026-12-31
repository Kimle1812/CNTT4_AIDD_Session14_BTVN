import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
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

test('POST /api/orders applies the discount at exactly 5 kg', async (t) => {
  const port = await availablePort();
  const dbPath = join(root, `.orders-discount-${process.pid}-${randomUUID()}.db`);
  const app = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {...process.env, PORT: String(port), DB_PATH: dbPath},
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  app.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  app.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });

  t.after(async () => {
    if (app.exitCode === null && app.signalCode === null) {
      app.kill();
      await once(app, 'exit');
    }
    for (const suffix of ['', '-shm', '-wal']) rmSync(dbPath + suffix, {force: true});
  });

  const url = `http://127.0.0.1:${port}/api/orders`;
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (app.exitCode !== null) break;
    try {
      const response = await fetch(url);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.ok(ready, `Server did not start. Output: ${output}`);

  const response = await fetch(url, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      customer: 'Discount boundary test',
      phone: '0901234567',
      service: 'wash_dry',
      weight: 5
    })
  });
  const order = await response.json();

  assert.equal(response.status, 201);
  assert.equal(order.total, 90000);
});
