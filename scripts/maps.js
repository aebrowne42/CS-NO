import { pick } from 'spritez';

// The maps you can fight on. Other scripts import this list, it does not go on an object.
// To add your own: `scene` is the name of its file in the scenes folder, `name` is what the menu calls it.
export const MAPS = [
  { scene: 'forest', name: 'No Dust' },
  { scene: 'arena', name: 'Concrete' },
];

// What the setup page offers.
export const MAP_CHOICES = [...MAPS.map((m) => m.name), 'Random'];

// From what was chosen to the scene to load. "Random" is a surprise every time.
export const sceneFor = (choice) => (MAPS.find((m) => m.name === choice) ?? pick(MAPS)).scene;
export const isMap = (scene) => MAPS.some((m) => m.scene === scene);
