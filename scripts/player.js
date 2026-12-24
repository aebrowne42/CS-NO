import { Script, input, scene, audio, ui, clamp, vec } from 'spritez';
import { net } from './net.js';
import { hud } from './hud.js';
import { paintArmor } from './fighter.js';

// Fast arena movement: always running, hold Space to keep hopping, and every hop makes you faster.
export default class Player extends Script {
  static props = {
    speed: 11,
    topSpeed: 19,        // the fastest that hopping can get you
    hopBoost: 1.5,       // speed gained by each hop
    jumpPower: 9,
    airJumps: 1,         // extra jumps while in the air
    grip: 12,            // how sharply you change direction on the ground
    airGrip: 5,          // the same, in the air
    sensitivity: 0.12,
    steadyAim: 20,       // smooths out shaky mouse movement. lower is smoother but feels slower
    armor: '#d5d8da',    // the colour of your suit when you play alone
    stripe: '#8dff3a',   // and of the light on its chest
  };

  start() {
    this.home = this.object.position.clone();
    this.eyes = this.object.children.find((c) => c.name === 'Eyes');
    this.arsenal = this.eyes.getScript('arsenal');
    this.chase = this.eyes.children.find((c) => c.name === 'Chase Camera');
    this.move = vec(0, 0, 0);
    this.bonus = 0;       // extra speed earned by hopping
    this.jumpWait = 0;    // short pause so one jump is not counted twice
    this.airJumpsLeft = this.airJumps;
    this.pitch = this.eyes.rotation.x;

    // In multiplayer everyone has their own colour.
    this.colors = net.playing ? [net.color(net.id), net.color(net.id)] : [this.armor, this.stripe];
    paintArmor(this.eyes, ...this.colors);   // your own arms
    this.outside = false;
    this.dress();
    this.dead = false;
    this.health = this.object.getScript('health');   // the practice range has none
    this.arsenal.refresh();   // put the right gun in the character's hand
    hud.begin();

    this.respawn();
    input.lockMouse();
    ui.text('help', 'WASD run, hold Space to hop faster, Space in the air to double jump, F stab, 1 2 3 4 change gun, V see yourself', { at: 'bottom', size: 17 });
    this.after(20, () => ui.remove('help'));
  }

  // The body other people would see. Hidden in first person, or it would block the view.
  dress() {
    this.fighter = scene.spawn('Fighter', this.object.position);
    this.model = this.fighter.getScript('fighter');
    this.model.owner = this.object;
    this.model.paint(...this.colors);
    this.fighter.visible = this.outside;
  }

  // Start at a random free place, or where the player was put in the scene if there are none.
  respawn() {
    const game = scene.find('Game');
    const match = game && game.getScript('match');
    const spot = match ? match.freeSpot() : null;
    this.object.position.copy(spot ? spot.position : this.home);
    if (spot) this.object.rotation.y = spot.rotation.y;
    this.yaw = this.object.rotation.y;
    this.move.set(0, 0, 0);
    this.bonus = 0;
  }

  update(dt) {
    this.look(dt);
    this.model.pitch = this.eyes.rotation.x;
    if (this.dead) this.object.walk(0, 0);
    else this.run(dt);
    if (this.health) hud.health(this.health.amount, this.health.max);
    if (input.pressed('v') && this.chase && !this.dead) this.switchView();
    if (this.object.position.y < -15) this.respawn();
  }

  look(dt) {
    if (input.mouse.locked) {
      this.yaw -= input.mouse.dx * this.sensitivity;
      this.pitch = clamp(this.pitch - input.mouse.dy * this.sensitivity, -85, 85);
    }
    // Glide toward where the mouse points instead of snapping there, which hides small shakes.
    const glide = Math.min(1, dt * this.steadyAim);
    this.object.rotation.y += (this.yaw - this.object.rotation.y) * glide;
    this.eyes.rotation.x += (this.pitch - this.eyes.rotation.x) * glide;
  }

