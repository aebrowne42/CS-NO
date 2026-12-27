import { Script, scene, input, ui, time, save, audio } from 'spritez';
import { net, PLAYER_NAMES } from './net.js';
import { hud } from './hud.js';
import { LOGO } from './hudstyle.js';
import { MAP_CHOICES, sceneFor } from './maps.js';

const CHOICES = { map: MAP_CHOICES, bots: [1, 2, 3, 4, 5, 6, 7, 8], skill: ['Easy', 'Normal', 'Chaos'], goal: [5, 10, 15, 25, 50] };

// The title screen and the game setup page. Click a choice to step to the next one.
export default class Menu extends Script {
  start() {
    time.scale = 1;
    input.unlockMouse();
    this.setup = { opponents: 'Bots', map: MAP_CHOICES[0], bots: 6, skill: 'Normal', goal: 15, ...save.get('setup', {}) };

    // One fighter on each stand, turned toward the camera or a bit past it.
    const cast = [['#d5d8da', 'Ray Gun', 14, '#8dff3a'], ['#c8452f', 'Pistol', -16], ['#3f8cff', 'Rocket Launcher', 24], ['#8a4fff', 'Swarm Gun', 6]];
    const eye = scene.find('Camera').position;
    this.cast = scene.findAll('stand').map((stand, i) => {
      const [color, gun, aside, stripe] = cast[i], { x, z } = stand.position;
      const fighter = scene.spawn('Fighter', x, 0.99, z);
      fighter.getScript('fighter').paint(color, stripe);
      fighter.getScript('fighter').hold(gun);
      fighter.turned = Math.atan2(x - eye.x, z - eye.z) * 180 / Math.PI + aside;
      return fighter;
    });

    // Coming back from a multiplayer match? Straight to the lobby. A friend's browser starts on Multiplayer.
    if (net.served) this.setup.opponents = 'Multiplayer';
    if (net.status === 'lobby' || net.status === 'failed') this.lobbyPage();
    else this.title();
  }

  update() {
    const next = net.nextScene();
    if (next) { ui.clear(); scene.load(next); return; }
    if (this.inLobby && net.version !== this.seen) this.lobbyPage();   // someone came, left or changed something

    this.cast.forEach((f, i) => { f.rotation.y = f.turned + Math.sin(time.now * 0.45 + i * 2) * 5; });   // they look around a little
  }

  // Clears the page, then adds its buttons one under the other.
  page(heading, buttons, more = '') {
    this.inLobby = false;
    ui.clear();
    hud.style();
    const small = buttons.length > 4;   // long pages have to fit in a small window too
    const title = heading === 'CS NO' ? `${LOGO}<p class="motto">No skill. No problem.</p>` : `<div class="page">${heading}</div>`;
    ui.html('heading', title + more, { at: 'left' });
    buttons.forEach(([label, action], i) => ui.button(`button-${i}`, label, () => {
      audio.beep({ from: 400, to: 800, time: 0.07, wave: 'triangle', volume: 0.15 });
      action();
    }, { at: 'left', size: small ? 19 : 25 }));
  }

  title() {
    this.page('CS NO', [
      ['Play', () => this.setupPage()],
      ['Practice range', () => this.go('main')],
      ['Obstacle course', () => this.go('course')],
      ['How to play', () => this.help()],
    ]);
  }

  setupPage() {
    const s = this.setup;
    const step = (key) => () => { this.cycle(s, key, CHOICES[key]); this.setupPage(); };
    const swap = ['Opponents: ' + s.opponents, () => { s.opponents = s.opponents === 'Bots' ? 'Multiplayer' : 'Bots'; this.setupPage(); }];
    const back = ['Back', () => this.title()];

    if (s.opponents === 'Bots') {
      this.page('Game setup', [swap, [`Map: ${s.map}`, step('map')], [`Bots: ${s.bots}`, step('bots')], [`Bot skill: ${s.skill}`, step('skill')],
        [`First to: ${s.goal} kills`, step('goal')], ['START', () => this.go(sceneFor(s.map))], back]);
      ui.text('note', 'Click a choice to change it', { at: 'bottom-left', size: 18 });
    } else {
      this.lobbyPage();
    }
  }

