import { Script, scene, input, ui, time, save, audio, pick } from 'spritez';
import { net } from './net.js';
import { hud } from './hud.js';
import { sceneFor } from './maps.js';

const BOTS = [
  ['Zorp', '#3f8cff'], ['Blip', '#f2c230'], ['Gloob', '#3fbf5a'], ['Kevin', '#ff7fd0'],
  ['Xanthrax', '#8a4fff'], ['Moist', '#29c4c4'], ['Bzzt', '#ff8a2a'], ['Dave', '#e8e8e8'],
];

// Runs one round: sends in the bots, keeps score and announces the winner.
// The menu's choices are used if there are any, otherwise the settings here.
// In multiplayer the host's game counts, and the others show what they hear from it.
export default class Match extends Script {
  static props = { bots: 6, skill: 'Normal', goal: 15, botsReturnAfter: 2 };

  start() {
    const setup = (net.playing ? net.setup : save.get('setup')) || {};
    this.skill = setup.skill ?? this.skill;
    this.goal = setup.goal ?? this.goal;
    this.lineup = BOTS.slice(0, setup.bots ?? this.bots);
    this.surprise = setup.map === 'Random';
    this.me = net.playing ? `p${net.id}` : 'p0';   // everyone has a key: p1, p2... or b0, b1... for bots
    scene.find('Player').key = this.me;
    this.scores = {};
    this.running = false;
    this.over = false;
    // Loose crates would lie in different places on every computer, so multiplayer goes without.
    if (net.playing) for (const crate of scene.findAll('crate')) crate.destroy();
    ui.text('start', 'Click to start', { at: 'center', size: 44 });
  }

  update() {
    if (this.running || !input.mouse.locked) return;
    this.running = true;
    ui.remove('start');
    if (!net.playing || net.isHost) {
      this.paths = this.object.getScript('paths');
      this.paths.build(scene.find('Player'));
      this.lineup.forEach((_, i) => this.sendIn(i));
    }
    this.showScores();
  }

  sendIn(i) {
    if (this.over) return;
    const bot = scene.spawn('Bot', this.freeSpot().position);
    bot.key = `b${i}`;
    bot.getScript('bot').setup(BOTS[i][0], BOTS[i][1], this.skill, this.paths);
  }

  // A random starting place with nobody close to it.
  freeSpot() {
    const spots = scene.findAll('spawn');
    const fighters = [...scene.findAll('player'), ...scene.findAll('enemy')];
    const free = spots.filter((s) => fighters.every((f) => f.position.distanceTo(s.position) > 8));
    return pick(free.length ? free : spots);
  }

  nameOf(key) {
    if (key === this.me) return 'You';
    return key[0] === 'b' ? BOTS[key.slice(1)][0] : net.label(Number(key.slice(1)));
  }

  colorOf(key) { return key[0] === 'b' ? BOTS[key.slice(1)][1] : net.color(Number(key.slice(1))); }

  // health.js calls this for my player and the bots I run. `killer` is empty after a fall.
  killed(victim, killer) {
    const keys = [victim.key, killer ? killer.key : null];
    if (net.playing && !net.isHost) net.send({ type: 'killed', victim: keys[0], killer: keys[1] }, net.host);
    else this.count(...keys);
  }

  // Only the game that keeps score gets here: the host's, or yours when playing alone.
  count(victim, killer) {
    if (this.over) return;
    if (killer && killer !== victim) this.scores[killer] = (this.scores[killer] || 0) + 1;
    if (net.playing) net.send({ type: 'score', scores: this.scores, victim, killer });
    if (victim[0] === 'b') this.after(this.botsReturnAfter, () => this.sendIn(Number(victim.slice(1))));
    this.announce(victim, killer);
  }

  // The host's news. Without a victim it is only the score, for someone who just arrived.
  hear({ scores, victim, killer }) {
    if (this.over) return;
    this.scores = scores;
    if (victim) this.announce(victim, killer);
    else { this.showScores(); this.checkWinner(); }
  }

  share(to) { net.send({ type: 'score', scores: this.scores }, to); }

  announce(victim, killer) {
    const loser = this.nameOf(victim);
    const winner = killer && killer !== victim ? this.nameOf(killer) : null;
    const who = (key, name) => ({ name, color: key === this.me ? '#a6ff4d' : this.colorOf(key) });
    hud.feed(winner && who(killer, winner), who(victim, loser));
    if (winner === 'You') hud.say(`You zapped ${loser}`, '#a6ff4d');

    // A kill heals, but only in the game that runs the killer.
    const hero = winner && [...scene.findAll('player'), ...scene.findAll('enemy')].find((o) => o.key === killer);
    if (hero && !hero.getScript('remote')) hero.getScript('health').heal();
    this.showScores();
    this.checkWinner();
  }

  showScores() {
    const keys = [...this.lineup.keys()].map((i) => `b${i}`);
    if (net.playing) keys.push(...Object.keys(net.players).map((id) => `p${id}`));
    else keys.push(this.me);
    const order = keys.map((key) => [key, this.scores[key] || 0]).sort((a, b) => b[1] - a[1]);
    hud.score(`First to ${this.goal}`, order.map(([key, kills]) => ({ name: this.nameOf(key), color: key === this.me ? '#a6ff4d' : this.colorOf(key), kills, me: key === this.me })));
  }

  checkWinner() {
    const winner = Object.keys(this.scores).find((key) => this.scores[key] >= this.goal);
    if (winner) this.finish(this.nameOf(winner));
  }

  finish(winner) {
    this.over = true;
    time.scale = 0.15;   // slow motion behind the result
    for (const id of ['dead', 'start', 'paused', 'resume', 'quit', 'help']) ui.remove(id);
    hud.aim(false);
    hud.shade(true);
    ui.text('winner', winner === 'You' ? 'You win!' : `${winner} wins!`, { at: 'center', size: 76, color: '#a6ff4d' });
    const button = (id, label, action) => ui.button(id, label, action, { at: 'center', size: 26 });
    if (!net.playing) {
      button('again', 'Play again', () => { if (this.surprise) this.leave(sceneFor('Random')); else { ui.clear(); scene.restart(); } });
      button('menu', 'Main menu', () => this.leave('menu'));
    } else if (net.isHost) {
      button('again', 'Play again', () => net.start());
      button('menu', 'Back to lobby', () => net.backToLobby());
    } else {
      ui.text('waiting', 'Waiting for the host...', { at: 'center', size: 24 });
      button('menu', 'Leave', () => { net.leave(); this.leave('menu'); });
    }
    input.unlockMouse();
    audio.beep({ from: 300, to: 1200, time: 0.6, wave: 'triangle', volume: 0.3 });
  }

  leave(sceneName) {
    ui.clear();
    scene.load(sceneName);
  }
}
