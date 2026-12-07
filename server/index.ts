/**
 * Production / dev server: Next.js + WebSocket multiplayer on one port.
 *
 *   npm run dev     -> tsx server/index.ts --dev
 *   npm start       -> tsx server/index.ts            (after `npm run build`)
 *   WS_ONLY=1 ...   -> WebSocket server only (host the Next app elsewhere, e.g. Vercel,
 *                      and point NEXT_PUBLIC_WS_URL at this server)
 *
 * Env: PORT (3000), HOST (0.0.0.0), ALLOWED_ORIGINS (comma-separated, optional).
 */
import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { RoomManager } from './roomManager';
import { WS_PATH } from '../src/services/multiplayer/wire';

const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT || 3000);
const hostname = process.env.HOST || '0.0.0.0';
const wsOnly = process.env.WS_ONLY === '1';
const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);

async function main(): Promise<void> {
  const rooms = new RoomManager({ log: m => console.log(`[rooms] ${m}`) });
  let requestHandler: http.RequestListener = (_req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('UNO multiplayer server'); };
  let upgradeHandler: ((req: http.IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) => void) | null = null;

  if (!wsOnly) {
    const { default: next } = await import('next');
    const app = next({ dev, hostname, port });
    await app.prepare();
    const handle = app.getRequestHandler();
    requestHandler = (req, res) => void handle(req, res);
    upgradeHandler = app.getUpgradeHandler(); // Next dev HMR websocket
  }

  const server = http.createServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ...rooms.stats() }));
      return;
    }
    requestHandler(req, res);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    const path = (req.url || '').split('?')[0];
    if (path !== WS_PATH) {
      if (upgradeHandler) upgradeHandler(req, socket, head);
      else socket.destroy();
      return;
    }
    if (allowed.length && !allowed.includes(String(req.headers.origin || ''))) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
  });

  const alive = new WeakMap<WebSocket, boolean>();
  wss.on('connection', (ws: WebSocket) => {
    alive.set(ws, true);
    const id = rooms.connect(msg => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); });
    ws.on('pong', () => alive.set(ws, true));
    ws.on('message', data => {
      let msg: unknown;
      try { msg = JSON.parse(String(data)); } catch { return; }
      rooms.handle(id, msg);
    });
    ws.on('close', () => rooms.disconnect(id));
    ws.on('error', () => ws.terminate());
  });

  // Drop dead sockets (30 s) and clean up abandoned rooms (60 s).
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.get(ws)) { ws.terminate(); continue; }
      alive.set(ws, false);
      ws.ping();
    }
  }, 30_000).unref();
  setInterval(() => rooms.sweep(), 60_000).unref();

  server.listen(port, hostname, () => {
    console.log(`> UNO server on http://${hostname}:${port} (${wsOnly ? 'WebSocket only' : dev ? 'dev' : 'production'}), WebSocket at ${WS_PATH}`);
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
