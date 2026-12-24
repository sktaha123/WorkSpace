const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const { createForwarder } = require('../src/forward');

const listen = (server) => new Promise((resolve) => { server.listen(0, '127.0.0.1', () => resolve(server.address().port)); });

test('a moved server passes requests and answers on, without the headers its host added', async (t) => {
  let seen;
  const target = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => { seen = { method: req.method, url: req.url, headers: req.headers, body }; res.writeHead(201, { 'X-Answer': 'yes' }).end('done'); });
  });
  const targetPort = await listen(target);
  const forwarder = createForwarder(`http://127.0.0.1:${targetPort}`);
  const port = await listen(forwarder);
  t.after(() => { forwarder.close(); target.close(); target.closeAllConnections(); });

  const res = await fetch(`http://127.0.0.1:${port}/api/messages?a=1`, {
    method: 'POST', body: '{"content":"hello"}', headers: { Authorization: 'Bearer token', 'CF-Connecting-IP': '1.2.3.4', 'X-Forwarded-For': '1.2.3.4' },
  });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('x-answer'), 'yes');
  assert.equal(await res.text(), 'done');
  assert.deepEqual([seen.method, seen.url, seen.body], ['POST', '/api/messages?a=1', '{"content":"hello"}']);
  assert.equal(seen.headers.authorization, 'Bearer token');
  assert.equal(seen.headers.host, `127.0.0.1:${targetPort}`);
  assert.equal(seen.headers['cf-connecting-ip'], undefined);
  assert.equal(seen.headers['x-forwarded-for'], undefined);
});

test('a live connection goes both ways, and ends on both sides', async (t) => {
  let ended;
  const targetEnded = new Promise((resolve) => { ended = resolve; });
  const target = http.createServer();
  target.on('upgrade', (req, socket) => {
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\nwelcome');
    socket.on('data', (d) => socket.write(`echo ${d}`));
    socket.on('error', () => {});
    socket.on('end', () => { socket.end(); ended(); });
  });
  const forwarder = createForwarder(`http://127.0.0.1:${await listen(target)}`);
  const port = await listen(forwarder);
  t.after(() => { forwarder.close(); target.close(); });

  const socket = net.connect(port, '127.0.0.1');
  let got = '';
  socket.on('data', (d) => { got += d; });
  const until = async (text) => { while (!got.includes(text)) await new Promise((r) => { setTimeout(r, 5); }); };
  socket.write('GET /socket.io/ HTTP/1.1\r\nHost: old\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
  await until('welcome');
  assert.match(got, /^HTTP\/1\.1 101/);
  socket.write('hi');
  await until('echo hi');
  socket.destroy();
  await targetEnded;
});

test('an unreachable target answers 502', async (t) => {
  const forwarder = createForwarder('http://127.0.0.1:1');
  const port = await listen(forwarder);
  t.after(() => forwarder.close());
  assert.equal((await fetch(`http://127.0.0.1:${port}/api/health`)).status, 502);
});
