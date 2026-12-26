// How far everything that moves by itself has come since the last picture: vehicles and people are drawn once more, writing their way across the screen.
import * as THREE from 'three';

export const MOVE = { uNow: { value: new THREE.Matrix4() }, uOld: { value: new THREE.Matrix4() } };
const FRAG = 'varying vec4 vA, vB; void main() { vec2 v = vA.xy / vA.w * .5 - vB.xy / vB.w * .5; gl_FragColor = vec4(vB.w > 0. ? v : vec2(0.), 0., 1.); }';
/** Shader that knows where a point is (`P`, in the world) and how far it has moved (`D`). */
export const mover = (pars: string, main: string, uniforms: Record<string, THREE.IUniform> = {}) => new THREE.ShaderMaterial({ uniforms: { ...MOVE, ...uniforms }, vertexShader: `varying vec4 vA, vB; uniform mat4 uNow, uOld; ${pars}\nvoid main() { vec3 P, D; ${main} gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); vA = uNow * vec4(P, 1.); vB = uOld * vec4(P - D, 1.); }`, fragmentShader: FRAG, depthWrite: false, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false, side: THREE.DoubleSide });
/** For instanced things: their matrix, and an own way each. */
export const rigid = mover('attribute vec3 aWay;', 'P = (instanceMatrix * vec4(position, 1.)).xyz; D = aWay;');
