// The multiplayer server for CS NO. Start it with "Start LAN Game.bat" (or: node multiplayer/server.mjs).
//
// It does two jobs:
//   1. Hands out the game as a web page, so friends only need a browser.
//   2. Passes messages between the players in a room. It knows nothing about the game itself:
//      the first player in a room is the "host", and the host's game runs the bots and the score.
//
// It needs nothing installed besides Node.js, and also works on a web host. See ONLINE.md.
import { createHash } from 'node:crypto';
import { exec } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 8123;
const MOST_PLAYERS = 8;           // in one room
const MOST_ROOMS = 50;
const BIGGEST_MESSAGE = 32 * 1024;
const MESSAGES_PER_SECOND = 200;  // from one player; anything above is ignored

const HERE = import.meta.dirname;
const GAME = path.resolve(HERE, '..');
const ENGINE = path.join(process.env.SPRITEZ_HOME || 'C:\\spritez', 'dist', 'engine');
const PACKED = path.join(HERE, 'game.html');
// At home: always the newest files from the game folder. On a web host: the exported game.html.
const LIVE = existsSync(path.join(ENGINE, 'play.js')) && existsSync(path.join(GAME, 'project.json'));

// ---------------------------------------------------------------- web pages

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', glb: 'model/gltf-binary', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg' };
const SHARED = ['scenes', 'prefabs', 'scripts', 'assets'];   // nothing outside these folders is ever sent

