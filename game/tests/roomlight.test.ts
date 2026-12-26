import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RoomLight } from '../src/render/roomlight';

const X = 6, Z = 4.2, H = 2.65, up = [0, 1, 0], black = [0, 0, 0], sun = new THREE.Vector3(-.5, .6, .6).normalize();
const room = () => { const L = new RoomLight({ X, Z, H, panes: [{ side: 0, a: -1.5, b: .2, y0: .85, y1: 2.15 }], wall: [.6, .58, .52], floor: () => [.4, .25, .15], inner: [{ at: 2.05, z: true, a: -Z, b: Z, gaps: [[-.9, .05, 2.1]] }] }, [{ x: -3.9, y: 1.8, z: 2, k: 4, c: [1, .7, .4], down: true }]); L.build([], true); return L; };
const grey = (v: number[]) => v[0] * .3 + v[1] * .6 + v[2] * .1;

describe('light in a room', () => {
  it('comes in through the window and fades with distance', () => { const L = room(); L.shine([1, 1, 1], black, black, sun, [0]); L.settle(4); const near = grey(L.arrives(-5, .4, -.6, up)), far = grey(L.arrives(1, .4, -3, up)), next = grey(L.arrives(5, .4, 3.5, up)); expect(near).toBeGreaterThan(far * 2); expect(far).toBeGreaterThan(next); expect(next).toBeGreaterThan(0); });
  it('is all gone when nothing shines', () => { const L = room(); L.shine([1, 1, 1], black, black, sun, [1]); L.settle(3); L.shine(black, black, black, sun, [0]); L.settle(12); expect(L.level).toBeLessThan(.002); });
  it('takes the colour of the lamp and stays finite', () => { const L = room(); L.shine(black, black, black, sun, [1]); L.settle(4); const v = L.arrives(-3.9, .4, -2, up); expect(v[0]).toBeGreaterThan(v[2] * 1.5); for (const c of L.tex.image.data as Uint16Array) expect((c & 0x7c00) === 0x7c00).toBe(false); });
  it('the sun lights the walls it does not reach', () => { const L = room(); L.shine(black, black, [3, 3, 3], sun, [0]); L.settle(4); expect(grey(L.arrives(-1, 1.5, 3.8, [0, 0, -1]))).toBeGreaterThan(.001); });
  it('never keeps a picture waiting, however the sun wanders, and gets to the same light', () => {
    const L = room(), T: number[] = [], at = (i: number) => new THREE.Vector3(-.6, .5, -.7 + i * .004).normalize(); for (let i = 0; i < 200; i++) { L.shine([3, 3, 3], black, [5, 4, 3], at(i), [0]); const t = performance.now(); L.step(1.5); T.push(performance.now() - t); } T.sort((a, b) => a - b); expect(T[100]).toBeLessThan(3); expect(T[180]).toBeLessThan(6);
    for (let i = 0; i < 4000; i++) L.step(1.5); const M = room(); M.shine([3, 3, 3], black, [5, 4, 3], at(199), [0]); M.settle(6); expect(L.level).toBeGreaterThan(.01); expect(L.level / M.level).toBeGreaterThan(.97); expect(L.level / M.level).toBeLessThan(1.03);
  });
});
