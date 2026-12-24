import { Script, scene, vec } from 'spritez';

// Lets bots find their way. Objects tagged 'waypoint' are stepping stones; this works out which ones
// can be walked between. After moving walls, just add or move waypoints: there is nothing to rebuild.
export default class Paths extends Script {
  static props = { longestStep: 14, bodyWidth: 1 };

  build(ignore) {
    this.points = scene.findAll('waypoint').map((o) => o.worldPosition.clone());
    this.links = this.points.map(() => []);
    this.points.forEach((a, i) => this.points.forEach((b, j) => {
      if (i !== j && this.canWalk(a, b, ignore)) this.links[i].push(j);
    }));
  }

  canWalk(a, b, ignore) {
    const way = b.clone().sub(a);
    const length = way.length();
    if (length > this.longestStep) return false;
    const up = way.y;
    way.normalize();
    if (up > 0.5 && way.y > 0.5) return false;   // too steep

    // Three feelers, one at each shoulder and one for thin trees, must reach the other point without touching anything.
    const flat = Math.hypot(way.x, way.z) || 1;
    for (const side of [-this.bodyWidth / 2, 0, this.bodyWidth / 2]) {
      const start = vec(a.x - (way.z / flat) * side, a.y, a.z + (way.x / flat) * side);
      if (scene.raycast(start, way, length, ignore)) return false;
    }
    // Up high there must be floor all the way. Dropping down is always fine.
    if (up > -0.5 && Math.max(a.y, b.y) > 1.7) {
      for (let s = 1; s < length; s += 1) {
        const spot = a.clone().add(way.clone().multiplyScalar(s));
        if (!scene.raycast(spot, vec(0, -1, 0), 2.2, ignore)) return false;
      }
    }
    return true;
  }

  // Number of the closest waypoint that is in plain view.
  nearest(from, ignore) {
    const order = this.points.map((p, i) => ({ i, far: p.distanceTo(from) })).sort((a, b) => a.far - b.far);
    for (const { i, far } of order.slice(0, 6)) {
      if (far < 0.5) return i;
      const way = this.points[i].clone().sub(from).normalize();
      if (!scene.raycast(from, way, far, ignore)) return i;
    }
    return order[0].i;
  }

  // The shortest list of points from one waypoint to another.
  route(from, to) {
    const best = this.points.map(() => Infinity);
    const before = [];
    const open = new Set([from]);
    best[from] = 0;
    while (open.size) {
      let now = null;
      for (const i of open) if (now === null || best[i] < best[now]) now = i;
      if (now === to) break;
      open.delete(now);
      for (const next of this.links[now]) {
        const far = best[now] + this.points[now].distanceTo(this.points[next]);
        if (far < best[next]) { best[next] = far; before[next] = now; open.add(next); }
      }
    }
    if (best[to] === Infinity) return [];
    const list = [];
    for (let i = to; i !== undefined; i = before[i]) list.unshift(this.points[i]);
    return list;
  }
}