// The same page Spritez uses for its Play button.
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>CS NO</title><link rel="stylesheet" href="/__spritez/page.css">
<script type="importmap">{"imports":{"spritez":"/__spritez/index.js","three":"/__spritez/three.js"}}</script></head>
<body><canvas tabindex="0"></canvas><div id="ui"></div><script type="module" src="/__spritez/play.js"></script></body></html>`;

async function sendFile(req, res, root, rel) {
  const file = path.resolve(root, rel);
  if (!file.startsWith(root + path.sep)) return send(res, 403, 'No');
  try {
    // The pictures and models are 25 MB together, so browsers keep them. On the next visit they ask if a file still has
    // the same mark (made from its size and date), and only fetch what changed.
    const { size, mtimeMs } = await fs.stat(file), keep = { ETag: `"${size}-${Math.round(mtimeMs)}"`, 'Cache-Control': 'no-cache' };
    if (req.headers['if-none-match']?.includes(keep.ETag)) { res.writeHead(304, keep); return res.end(); }
    send(res, 200, await fs.readFile(file), TYPES[file.split('.').pop().toLowerCase()], keep);
  } catch { send(res, 404, 'Not found'); }
}

function send(res, status, body, type = 'text/plain', more = {}) {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...more });
  res.end(body);
}

async function page(req, res) {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1); } catch { return send(res, 400, 'Bad address'); }
  if (rel === 'favicon.ico') { res.writeHead(204); return res.end(); }   // browsers always ask for an icon; there is none
  if (rel === 'healthz') return send(res, 200, 'ok');   // web hosts use this to see if the server is alive
  if (!LIVE) return rel ? send(res, 404, 'Not found') : sendFile(req, res, HERE, 'game.html');

  if (!rel) return send(res, 200, PAGE, 'text/html');
  if (rel === '__spritez/manifest.json') {
    const { name } = JSON.parse(await fs.readFile(path.join(GAME, 'project.json'), 'utf8'));
    const files = [];
    for (const folder of ['prefabs', 'assets']) for (const f of await fs.readdir(path.join(GAME, folder), { recursive: true })) files.push(`${folder}/${f.replaceAll('\\', '/')}`);
    return send(res, 200, JSON.stringify({ name, startScene: 'scenes/menu.scene.json', files }), 'application/json');
  }
  if (rel.startsWith('__spritez/')) return sendFile(req, res, ENGINE, rel.slice(10));
  if (SHARED.includes(rel.split(/[\\/]/)[0])) return sendFile(req, res, GAME, rel);
  send(res, 404, 'Not found');
}

// ---------------------------------------------------------------- rooms

const rooms = new Map();   // room name -> { host, players: Map(id -> player) }

function join(socket, roomName) {
  let room = rooms.get(roomName);
  if (!room) {
    if (rooms.size >= MOST_ROOMS) return refuse(socket, 'The server is full');
    rooms.set(roomName, room = { host: 0, players: new Map() });
  }
  if (room.players.size >= MOST_PLAYERS) return refuse(socket, 'This room is full');

  let id = 1;
  while (room.players.has(id)) id += 1;   // the lowest free number
  const others = [...room.players.keys()];
  const player = { id, socket };
  room.players.set(id, player);
  if (!room.host) room.host = id;
  tell(player, { type: 'welcome', id, host: room.host, others, addresses: LIVE ? addresses() : [] });
  for (const other of others) tell(room.players.get(other), { type: 'joined', id });
  console.log(`+ player ${id} joined room "${roomName}" (${room.players.size} here)`);

  let budget = MESSAGES_PER_SECOND, second = 0;
  socket.onText = (text) => {
    const now = Math.floor(Date.now() / 1000);
    if (now !== second) { second = now; budget = MESSAGES_PER_SECOND; }
    if (--budget < 0) return;
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (typeof message?.type !== 'string' || ['welcome', 'joined', 'left'].includes(message.type)) return;   // only the server says those
    message.from = id;
    const { to } = message;
    if (to) { if (room.players.has(to)) tell(room.players.get(to), message); return; }
    const packed = frame(JSON.stringify(message));
    for (const other of room.players.values()) if (other !== player) other.socket.write(packed);
  };
  socket.onGone = () => {
    room.players.delete(id);
    if (room.host === id) room.host = Math.min(...room.players.keys());
    for (const other of room.players.values()) tell(other, { type: 'left', id, host: room.host });
    if (!room.players.size) rooms.delete(roomName);
    console.log(`- player ${id} left room "${roomName}" (${room.players.size} here)`);
  };
}

function tell(player, message) { player.socket.write(frame(JSON.stringify(message))); }
function refuse(socket, why) { socket.write(frame(JSON.stringify({ type: 'refused', why }))); socket.end(); }

// ---------------------------------------------------------------- WebSocket, the connection browsers use for games

function frame(data, kind = 1) {
  const body = Buffer.from(data);
  const head = body.length < 126 ? Buffer.from([0x80 | kind, body.length]) : Buffer.alloc(body.length < 65536 ? 4 : 10);
  if (body.length >= 126) {
    head[0] = 0x80 | kind;
    if (body.length < 65536) { head[1] = 126; head.writeUInt16BE(body.length, 2); } else { head[1] = 127; head.writeBigUInt64BE(BigInt(body.length), 2); }
  }
  return Buffer.concat([head, body]);
}

function openSocket(req, socket) {
  const url = new URL(req.url, 'http://x');
  const key = req.headers['sec-websocket-key'];
  if (url.pathname !== '/play' || !key || req.headers.upgrade?.toLowerCase() !== 'websocket') return socket.destroy();
  const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);   // send at once instead of waiting to fill a packet

  let waiting = Buffer.alloc(0), parts = [], partsSize = 0, heard = Date.now(), gone = false;
  const leave = () => { if (gone) return; gone = true; clearInterval(beat); socket.onGone?.(); socket.destroy(); };
  // Ask "still there?" regularly, and let go of anyone who stops answering.
  const beat = setInterval(() => { if (Date.now() - heard > 30000) leave(); else socket.write(frame('', 9)); }, 10000);
  socket.on('close', leave).on('error', leave).on('end', leave);
  socket.on('data', (chunk) => {
    heard = Date.now();
    waiting = Buffer.concat([waiting, chunk]);
    while (waiting.length >= 2 && !gone) {
      const kind = waiting[0] & 15, last = waiting[0] & 0x80;
      let size = waiting[1] & 127, at = 2;
      if (!(waiting[1] & 0x80)) return leave();   // browsers always scramble ("mask") what they send
      if (size === 126) { if (waiting.length < 4) return; size = waiting.readUInt16BE(2); at = 4; }
      else if (size === 127) return leave();
      if (size > BIGGEST_MESSAGE) return leave();
      if (waiting.length < at + 4 + size) return;   // the rest is still on its way
      const mask = waiting.subarray(at, at + 4);
      const body = Buffer.from(waiting.subarray(at + 4, at + 4 + size));
      for (let i = 0; i < size; i++) body[i] ^= mask[i & 3];
      waiting = waiting.subarray(at + 4 + size);
      if (kind === 8) return leave();
      if (kind === 9) { socket.write(frame(body, 10)); continue; }
      if (kind > 2) continue;
      parts.push(body);
      partsSize += size;
      if (partsSize > BIGGEST_MESSAGE) return leave();
      if (last) { const text = Buffer.concat(parts).toString(); parts = []; partsSize = 0; socket.onText?.(text); }
    }
  });
  const room = (url.searchParams.get('room') || 'main').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'main';
  join(socket, room);
}

// ---------------------------------------------------------------- start

/** This computer's addresses on the home network, leaving out virtual ones (Hyper-V, WSL, VPNs...). */
function addresses() {
  return Object.entries(os.networkInterfaces())
    .filter(([name]) => !/virtual|vethernet|vmware|vbox|wsl|docker|loopback/i.test(name))
    .flatMap(([, list]) => list).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => `http://${a.address}:${PORT}`);
}

const server = http.createServer((req, res) => { page(req, res).catch(() => send(res, 500, 'Something went wrong')); });
server.on('upgrade', openSocket);
server.on('error', (e) => {
  console.log(e.code === 'EADDRINUSE' ? `\n  The server is already running (port ${PORT} is in use). Look for another black window like this one.\n` : e.message);
  process.exitCode = 1;
});
server.listen(PORT, () => {
  if (!LIVE && !existsSync(PACKED)) console.log('  Cannot find the game: put the exported game next to this file as game.html (see ONLINE.md).');
  const list = addresses();
  console.log(`\n  CS NO multiplayer server is running. Keep this window open while you play.\n\n  You:      http://localhost:${PORT}`);
  if (LIVE) console.log(`  Friends:  ${list.join('   or   ') || '(no network found)'}\n\n  Friends must be on the same Wi-Fi or network. Close this window to stop.\n`);
  if (process.argv.includes('--open')) exec(`start "" "http://localhost:${PORT}"`);
});
