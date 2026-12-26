// The neighbourhood as seen from the player's home: six small pictures of the real town, one with every frame, blurred like a photograph's background.
import * as THREE from 'three';
import { Surround } from './sane';

export class Backdrop {
  private shot: Surround; private face = -1; private key = ''; hour = -99;
  constructor(gl: THREE.WebGLRenderer) { this.shot = new Surround(gl, 256, 1.2, 2600, 40); }
  get map(): THREE.Texture | null { return this.shot.map; }
  /** Asks for a new picture; nothing happens while the last one still fits. */
  want(x: number, y: number, z: number, hour: number, key: string) { const d = Math.abs(hour - this.hour); if (this.face >= 0 || (key === this.key && Math.min(d, 24 - d) < 1.4)) return; this.key = key; this.hour = hour; this.shot.move(x, y, z); this.face = 0; }
  /** One side of the picture per call; true when a new one is ready. */
  step(scene: THREE.Scene): boolean { if (this.face < 0) return false; if (this.face < 6) { this.shot.side(scene, this.face++); return false; } this.shot.finish(); this.face = -1; return true; }
}
