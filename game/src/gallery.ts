// Development page: every building on a grid. Open /gallery.html?from=0&n=12&lod=0&hour=14
import * as THREE from 'three';
import { construct, DEFS } from './data/buildings';
import { geometry, loadTextures, solid } from './render/material';
import { Post } from './render/post';
import { Sky } from './render/sky';

const q = new URLSearchParams(location.search), N = +(q.get('n') ?? 12), from = +(q.get('from') ?? 0), ids = q.get('ids')?.split(',');
const gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; document.body.style.margin = '0'; document.body.append(gl.domElement); gl.setSize(innerWidth, innerHeight);
await loadTextures(4); const scene = new THREE.Scene(), sky = new Sky(scene, gl), cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 9000), post = new Post(gl); post.msaa = +(q.get('msaa') ?? 4); post.resize(innerWidth, innerHeight);
const list = ids ? DEFS.filter(d => ids.includes(d.id)) : DEFS.slice(from, from + N), cols = Math.ceil(Math.sqrt(list.length * 1.5)); let x = 0, z = 0, rh = 0, mx = 0, i = 0;
for (const d of list) { const w = d.lot[0] * 8 + 10; if (i % cols === 0 && i) { x = 0; z += rh + 12; rh = 0; } const g = construct(d, q.get('full') ? { mods: d.mods, level: 5, floors: d.floors[2] } : {}, 1, +(q.get('lod') ?? 0)), m = new THREE.Mesh(geometry(g.finish()), solid); m.castShadow = m.receiveShadow = true; m.position.set(x + w / 2, 0, z); scene.add(m); x += w; mx = Math.max(mx, x); rh = Math.max(rh, d.lot[1] * 8); i++; }
const fl = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f9a86, roughness: 1 })); fl.position.y = -.05; fl.receiveShadow = true; scene.add(fl);
const c = new THREE.Vector3(mx / 2, +(q.get('y') ?? 8), z / 2), R = +(q.get('r') ?? Math.max(mx, z * 1.5) * 1.65); cam.position.set(c.x + R * .42 * +(q.get('sx') ?? 1), R * +(q.get('el') ?? .5), c.z + R * .78); cam.lookAt(c); cam.updateMatrixWorld();
sky.update(+(q.get('hour') ?? 14), c, Math.max(mx, z) * .8 + 40); post.render(scene, cam); Object.assign(window, { done: true, G: { scene, sky, gl, cam, post } });
