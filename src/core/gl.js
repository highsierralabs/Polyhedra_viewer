// gl: compiling a program, setting uniforms by name, and the standard uniforms' values.
// Owner: T00 (plans/T00-foundation.md, M1). architecture.md §3 "GLSL assembly". The only
// file of src/core that touches WebGL, and only through the context it is given.
//
// USAGE:  import { compile, setUniforms, activeUniforms, standardUniforms, numberedSource } from './gl.js';
//   compile(gl, vertexSource, fragmentSource) -> WebGLProgram
//       throws an Error whose message holds the shader's log and, for each line the log
//       names, that line and two either side, numbered. Shaders are deleted after linking.
//   activeUniforms(gl, program) -> [{ name, type, size, location }]
//       every active uniform, an array named without its "[0]"; cached per program.
//   setUniforms(gl, program, values) -> string[]
//       uses the program, then sets every active uniform that has a value in `values`
//       (by name), by its reflected type: float, int, bool, sampler (as an int unit), vec2,
//       vec3, vec4, ivec2/3/4, mat3, mat4, and arrays of float and vec3 (a flat array or an
//       array of arrays; a shorter array sets the first elements). Returns the names of the
//       active uniforms that had no value (empty when every one was set). A value of the
//       wrong length throws, naming the uniform.
//   standardUniforms(settings, view, frame, target, lamp?) -> values
//       the standard uniforms of src/contracts.js STANDARD_UNIFORMS: uRes from target
//       { width, height } (pixels); uTime from frame.time; the camera from view; uPixel =
//       fov / min(width, height); the planes, inradius, edge length and lowest point of
//       settings.solid (src/core/solids.js); uLamp = lamp (default black) times
//       settings.bright; uFade from frame.fade (1 when absent).
//   numberedSource(text, around?, lines?) -> text   the source with line numbers

import { MAX_PLANES } from '../contracts.js';
import { solidData } from './solids.js';

const cache = new WeakMap();

export function numberedSource(text, around = null, span = 2) {
  const lines = text.split('\n');
  const keep = around === null ? null : new Set(around.flatMap((n) => Array.from({ length: 2 * span + 1 }, (_, i) => n - span + i)));
  return lines
    .map((l, i) => [i + 1, l])
    .filter(([n]) => !keep || keep.has(n))
    .map(([n, l]) => `${String(n).padStart(4)}| ${l}`)
    .join('\n');
}

function shader(gl, type, source, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || '(no log)';
    gl.deleteShader(sh);
    const lines = [...log.matchAll(/\d+:(\d+)/g)].map((m) => Number(m[1]));
    throw new Error(`${label} shader did not compile:\n${log.trim()}\n${numberedSource(source, lines.length ? [...new Set(lines)].slice(0, 6) : null)}`);
  }
  return sh;
}

export function compile(gl, vertexSource, fragmentSource) {
  const vs = shader(gl, gl.VERTEX_SHADER, vertexSource, 'vertex');
  let fs;
  try {
    fs = shader(gl, gl.FRAGMENT_SHADER, fragmentSource, 'fragment');
  } catch (e) {
    gl.deleteShader(vs);
    throw e;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!linked) {
    const log = gl.getProgramInfoLog(program) || '(no log)';
    gl.deleteProgram(program);
    throw new Error(`program did not link:\n${log.trim()}`);
  }
  return program;
}

export function activeUniforms(gl, program) {
  let list = cache.get(program);
  if (list) return list;
  list = [];
  const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(program, i);
    if (!info) continue;
    const name = info.name.replace(/\[0\]$/, '');
    if (name.includes('.') || name.includes('[')) continue; // members of uniform structs or blocks: not used here
    list.push({ name, type: info.type, size: info.size, location: gl.getUniformLocation(program, info.name) });
  }
  cache.set(program, list);
  return list;
}

const flat = (v) => (Array.isArray(v) && Array.isArray(v[0]) ? v.flat() : v);

