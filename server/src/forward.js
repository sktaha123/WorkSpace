const http = require('http');
const https = require('https');
const logger = require('../utils/logger');

// Added by the host in front of this server. The one in front of the target adds its own, and refuses copies of them.
const FROM_HOST = /^(cf-|cdn-loop$|x-forwarded-|x-real-ip$|true-client-ip$|render-|rndr-)/i;

/**
 * A server that has moved: passes every request and live connection on to the server at `target`.
 * An app that still uses the old address then meets everyone else on one server. Live events only reach people
 * connected to the same server, so two servers side by side would split a conversation (docs/chat-plan.md).
 */
const createForwarder = (target) => {
  const to = new URL(target);
  const client = to.protocol === 'https:' ? https : http;
  const agent = new client.Agent({ keepAlive: true });
  const options = (req) => ({
    protocol: to.protocol,
    hostname: to.hostname,
    port: to.port || undefined,
    method: req.method,
    path: req.url,
    headers: { ...Object.fromEntries(Object.entries(req.headers).filter(([name]) => !FROM_HOST.test(name))), host: to.host },
  });
  const failed = (err) => logger.warn('forward_failed', { message: err.message });

  const server = http.createServer((req, res) => {
    const onward = client.request({ ...options(req), agent }, (answer) => {
      res.writeHead(answer.statusCode, answer.headers);
      answer.on('error', () => res.destroy());
      answer.pipe(res);
    });
    onward.on('error', (err) => {
      if (res.destroyed) return; // the caller left first
      failed(err);
      if (res.headersSent) res.destroy();
      else res.writeHead(502, { 'Content-Type': 'application/json' }).end('{"success":false,"message":"The server is not reachable."}');
    });
    res.on('close', () => { if (!res.writableFinished) onward.destroy(); });
    req.pipe(onward);
  });

  // Live connections (WebSocket).
  server.on('upgrade', (req, socket, head) => {
    const onward = client.request({ ...options(req), agent: false });
    const end = () => { socket.destroy(); onward.destroy(); };
    socket.on('error', end);
    socket.on('close', end);
    onward.on('error', (err) => { if (!socket.destroyed) failed(err); end(); });
    onward.on('response', end); // refused: the app tries again, or another way
    onward.on('upgrade', (answer, there, first) => {
      const lines = [`HTTP/1.1 ${answer.statusCode} ${answer.statusMessage}`];
      for (let i = 0; i < answer.rawHeaders.length; i += 2) lines.push(`${answer.rawHeaders[i]}: ${answer.rawHeaders[i + 1]}`);
      socket.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (first.length) socket.write(first);
      if (head.length) there.write(head);
      // Either side leaving ends both: half-closed connections would pile up here.
      const leave = () => { socket.destroy(); there.destroy(); };
      for (const event of ['error', 'end', 'close']) { there.on(event, leave); socket.on(event, leave); }
      there.pipe(socket).pipe(there);
    });
    onward.end();
  });
  return server;
};

const startForwarding = (target, port) => {
  const server = createForwarder(target);
  server.listen(port, () => logger.info('forwarding_started', { port: Number(port), to: new URL(target).host }));
  const stop = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
};

module.exports = { createForwarder, startForwarding };
