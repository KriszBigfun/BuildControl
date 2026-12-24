// The building tests need the Blender kit: load it from disk, as the game does from its bundle.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseKit } from '../src/geo/kit';
const b = gunzipSync(readFileSync(new URL('../src/assets/kit.bin.gz', import.meta.url))); parseKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