  cycle(setup, key, list) { setup[key] = list[(list.indexOf(setup[key]) + 1) % list.length]; }

  // Where players gather before a multiplayer match. The host chooses, everyone else sees it.
  lobbyPage() {
    if (net.status === 'failed') return this.failedPage();
    net.connect();   // does nothing if already connected
    const back = ['Back', () => { net.leave(); this.setup.opponents = 'Bots'; this.setupPage(); }];
    const say = (id, text, options) => ui.text(id, text, { at: 'bottom-left', size: 19, ...options });

    if (net.status !== 'lobby') {
      this.page('Multiplayer', [back]);
      say('note', 'Looking for the server...');
    } else {
      const s = net.setup;
      const step = (key, list) => () => { this.cycle(s, key, list); net.shareRoom(); this.lobbyPage(); };
      const name = [`Your name: ${net.name}`, () => net.rename(PLAYER_NAMES[(PLAYER_NAMES.indexOf(net.name) + 1) % PLAYER_NAMES.length])];
      const choices = net.isHost
        ? [[`Map: ${s.map}`, step('map', CHOICES.map)], [`Bots: ${s.bots}`, step('bots', [0, ...CHOICES.bots])], [`Bot skill: ${s.skill}`, step('skill', CHOICES.skill)],
          [`First to: ${s.goal} kills`, step('goal', CHOICES.goal)], ['START', () => net.start()]]
        : net.running ? [['JOIN THE GAME', () => net.joinMatch()]] : [];
      this.page('Lobby', [name, ...choices, back]);

      hud.score('Players', Object.keys(net.players).map((id) => ({ name: net.label(id), color: net.color(id), kills: Number(id) === net.host ? 'host' : '', me: Number(id) === net.id })));
      if (!net.isHost) {
        say('plan', `Map: ${s.map}.  Bots: ${s.bots}, ${s.skill}.  First to ${s.goal} kills.`);
        if (!net.running) say('note', `Waiting for ${net.label(net.host)} to start`);
      }
      if (net.addresses.length) say('friends', `Friends on your network can join at  ${net.addresses.join('  or  ')}`, { color: '#ffb43c' });
      if (net.why) say('why', net.why, { color: '#ffb43c' });
    }
    this.inLobby = true;
    this.seen = net.version;
  }

  // The server is not there, or the connection broke.
  failedPage() {
    this.page('Multiplayer', [['Try again', () => { net.leave(); this.lobbyPage(); }], ['Back', () => { net.leave(); this.setup.opponents = 'Bots'; this.setupPage(); }]]);
    ui.text('note', net.served ? net.why : `${net.why} In the game's folder, double-click "Start LAN Game", then try again.`, { at: 'bottom-left', size: 21, color: '#ffb43c' });
    this.inLobby = true;
    this.seen = net.version;
  }

  help() {
    const keys = [['W A S D', 'run'], ['Mouse', 'look, no need to aim well'], ['Hold left button', 'shoot'], ['F', 'stab with the bayonet'], ['Hold Space', 'keep hopping, faster and faster'],
      ['Space in the air', 'double jump'], ['1 2 3 4 or wheel', 'change gun'], ['V', 'see yourself'], ['R', 'start over, on the obstacle course'], ['Escape', 'pause']];
    this.page('How to play', [['Back', () => this.title()]], `<div class="panel">${keys.map(([key, does]) => `<p><kbd>${key}</kbd>${does}</p>`).join('')}<p>Two guns wait at random places. Pink light: the rocket launcher. Amber light: the swarm gun, whose stingers find enemies by themselves.</p><p>Every kill heals you. Bots cannot see you in thick bushes, unless you shoot.</p></div>`);
  }

  go(sceneName) {
    save.set('setup', this.setup);
    ui.clear();
    scene.load(sceneName);
  }
}
