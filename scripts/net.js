import { save, pick } from 'spritez';
import { MAPS, sceneFor, isMap } from './maps.js';

// The connection to the other players. This is not a script to put on an object: other scripts import it.
// It stays connected while scenes change. The server only passes messages along; each player's game
// decides what happens to that player, and the host's game (first to join) also runs the bots and the score.

export const PLAYER_NAMES = ['Zappy', 'Wobble', 'Turbo', 'Pickles', 'Laser Larry', 'Noodle', 'Captain Oops', 'Spud',
  'Bonkers', 'Jellybean', 'Mayhem', 'Gravy', 'Sir Shaky', 'Kaboom', 'Waffles', 'Nugget'];
const COLORS = ['#c8452f', '#3f8cff', '#3fbf5a', '#f2c230', '#8a4fff', '#ff7fd0', '#29c4c4', '#ff8a2a'];
const FROM_HOST_ONLY = ['room', 'start', 'lobby', 'score', 'pickup'];

const page = new URL(location.href);
const served = page.protocol.startsWith('http');   // the page itself came from the server, at home or online
const room = page.searchParams.get('room') || 'main';
const address = `${served ? `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}` : 'ws://localhost:8123'}/play?room=${encodeURIComponent(room)}`;

let socket = null;

export const net = {
  served,
  status: 'off',       // off, connecting, lobby (connected) or failed
  why: '',             // what went wrong, to show on screen
  id: 0,               // my number
  host: 0,             // the host's number
  players: {},         // number -> { name }
  addresses: [],       // where friends can join on this network
  setup: { map: MAPS[0].name, bots: 3, skill: 'Normal', goal: 15 },
  map: MAPS[0].scene,  // the scene this room plays in
  running: false,      // a match is going on in this room
  playing: false,      // and I am in it
  goTo: null,          // scene everyone should switch to, picked up by menu.js and online.js
  version: 0,          // goes up when the lobby has to be redrawn
  inbox: [],
  states: {},

  get isHost() { return this.id === this.host; },
  get name() { return save.get('name') || this.rename(pick(PLAYER_NAMES)); },
  color: (id) => COLORS[(id - 1) % COLORS.length],

  rename(name) {
    save.set('name', name);
    if (this.status === 'lobby') { this.players[this.id] = { name }; this.send({ type: 'hello', name }); }
    this.version += 1;
    return name;
  },

  // Two people with the same name get their number behind it.
  label(id) {
    const name = this.players[id]?.name || `Player ${id}`;
    const same = Object.values(this.players).filter((p) => p.name === name).length > 1;
    return same ? `${name} ${id}` : name;
  },

  connect() {
    if (this.status === 'connecting' || this.status === 'lobby') return;
    this.status = 'connecting';
    this.version += 1;
    const mine = socket = new WebSocket(address);
    mine.onmessage = (e) => { if (socket === mine) this.receive(JSON.parse(e.data)); };
    mine.onclose = () => { if (socket === mine) this.lost(this.status === 'connecting' ? 'No server found.' : 'The connection was lost.'); };
  },

  leave() {
    const old = socket;
    socket = null;     // so that its close event is ignored
    old?.close();
    Object.assign(this, { status: 'off', id: 0, host: 0, players: {}, running: false, playing: false, inbox: [], states: {}, why: '' });
  },

  lost(why) {
    const wasPlaying = this.playing;
    this.leave();
    Object.assign(this, { status: 'failed', why, version: this.version + 1 });
    if (wasPlaying) this.goTo = 'menu';
  },

  // To everyone else, or only to player number `to`.
  send(message, to) {
    if (socket?.readyState === 1) socket.send(JSON.stringify(to ? { ...message, to } : message));
  },

  receive(m) {
    if (FROM_HOST_ONLY.includes(m.type) && m.from !== this.host) return;
    switch (m.type) {
      case 'welcome':
        Object.assign(this, { id: m.id, host: m.host, addresses: m.addresses, status: 'lobby', why: '' });
        this.players = { [m.id]: { name: this.name } };
        for (const id of m.others) this.players[id] = { name: '' };
        this.send({ type: 'hello', name: this.name });
        break;
      case 'joined':
        this.players[m.id] = { name: '' };
        this.send({ type: 'hello', name: this.name }, m.id);
        if (this.isHost) this.shareRoom(m.id);
        break;
      case 'hello':
        this.players[m.from] = { name: String(m.name).slice(0, 20) };
        break;
      case 'left': {
        const hostLeft = m.id === this.host;
        delete this.players[m.id];
        this.host = m.host;
        if (hostLeft) {
          this.running = false;
          if (this.playing) { this.playing = false; this.why = 'The host left the game.'; this.goTo = 'menu'; }
        }
        this.inbox.push(m);
        break;
      }
      case 'room': this.setup = m.setup; this.running = m.running; if (isMap(m.map)) this.map = m.map; break;
      case 'start':
        if (isMap(m.map)) this.map = m.map;
        Object.assign(this, { setup: m.setup, running: true, playing: true, goTo: this.map, why: '' });
        break;
      case 'lobby': this.running = false; if (this.playing) { this.playing = false; this.goTo = 'menu'; } break;
      case 'refused': this.lost(`${m.why}.`); break;
      case 'state': if (this.playing) this.states[m.from] = m.list; return;   // only the newest one matters
      default: if (this.playing) this.inbox.push(m); return;
    }
    this.version += 1;
  },

  // ---- the host's buttons
  shareRoom(to) { this.send({ type: 'room', setup: this.setup, running: this.running, map: this.map }, to); },

  start() {
    this.map = sceneFor(this.setup.map);   // the host throws the dice, so everyone lands on the same map
    this.send({ type: 'start', setup: this.setup, map: this.map });
    Object.assign(this, { running: true, playing: true, goTo: this.map, why: '' });
  },

  backToLobby() {
    this.send({ type: 'lobby' });
    Object.assign(this, { running: false, playing: false, goTo: 'menu' });
  },

  // ---- a guest's button, when a match is already going on
  joinMatch() { Object.assign(this, { playing: true, goTo: this.map, why: '' }); },

  // Scripts call these once per frame.
  read() { const list = this.inbox; this.inbox = []; return list; },
  nextScene() { const next = this.goTo; this.goTo = null; return next; },
};