  run(dt) {
    const wish = this.object.forward.multiplyScalar(input.y).add(this.object.right.multiplyScalar(input.x));
    if (wish.length() > 1) wish.normalize();
    const moving = wish.length() > 0.1;
    const mostBonus = Math.max(0.01, this.topSpeed - this.speed);

    this.jumpWait -= dt;
    const onGround = this.object.grounded && this.jumpWait <= 0;
    if (onGround) {
      this.airJumpsLeft = this.airJumps;
      if (input.held('space')) {
        this.launch(this.jumpPower);
        if (moving) this.bonus = Math.min(mostBonus, this.bonus + this.hopBoost);
        audio.beep({ from: 180, to: 300, time: 0.08, wave: 'sine', volume: 0.15 });
      } else {
        this.bonus = Math.max(0, this.bonus - 20 * dt);   // stop hopping and the extra speed drains away
      }
    } else if (!this.object.grounded && input.pressed('space') && this.airJumpsLeft > 0) {
      this.airJumpsLeft -= 1;
      this.object.jump(Math.max(this.jumpPower, this.object.velocity.y));   // never slow down a jump pad launch
      audio.beep({ from: 260, to: 480, time: 0.1, wave: 'sine', volume: 0.15 });
    }

    // Letting go of the keys in the air keeps your speed.
    if (moving || onGround) {
      const grip = onGround ? this.grip : this.airGrip;
      this.move.lerp(wish.multiplyScalar(this.speed + this.bonus), Math.min(1, dt * grip));
    }
    this.object.walk(this.move.x, this.move.z);
    hud.speed(this.bonus / mostBonus);
    hud.open(this.move.length() / this.topSpeed);
  }

  // Jump pads call this too.
  launch(power) {
    this.object.jump(power);
    this.jumpWait = 0.15;
    this.airJumpsLeft = this.airJumps;
  }

  // Explosions call this. Flying through the air also counts toward your extra speed.
  blast(x, y, z) {
    this.move.x += x;
    this.move.z += z;
    this.bonus = Math.min(Math.max(0, this.topSpeed - this.speed), this.bonus + 3);
    if (y > 2) this.launch(Math.max(y, this.object.velocity.y));
  }

  // health.js calls this when you run out of health.
  died(from) {
    this.dead = true;
    // Watch yourself fall from the outside. A new body is waiting when you come back.
    this.fighter.visible = true;
    this.model.fall(vec(this.move.x, this.object.velocity.y, this.move.z));
    this.arsenal.hidden = true;
    this.arsenal.refresh();
    if (this.chase) scene.useCamera(this.chase);
    ui.text('dead', from ? `${from.name} got you!` : 'You fell!', { at: 'center', size: 46, color: '#ff5a4a' });
    hud.aim(false);
    audio.beep({ from: 400, to: 50, time: 0.7, wave: 'sawtooth', volume: 0.25 });
    this.after(2, () => {
      this.dead = false;
      this.health.reset();
      this.respawn();
      this.dress();
      this.arsenal.hidden = this.outside;
      this.arsenal.refresh();
      scene.useCamera(this.outside ? this.chase : this.eyes);
      ui.remove('dead');
      hud.aim(true);
    });
  }

  // A tick and a red cross tell you that your shot landed.
  hitSomeone() {
    audio.beep({ from: 1500, to: 1900, time: 0.04, wave: 'sine', volume: 0.2 });
    hud.hit();
  }

  switchView() {
    this.outside = !this.outside;
    this.fighter.visible = this.outside;
    this.arsenal.hidden = this.outside;
    this.arsenal.refresh();
    scene.useCamera(this.outside ? this.chase : this.eyes);
  }

  lateUpdate() {
    if (!this.outside && !this.dead) return;
    // Pull the camera in when there is a wall behind you.
    const back = this.eyes.forward.multiplyScalar(-1);
    const hit = scene.raycast(this.eyes.worldPosition, back, 4, this.object);
    this.chase.position.z = hit && hit.object.hasTag('solid') ? Math.max(0.5, hit.distance - 0.4) : 4;
  }
}
