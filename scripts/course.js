import { Script, scene, input, ui, audio, save, time } from 'spritez';
import { hud } from './hud.js';

// 83.4 seconds becomes 1:23.4
const clock = (s) => `${Math.floor(s / 60)}:${(Math.floor(s * 10) % 600 / 10).toFixed(1).padStart(4, '0')}`;
const UP = 1.2;   // the middle of the player is this far above the floor

// Runs the obstacle course: the clock, the checkpoints, falling into the goo, and the result at the end.
// Checkpoints are the objects tagged 'checkpoint', in the order they have in the list on the left: the first one starts the clock,
// the last one is the finish. After a fall you are back at the last one you reached, looking the way that one is turned.
export default class Course extends Script {
  static props = {
    goo: -6,          // how high the goo stands
    drop: 9,          // falling this far below your checkpoint counts too, so you never wait long for the splash
    reach: 4,         // how close to the light of a checkpoint you have to come, in metres. Jumping through it counts too
    gold: 120, silver: 160, bronze: 210,             // seconds you may take for each medal
    next: '#ffb02e', later: '#2c86a8', done: '#4dff6a',   // the light of the checkpoints
  };

  start() {
    this.player = scene.find('Player');
    this.gates = scene.findAll('checkpoint');
    this.best = save.get('course', null);   // { time, splits }: when you passed every checkpoint in your best run
    this.home = this.player.position.clone();
    this.turn = this.player.rotation.y;
    this.reset();
  }

  reset() {
    this.over = false;
    this.at = 0;         // number of the checkpoint you have to reach next
    this.time = null;    // null until you leave the start
    this.falls = 0;
    this.splits = [];
    this.paint();
    this.show();
  }

  update(dt) {
    if (!this.told) { this.told = true; ui.text('help', 'Run to the amber light. Hold Space to hop, Space in the air to double jump. R starts over', { at: 'bottom', size: 17 }); }
    if (this.over || time.scale < 1) return;   // finished or paused
    if (input.pressed('r')) return this.again();
    if (this.time !== null) {
      this.time += dt;
      ui.text('clock', clock(this.time), { at: 'top', size: 40 });
    }
    const { player } = this, gate = this.gates[this.at], from = this.at ? this.gates[this.at - 1].position.y : this.home.y;
    if (player.position.y < this.goo + 0.9 || player.position.y < from - this.drop) this.fell();
    else if (this.inLight(gate.position, player.position)) this.pass();
  }

  inLight(light, you) { return Math.hypot(you.x - light.x, you.z - light.z) < this.reach && you.y > light.y && you.y < light.y + 8; }

  // You reached the next checkpoint.
  pass() {
    const i = this.at;
    if (i === 0) this.time = 0;
    this.splits[i] = this.time;
    this.at += 1;
    scene.flash({ position: this.player.position.clone(), color: this.done, brightness: 1.2, range: 12, time: 0.5 });
    audio.beep({ from: 500 + i * 50, to: 900 + i * 80, time: 0.16, wave: 'triangle', volume: 0.22 });
    if (this.at === this.gates.length) return this.finish();

    // How you are doing, compared with your best run.
    const before = this.best?.splits?.[i], ahead = before - this.time;
    if (i > 0 && before !== undefined) hud.say(`${ahead < 0 ? '+' : '-'}${Math.abs(ahead).toFixed(1)}`, ahead < 0 ? '#ff8a6a' : '#a6ff4d');
    hud.say(`${i + 1}. ${this.gates[i].name}`);
    this.paint();
    this.show();
  }

  // Back to the last checkpoint. The clock goes on.
  fell() {
    if (this.time !== null) this.falls += 1;
    if (this.player.position.y < this.goo + 3) scene.spawn('Alien Pop', this.player.position.x, this.goo + 0.3, this.player.position.z);
    audio.beep({ from: 320, to: 70, time: 0.35, wave: 'sine', volume: 0.3 });
    hud.bump('goo');
    if (this.at === 0) this.put(this.home, this.turn);
    else { const gate = this.gates[this.at - 1], { x, y, z } = gate.position; this.put({ x, y: y + UP, z }, gate.rotation.y); }
    this.show();
  }

  put({ x, y, z }, turn) {
    const body = this.player.getScript('player');
    this.player.setVelocity(0, 0, 0);
    this.player.rotation.y = turn;
    body.home.set(x, y, z);
    body.pitch = 0;
    body.respawn();
  }

  finish() {
    const { best } = this, record = !best || this.time < best.time;
    if (record) save.set('course', this.best = { time: this.time, splits: this.splits });
    const medal = ['gold', 'silver', 'bronze'].find((m) => this.time <= this[m]);
    this.over = true;
    this.paint();
    this.show();
    scene.spawn('Alien Pop', this.player.position);
    audio.beep({ from: 300, to: 1200, time: 0.6, wave: 'triangle', volume: 0.3 });
    time.scale = 0.1;   // slow motion behind the result
    ui.remove('help');
    ui.remove('clock');
    hud.aim(false);
    hud.shade(true);
    ui.text('result', clock(this.time), { at: 'center', size: 84, color: '#a6ff4d' });
    ui.text('medal', `${medal ? `${medal} medal` : 'You made it'}. ${this.falls === 1 ? '1 fall' : `${this.falls || 'No'} falls`}`, { at: 'center', size: 28 });
    ui.text('best', record ? 'Your best run!' : `Your best: ${clock(best.time)}`, { at: 'center', size: 22, color: record ? '#ffb43c' : '#cfd8d4' });
    ui.button('again', 'Run again', () => this.again(), { at: 'center', size: 26 });
    ui.button('menu', 'Main menu', () => { ui.clear(); scene.load('menu'); }, { at: 'center', size: 26 });
    input.unlockMouse();
  }

  // From the start, with the clock at zero.
  again() {
    for (const id of ['result', 'medal', 'best', 'again', 'menu', 'clock']) ui.remove(id);
    if (this.over) { hud.shade(false); hud.aim(true); input.lockMouse(); }
    time.scale = 1;
    this.reset();
    this.put(this.home, this.turn);
  }

  show() {
    const row = (name, kills, color) => ({ name, kills, color });
    hud.score('Obstacle course', [
      row('Your best', this.best ? clock(this.best.time) : '-', '#a6ff4d'),
      row('Gold', clock(this.gold), '#ffcf3d'), row('Silver', clock(this.silver), '#d5dde2'), row('Bronze', clock(this.bronze), '#d98a4e'),
      row('Checkpoint', `${Math.max(0, this.at - 1)} / ${this.gates.length - 1}`, this.next), row('Falls', this.falls, '#5fdc3a'),
    ]);
  }

  // The one you have to go to shines brightest.
  paint() {
    this.gates.forEach((gate, i) => {
      const light = gate.children.map((c) => c.getScript('shine')).find(Boolean);
      light?.change(i < this.at ? this.done : i === this.at ? this.next : this.later, i === this.at ? 2.2 : 0.35);
    });
  }
}