function need(name, value, count) {
  const a = typeof value === 'number' ? [value] : typeof value === 'boolean' ? [Number(value)] : flat(value);
  if (!a || typeof a.length !== 'number' || a.length < count) throw new Error(`uniform ${name}: needs ${count} number(s), got ${a ? a.length : typeof value}`);
  return a;
}

function setOne(gl, u, value) {
  const { name, type, size, location } = u;
  const T = gl;
  switch (type) {
    case T.FLOAT: {
      if (size > 1) {
        const a = need(name, value, 1);
        gl.uniform1fv(location, new Float32Array(a.slice(0, size)));
      } else gl.uniform1f(location, need(name, value, 1)[0]);
      return;
    }
    case T.INT:
    case T.BOOL:
    case T.SAMPLER_2D:
    case T.SAMPLER_3D:
    case T.SAMPLER_CUBE:
    case T.SAMPLER_2D_ARRAY: {
      const v = need(name, value, 1)[0];
      gl.uniform1i(location, typeof v === 'boolean' ? Number(v) : Math.round(v));
      return;
    }
    case T.FLOAT_VEC2: return gl.uniform2fv(location, new Float32Array(need(name, value, 2).slice(0, 2)));
    case T.FLOAT_VEC3: {
      if (size > 1) {
        const a = need(name, value, 3);
        gl.uniform3fv(location, new Float32Array(a.slice(0, Math.min(size, Math.floor(a.length / 3)) * 3)));
      } else gl.uniform3fv(location, new Float32Array(need(name, value, 3).slice(0, 3)));
      return;
    }
    case T.FLOAT_VEC4: return gl.uniform4fv(location, new Float32Array(need(name, value, 4).slice(0, 4)));
    case T.INT_VEC2: return gl.uniform2iv(location, new Int32Array(need(name, value, 2).slice(0, 2)));
    case T.INT_VEC3: return gl.uniform3iv(location, new Int32Array(need(name, value, 3).slice(0, 3)));
    case T.INT_VEC4: return gl.uniform4iv(location, new Int32Array(need(name, value, 4).slice(0, 4)));
    case T.FLOAT_MAT3: return gl.uniformMatrix3fv(location, false, new Float32Array(need(name, value, 9).slice(0, 9)));
    case T.FLOAT_MAT4: return gl.uniformMatrix4fv(location, false, new Float32Array(need(name, value, 16).slice(0, 16)));
    default:
      throw new Error(`uniform ${name}: its type 0x${type.toString(16)} is not one setUniforms sets`);
  }
}

export function setUniforms(gl, program, values) {
  gl.useProgram(program);
  const missing = [];
  for (const u of activeUniforms(gl, program)) {
    if (values && Object.prototype.hasOwnProperty.call(values, u.name) && values[u.name] !== undefined) setOne(gl, u, values[u.name]);
    else missing.push(u.name);
  }
  return missing;
}

export function standardUniforms(settings, view, frame, target, lamp = [0, 0, 0]) {
  const s = solidData(settings.solid);
  const planes = new Array(MAX_PLANES * 3).fill(0);
  s.normals.forEach((n, i) => { planes[i * 3] = n[0]; planes[i * 3 + 1] = n[1]; planes[i * 3 + 2] = n[2]; });
  const w = Math.max(1, target.width);
  const h = Math.max(1, target.height);
  const bright = typeof settings.bright === 'number' ? settings.bright : 1;
  return {
    uRes: [w, h],
    uTime: frame.time,
    uCamPos: [...view.pos],
    uCamBasis: [...view.right, ...view.up, ...view.back],
    uFov: view.fov,
    uPixel: view.fov / Math.min(w, h),
    uPlaneN: planes,
    uPlaneCount: s.normals.length,
    uInradius: s.inradius,
    uPlaneH: [...s.offsets, ...new Array(MAX_PLANES - s.offsets.length).fill(0)],
    uLayer: s.layer,
    uEdgeLen: s.edge,
    uBottom: s.bottom,
    uLamp: [lamp[0] * bright, lamp[1] * bright, lamp[2] * bright],
    uFade: typeof frame.fade === 'number' ? frame.fade : 1,
  };
}
