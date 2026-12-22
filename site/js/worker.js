// Builds all geometry off the main thread and hands over ready vertex buffers.
import { build, pack } from './build.js';
self.onmessage = () => { const t = performance.now(), { B, meta } = build(); const out = []; for (const p of B.parts.values()) if (p.ni) { const q = pack(p); out.push(q); } self.postMessage({ meta, ms: performance.now() - t, parts: out }, out.flatMap(p => [p.vb, p.ib.buffer])); };
