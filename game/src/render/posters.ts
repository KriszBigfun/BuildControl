// Election posters along the pavements while a campaign is on: one model for each list, placed by a fixed draw so that they do not jump about.
import * as THREE from 'three';
import { Geo } from '../geo/geo';
import { PARTIES, PARTY_IDS, type Party } from '../sim/council';
import type { Game } from '../sim/game';
import { Batch, solid } from './material';

const CAP = 220;
/** A board on two legs with the candidate's head, the colours of the list and its name; the front looks towards -y. */
function board(p: Party): Geo {
  const g = new Geo(PARTY_IDS.indexOf(p) + 1), P = PARTIES[p], c = P.color, disc = (x: number, z: number, rx: number, rz: number, y: number, key: string) => { const L: [number, number, number][] = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; L.push([x + Math.cos(a) * rx, y, z + Math.sin(a) * rz]); } g.face(L, key); }, skin = ['#e0b08e', '#f0c9a8', '#c08a63', '#d6a17a', '#f3d3b8'][PARTY_IDS.indexOf(p)], hair = ['#3a2a22', '#8a5a30', '#2b2320', '#b9b4aa', '#7a2f1c'][PARTY_IDS.indexOf(p)];
  for (const x of [-.62, .62]) g.cbox(x, .02, 0, .07, .07, 2.5, 'wood_grey'); g.box(-.8, -.05, .55, .8, 0, 2.6, '#f7f7f4', ''); g.box(-.8, -.075, .55, .8, -.05, 1.02, c, 'k');
  g.face([[-.52, -.08, 1.02], [.52, -.08, 1.02], [.38, -.08, 1.42], [-.38, -.08, 1.42]], c); disc(0, 1.86, .33, .36, -.082, hair); disc(0, 1.78, .27, .32, -.086, skin); g.sign(P.name.toUpperCase(), 0, .035, .66, .28, c, '#ffffff', 1.5); return g;
}
export class Posters {
  bat = new Batch(CAP, 12000, 16000, solid); private geo: Partial<Record<Party, number>> = {}; private live: number[] = []; private key = ''; private face = '';
  constructor() { this.bat.mesh.visible = false; }
  /** Shows the posters of a campaign, or clears them. `own` adds the ones the mayor has paid for. */
  show(g: Game, rival: Party | null, own: boolean) {
    const key = rival ? `${rival}${own}${g.net.version}${PARTIES.kek.name}${PARTIES.kek.color}` : ''; if (key === this.key) return; this.key = key; for (const i of this.live) this.bat.mesh.deleteInstance(i); this.live = []; this.bat.mesh.visible = !!rival; if (!rival) return;
    const face = PARTIES.kek.name + PARTIES.kek.color; if (face !== this.face && this.geo.kek !== undefined) { this.bat.mesh.deleteGeometry(this.geo.kek); this.geo.kek = undefined; this.bat.mesh.optimize(); } this.face = face;
    const N = g.net, M = new THREE.Matrix4(), one = new THREE.Vector3(1.25, 1.2, 1.25), up = new THREE.Vector3(0, 1, 0); for (const p of PARTY_IDS) this.geo[p] ??= this.bat.add(board(p).finish());
    for (const e of N.all()) {
      const T = N.type(e); if (!T.walk || T.rail || T.cat === 'palya' || e.len < 46) continue;
      for (let s = 20; s < e.len - 16; s += 17) {
        const h = (Math.imul(e.id * 97 + Math.round(s), 2654435761) >>> 0) / 4294967296; if (h > .5 || this.live.length >= CAP) continue; if (e.st[Math.round(s / e.len * e.n)]) continue; const r = (h * 7919) % 1, mine = r < .34, p: Party = mine ? 'kek' : r < .72 ? rival : PARTY_IDS[1 + Math.floor((r - .72) / .28 * 4)] ?? 'rend'; if (mine && !own) continue;
        const q = N.at(e, s), side = (h * 104729) % 1 < .5 ? 1 : -1, w = (T.width / 2 - .12) * side, x = q.x - q.dz * w, z = q.z + q.dx * w; M.compose(new THREE.Vector3(x, N.land.deck(x, z), z), new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(-q.dx * side, -q.dz * side) + Math.PI / 2), one); this.live.push(this.bat.instance(this.geo[p]!, M));
      }
    }
  }
}
