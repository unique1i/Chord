(function (global) {
  'use strict';
  var CHORD = global.CHORD = global.CHORD || {};
  var TEX_W = 2048;

  function perspective(out, fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf; out[11] = -1; out[14] = 2 * far * near * nf;
    return out;
  }
  function lookAt(out, eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var l = 1 / Math.hypot(zx, zy, zz); zx *= l; zy *= l; zz *= l;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }
  function mul(out, a, b) {
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return out;
  }

  function Camera(opts) {
    opts = opts || {};
    this.target = (opts.target || [0, 0, 0]).slice();
    this.yaw = opts.yaw != null ? opts.yaw : 0.8;
    this.pitch = opts.pitch != null ? opts.pitch : 0.6;
    this.dist = opts.dist || 5;
    this.fov = opts.fov || 0.62;
    this.minDist = opts.minDist || 0.05; this.maxDist = opts.maxDist || 1e4;
    this.goal = null;
    this.view = new Float32Array(16); this.proj = new Float32Array(16); this.vp = new Float32Array(16);
    this.eye = [0, 0, 0];
    this.home = this.snapshot();
  }
  Camera.prototype.snapshot = function () {
    return { target: this.target.slice(), yaw: this.yaw, pitch: this.pitch, dist: this.dist };
  };
  Camera.prototype.set = function (s) {
    this.target = s.target.slice(); this.yaw = s.yaw; this.pitch = s.pitch; this.dist = s.dist; this.goal = null;
  };
  Camera.prototype.flyTo = function (s) { this.goal = { target: s.target.slice(), yaw: s.yaw, pitch: s.pitch, dist: s.dist }; };
  Camera.prototype.step = function (dt) {
    if (!this.goal) return false;
    var g = this.goal, k = 1 - Math.exp(-dt * 6), done = true, i;
    var dy = ((g.yaw - this.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    this.yaw += dy * k; if (Math.abs(dy) > 1e-3) done = false;
    this.pitch += (g.pitch - this.pitch) * k; if (Math.abs(g.pitch - this.pitch) > 1e-3) done = false;
    this.dist += (g.dist - this.dist) * k; if (Math.abs(g.dist - this.dist) > 1e-3 * g.dist) done = false;
    for (i = 0; i < 3; i++) { this.target[i] += (g.target[i] - this.target[i]) * k; if (Math.abs(g.target[i] - this.target[i]) > 1e-3 * g.dist) done = false; }
    if (done) this.goal = null;
    return true;
  };
  Camera.prototype.update = function (aspect, radius) {
    var cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.eye[0] = this.target[0] + this.dist * cp * Math.cos(this.yaw);
    this.eye[1] = this.target[1] + this.dist * cp * Math.sin(this.yaw);
    this.eye[2] = this.target[2] + this.dist * sp;
    lookAt(this.view, this.eye, this.target, [0, 0, 1]);
    var far = this.dist + radius * 2.5, near = Math.max(far / 4000, this.dist * 0.02, 0.005);
    this.near = near; this.far = far;
    perspective(this.proj, this.fov, aspect, near, far);
    mul(this.vp, this.proj, this.view);
  };

  var COMMON = [
    '#version 300 es',
    'precision highp float; precision highp int;',
    'uniform highp sampler2D u_pos;',
    'uniform lowp sampler2D u_colA; uniform lowp sampler2D u_colB; uniform lowp sampler2D u_wipe;',
    'uniform mat4 u_view; uniform mat4 u_proj;',
    'uniform float u_mix; uniform float u_wipeOn; uniform float u_fade;',
    'ivec2 tc(int i) { return ivec2(i & ' + (TEX_W - 1) + ', i >> 11); }',
    'vec4 pointColor(ivec2 t) {',
    '  vec4 a = texelFetch(u_colA, t, 0), b = texelFetch(u_colB, t, 0);',
    '  float w = texelFetch(u_wipe, t, 0).r;',
    '  float k = mix(u_mix, smoothstep(w - 0.03, w + 0.03, u_mix * 1.06 - 0.03), u_wipeOn);',
    '  return mix(a, b, k);',
    '}'
  ].join('\n');

  var POINT_VS = COMMON + '\n' + [
    'uniform lowp sampler2D u_norm; uniform float u_hasNorm;',
    'uniform float u_size; uniform float u_focal; uniform vec2 u_sizeClamp; uniform float u_alphaCut;',
    'out vec3 v_color;',
    'vec3 octDecode(vec2 e) { e = e * 2.0 - 1.0; vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y));',
    '  float t = clamp(-v.z, 0.0, 1.0); v.xy += vec2(v.x >= 0.0 ? -t : t, v.y >= 0.0 ? -t : t); return normalize(v); }',
    'void main() {',
    '  ivec2 t = tc(gl_VertexID);',
    '  vec4 p = texelFetch(u_pos, t, 0);',
    '  vec4 c = pointColor(t);',
    '  vec4 cam = u_view * vec4(p.xyz, 1.0);',
    '  gl_Position = u_proj * cam;',
    '  if (c.a < u_alphaCut) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; return; }',
    '  float shade = 1.0;',
    '  if (u_hasNorm > 0.5) { vec3 n = octDecode(texelFetch(u_norm, t, 0).rg);',
    '    vec3 nv = mat3(u_view) * n; shade = 0.66 + 0.34 * abs(nv.z) + 0.10 * max(0.0, n.z); }',
    '  v_color = c.rgb * min(shade, 1.08);',
    '  gl_PointSize = clamp(u_size * p.w * u_focal / max(-cam.z, 1e-4), u_sizeClamp.x, u_sizeClamp.y);',
    '}'
  ].join('\n');
  var POINT_FS = [
    '#version 300 es', 'precision highp float;',
    'in vec3 v_color; out vec4 o;',
    'void main() { vec2 d = gl_PointCoord * 2.0 - 1.0; if (dot(d, d) > 1.0) discard; o = vec4(v_color, 1.0); }'
  ].join('\n');

  var SPLAT_VS = COMMON + '\n' + [
    'uniform highp sampler2D u_covA; uniform highp sampler2D u_covB;',
    'uniform vec2 u_focal2; uniform vec2 u_viewport; uniform float u_splatScale;',
    'in highp uint a_index;',
    'out vec4 v_color; out vec2 v_xy;',
    'void main() {',
    '  ivec2 t = tc(int(a_index));',
    '  vec4 p = texelFetch(u_pos, t, 0);',
    '  vec4 cam = u_view * vec4(p.xyz, 1.0);',
    '  vec4 clip = u_proj * cam;',
    '  float lim = 1.3 * clip.w;',
    '  if (clip.w <= 0.0 || clip.z < -clip.w || abs(clip.x) > lim || abs(clip.y) > lim) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }',
    '  vec4 ca = texelFetch(u_covA, t, 0); vec4 cb = texelFetch(u_covB, t, 0);',
    '  mat3 V = mat3(ca.x, ca.y, ca.z, ca.y, ca.w, cb.x, ca.z, cb.x, cb.y) * u_splatScale;',
    '  float tz = -cam.z;',
    '  mat3 J = mat3(u_focal2.x / tz, 0.0, 0.0, 0.0, u_focal2.y / tz, 0.0, u_focal2.x * cam.x / (tz * tz), u_focal2.y * cam.y / (tz * tz), 0.0);',
    '  mat3 T = J * mat3(u_view);',
    '  mat3 c2 = T * V * transpose(T);',
    '  float a = c2[0][0] + 0.3, b = c2[0][1], d = c2[1][1] + 0.3;',
    '  float mid = 0.5 * (a + d), rad = length(vec2(0.5 * (a - d), b));',
    '  float l1 = mid + rad, l2 = max(mid - rad, 0.1);',
    '  vec2 dir = abs(b) < 1e-6 ? (a >= d ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) : normalize(vec2(b, l1 - a));',
    '  vec2 major = min(sqrt(2.0 * l1), 1024.0) * dir;',
    '  vec2 minor = min(sqrt(2.0 * l2), 1024.0) * vec2(dir.y, -dir.x);',
    '  vec2 q = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 4.0 - 2.0;',
    '  v_xy = q;',
    '  v_color = pointColor(t);',
    '  vec2 ndc = clip.xy / clip.w + (q.x * major + q.y * minor) * 2.0 / u_viewport;',
    '  gl_Position = vec4(ndc, clip.z / clip.w, 1.0);',
    '}'
  ].join('\n');
  var SPLAT_FS = [
    '#version 300 es', 'precision highp float;',
    'in vec4 v_color; in vec2 v_xy; out vec4 o;',
    'void main() { float A = -dot(v_xy, v_xy); if (A < -4.0) discard; float B = exp(A) * v_color.a; o = vec4(v_color.rgb * B, B); }'
  ].join('\n');

  var QUAD_VS = [
    '#version 300 es', 'out vec2 v_uv;',
    'void main() { vec2 p = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)); v_uv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }'
  ].join('\n');
  var EDL_FS = [
    '#version 300 es', 'precision highp float;',
    'uniform sampler2D u_color; uniform highp sampler2D u_depth; uniform vec2 u_px; uniform vec2 u_nearFar;',
    'uniform float u_strength; uniform float u_radius; uniform float u_fade;',
    'in vec2 v_uv; out vec4 o;',
    'float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * u_nearFar.x * u_nearFar.y / (u_nearFar.y + u_nearFar.x - z * (u_nearFar.y - u_nearFar.x)); }',
    'void main() {',
    '  float d = texture(u_depth, v_uv).r;',
    '  if (d >= 1.0) { o = vec4(0.0); return; }',
    '  float ld = log2(lin(d)), resp = 0.0;',
    '  for (int i = 0; i < 8; i++) {',
    '    float a = 0.7853982 * float(i); vec2 off = vec2(cos(a), sin(a)) * u_radius * u_px;',
    '    float dn = texture(u_depth, v_uv + off).r;',
    '    if (dn < 1.0) resp += max(0.0, ld - log2(lin(dn)));',
    '  }',
    '  float shade = exp(-resp * 0.125 * 10.0 * u_strength);',
    '  o = vec4(texture(u_color, v_uv).rgb * mix(0.3, 1.0, shade), 1.0) * u_fade;',
    '}'
  ].join('\n');

  function compile(gl, vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { program: p, u: u };
  }

  var SORT_SRC = [
    'var pos = {};',
    'onmessage = function (e) { var m = e.data;',
    '  if (m.type === "init") { pos[m.id] = m.positions; return; }',
    '  if (m.type === "drop") { delete pos[m.id]; return; }',
    '  var p = pos[m.id]; if (!p) return;',
    '  var n = p.length / 3, vx = m.dir[0], vy = m.dir[1], vz = m.dir[2];',
    '  var depth = new Float32Array(n), lo = Infinity, hi = -Infinity, i, d;',
    '  for (i = 0; i < n; i++) { d = p[3 * i] * vx + p[3 * i + 1] * vy + p[3 * i + 2] * vz; depth[i] = d; if (d < lo) lo = d; if (d > hi) hi = d; }',
    '  var scale = 65535 / Math.max(hi - lo, 1e-9), counts = new Uint32Array(65536), keys = new Uint16Array(n);',
    '  for (i = 0; i < n; i++) { var k = 65535 - ((depth[i] - lo) * scale | 0); keys[i] = k; counts[k]++; }',
    '  var sum = 0; for (i = 0; i < 65536; i++) { var c = counts[i]; counts[i] = sum; sum += c; }',
    '  var order = new Uint32Array(n); for (i = 0; i < n; i++) order[counts[keys[i]]++] = i;',
    '  postMessage({ id: m.id, stamp: m.stamp, order: order }, [order.buffer]);',
    '};'
  ].join('\n');
  var sharedSorter = null;
  function getSorter() {
    if (sharedSorter) return sharedSorter;
    var handlers = {}, worker = null, fallback = {}, pending = {};
    function sortHere(id, dir, stamp) {
      var p = fallback[id];
      if (!p) return;
      var n = p.length / 3, depth = new Float32Array(n), order = new Uint32Array(n), i;
      for (i = 0; i < n; i++) { depth[i] = p[3 * i] * dir[0] + p[3 * i + 1] * dir[1] + p[3 * i + 2] * dir[2]; order[i] = i; }
      order.sort(function (a, b) { return depth[b] - depth[a]; });
      setTimeout(function () { var h = handlers[id]; if (h) h({ id: id, stamp: stamp, order: order }); }, 0);
    }
    try {
      worker = new Worker(URL.createObjectURL(new Blob([SORT_SRC], { type: 'text/javascript' })));
      worker.onmessage = function (e) { delete pending[e.data.id]; var h = handlers[e.data.id]; if (h) h(e.data); };
      worker.onerror = function () {
        worker = null;
        Object.keys(pending).forEach(function (id) { var q = pending[id]; delete pending[id]; sortHere(id, q.dir, q.stamp); });
      };
    } catch (err) { worker = null; }
    sharedSorter = {
      init: function (id, positions, cb) {
        handlers[id] = cb; fallback[id] = positions;
        if (worker) worker.postMessage({ type: 'init', id: id, positions: positions.slice() });
      },
      sort: function (id, dir, stamp) {
        if (!worker) { sortHere(id, dir, stamp); return; }
        pending[id] = { dir: dir, stamp: stamp };
        worker.postMessage({ type: 'sort', id: id, dir: dir, stamp: stamp });
      },
      drop: function (id) { delete handlers[id]; delete fallback[id]; delete pending[id]; if (worker) worker.postMessage({ type: 'drop', id: id }); }
    };
    return sharedSorter;
  }
  var sorterIds = 0;

  function Viewer(container, opts) {
    opts = opts || {};
    this.container = container;
    this.opts = opts;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'chord-canvas';
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
    container.appendChild(this.canvas);
    this.panes = [];
    this.listeners = {};
    this.pixelRatioCap = opts.pixelRatio || 2;
    this.quality = 1;
    this.visible = true;
    this.dirty = true;
    this.alive = true;
    this.lastTime = 0;
    this.slow = 0;
    this._initGL();
    this._bindInput();
    var self = this;
    this._ro = new ResizeObserver(function () { self.dirty = true; });
    this._ro.observe(container);
    this._io = new IntersectionObserver(function (entries) {
      self.visible = entries[0].isIntersecting; if (self.visible) { self.dirty = true; self._kick(); }
    }, { rootMargin: '120px' });
    this._io.observe(container);
    this._frame = this._frame.bind(this);
    this._kick();
  }

  Viewer.prototype._initGL = function () {
    var gl = this.canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.pPoint = compile(gl, POINT_VS, POINT_FS);
    this.pSplat = compile(gl, SPLAT_VS, SPLAT_FS);
    this.pEdl = compile(gl, QUAD_VS, EDL_FS);
    this.emptyVao = gl.createVertexArray();
    this.fbo = null;
    var self = this;
    this.canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', function () { self.lost = false; self._emit('contextrestored'); });
  };

  Viewer.prototype.on = function (name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); return this; };
  Viewer.prototype._emit = function (name, payload) { var l = this.listeners[name]; if (l) for (var i = 0; i < l.length; i++) l[i](payload); };
  Viewer.prototype._kick = function () { if (!this._raf && this.alive) this._raf = requestAnimationFrame(this._frame); };
  Viewer.prototype.invalidate = function () { this.dirty = true; this._kick(); };

  function dataTexture(gl, internal, format, type, width, height, data) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function padded(Type, n, comps) {
    var rows = Math.max(1, Math.ceil(n / TEX_W));
    return { data: new Type(rows * TEX_W * comps), rows: rows };
  }

  Viewer.prototype.createGeometry = function (pack, opts) {
    var sub = opts && opts.pos ? opts : null;
    var gl = this.gl, m = pack.meta, n = sub ? sub.count : m.count, q = pack.get(sub ? sub.pos : 'pos'), i;
    var P = padded(Float32Array, n, 4), positions = new Float32Array(n * 3);
    var s = m.extent / 65535, o = m.origin, c = (opts && opts.center) || m.center;
    var radius = sub ? sub.radius : (m.pointRadius || 0.01);
    var sizes = null;
    for (i = 0; i < n; i++) {
      var x = q[3 * i] * s + o[0] - c[0], y = q[3 * i + 1] * s + o[1] - c[1], z = q[3 * i + 2] * s + o[2] - c[2];
      positions[3 * i] = x; positions[3 * i + 1] = y; positions[3 * i + 2] = z;
      P.data[4 * i] = x; P.data[4 * i + 1] = y; P.data[4 * i + 2] = z; P.data[4 * i + 3] = sizes ? sizes[i] / 64 : 1;
    }
    var geo = { pack: pack, count: n, rows: P.rows, positions: positions, radius: radius, sceneRadius: m.radius, splats: false };
    geo.posTex = dataTexture(gl, gl.RGBA32F, gl.RGBA, gl.FLOAT, TEX_W, P.rows, P.data);
    if (sub) return geo;
    if (pack.has('normal')) {
      var nn = pack.get('normal'), N = padded(Uint8Array, n, 2);
      N.data.set(nn);
      geo.normTex = dataTexture(gl, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, TEX_W, N.rows, N.data);
    }
    if (pack.has('scale')) {
      var sc = pack.get('scale'), qt = pack.get('quat'), A = padded(Float32Array, n, 4), B = padded(Float32Array, n, 4);
      var smin = m.scaleLog[0], srange = m.scaleLog[1] - m.scaleLog[0];
      for (i = 0; i < n; i++) {
        var sx = Math.exp(smin + sc[3 * i] / 255 * srange), sy = Math.exp(smin + sc[3 * i + 1] / 255 * srange), sz = Math.exp(smin + sc[3 * i + 2] / 255 * srange);
        var w = qt[4 * i] / 127.5 - 1, qx = qt[4 * i + 1] / 127.5 - 1, qy = qt[4 * i + 2] / 127.5 - 1, qz = qt[4 * i + 3] / 127.5 - 1;
        var ql = 1 / (Math.hypot(w, qx, qy, qz) || 1); w *= ql; qx *= ql; qy *= ql; qz *= ql;
        var r00 = 1 - 2 * (qy * qy + qz * qz), r01 = 2 * (qx * qy - w * qz), r02 = 2 * (qx * qz + w * qy);
        var r10 = 2 * (qx * qy + w * qz), r11 = 1 - 2 * (qx * qx + qz * qz), r12 = 2 * (qy * qz - w * qx);
        var r20 = 2 * (qx * qz - w * qy), r21 = 2 * (qy * qz + w * qx), r22 = 1 - 2 * (qx * qx + qy * qy);
        var m00 = r00 * sx, m01 = r01 * sy, m02 = r02 * sz, m10 = r10 * sx, m11 = r11 * sy, m12 = r12 * sz, m20 = r20 * sx, m21 = r21 * sy, m22 = r22 * sz;
        A.data[4 * i] = m00 * m00 + m01 * m01 + m02 * m02;
        A.data[4 * i + 1] = m00 * m10 + m01 * m11 + m02 * m12;
        A.data[4 * i + 2] = m00 * m20 + m01 * m21 + m02 * m22;
        A.data[4 * i + 3] = m10 * m10 + m11 * m11 + m12 * m12;
        B.data[4 * i] = m10 * m20 + m11 * m21 + m12 * m22;
        B.data[4 * i + 1] = m20 * m20 + m21 * m21 + m22 * m22;
      }
      geo.covATex = dataTexture(gl, gl.RGBA32F, gl.RGBA, gl.FLOAT, TEX_W, A.rows, A.data);
      geo.covBTex = dataTexture(gl, gl.RGBA32F, gl.RGBA, gl.FLOAT, TEX_W, B.rows, B.data);
      geo.splats = true;
      geo.sortId = 'g' + (++sorterIds);
      geo.indexBuf = gl.createBuffer();
      var ident = new Uint32Array(n); for (i = 0; i < n; i++) ident[i] = i;
      gl.bindBuffer(gl.ARRAY_BUFFER, geo.indexBuf); gl.bufferData(gl.ARRAY_BUFFER, ident, gl.DYNAMIC_DRAW);
      geo.vao = gl.createVertexArray();
      gl.bindVertexArray(geo.vao);
      gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(0, 1);
      gl.bindVertexArray(null);
      var self = this;
      geo.sortStamp = 0; geo.sortBusy = false; geo.sortDir = null; geo.sortWanted = null;
      getSorter().init(geo.sortId, positions, function (msg) {
        if (!self.alive) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, geo.indexBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, msg.order);
        geo.sortBusy = false; geo.sorted = true; self.dirty = true; self._kick();
        if (geo.sortWanted) { var d = geo.sortWanted; geo.sortWanted = null; self._requestSort(geo, d); }
      });
    }
    return geo;
  };

  Viewer.prototype._requestSort = function (geo, dir) {
    if (geo.sortBusy) { geo.sortWanted = dir; return; }
    geo.sortBusy = true; geo.sortDir = dir;
    getSorter().sort(geo.sortId, dir, ++geo.sortStamp);
  };

  Viewer.prototype.destroyGeometry = function (geo) {
    var gl = this.gl;
    ['posTex', 'normTex', 'covATex', 'covBTex'].forEach(function (k) { if (geo[k]) gl.deleteTexture(geo[k]); });
    if (geo.indexBuf) gl.deleteBuffer(geo.indexBuf);
    if (geo.vao) gl.deleteVertexArray(geo.vao);
    if (geo.sortId) getSorter().drop(geo.sortId);
  };

  Viewer.prototype.fitDistance = function (pane, half, margin) {
    var cam = pane.camera, r = this.container.getBoundingClientRect();
    var aspect = Math.max(0.2, (pane.rect.w * r.width) / Math.max(1, pane.rect.h * r.height));
    var ty = Math.tan(cam.fov / 2) * (margin || 0.92), tx = ty * aspect;
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    var f = [-cp * cy, -cp * sy, -sp];
    var rt = [-sy, cy, 0];
    var up = [-sp * cy, -sp * sy, cp];
    var best = 0;
    for (var i = 0; i < 8; i++) {
      var x = (i & 1 ? 1 : -1) * half[0], y = (i & 2 ? 1 : -1) * half[1], z = (i & 4 ? 1 : -1) * half[2];
      var along = x * f[0] + y * f[1] + z * f[2];
      var sx = Math.abs(x * rt[0] + y * rt[1]), su = Math.abs(x * up[0] + y * up[1] + z * up[2]);
      best = Math.max(best, along + sx / tx, along + su / ty);
    }
    return best;
  };

  Viewer.prototype.fitPoints = function (pane, geo, margin, turn) {
    var cam = pane.camera, r = this.container.getBoundingClientRect();
    var aspect = Math.max(0.2, (pane.rect.w * r.width) / Math.max(1, pane.rect.h * r.height));
    var ty = Math.tan(cam.fov / 2) / (margin || 1.06), tx = ty * aspect;
    var P = geo.positions, n = geo.count, stride = Math.max(1, Math.floor(n / 5000)), m = Math.ceil(n / stride);
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), need = new Float32Array(m), best = 0, offsets = [0], k;
    if (turn === true) { offsets = []; for (k = 0; k < 12; k++) offsets.push(k * Math.PI / 6); }
    else if (turn > 0) { offsets = []; for (k = -3; k <= 3; k++) offsets.push(turn * k / 3); }
    for (k = 0; k < offsets.length; k++) {
      var yaw = cam.yaw + offsets[k], cy = Math.cos(yaw), sy = Math.sin(yaw), j = 0;
      for (var i = 0; i < n; i += stride) {
        var x = P[3 * i] - cam.target[0], y = P[3 * i + 1] - cam.target[1], z = P[3 * i + 2] - cam.target[2];
        var depth = -(x * cp * cy + y * cp * sy + z * sp);
        var side = Math.abs(-x * sy + y * cy), up = Math.abs(-x * sp * cy - y * sp * sy + z * cp);
        need[j++] = Math.max(side / tx, up / ty) - depth;
      }
      var sorted = Array.prototype.slice.call(need, 0, j).sort(function (a, b) { return a - b; });
      best = Math.max(best, sorted[Math.min(j - 1, Math.floor(j * 0.995))]);
    }
    return best;
  };

  Viewer.prototype.addPane = function (opts) {
    opts = opts || {};
    var pane = {
      rect: opts.rect || { x: 0, y: 0, w: 1, h: 1 },
      camera: opts.camera || new Camera(opts.view),
      geo: null, colA: null, colB: null, wipe: null,
      mix: 0, wipeOn: 0, fade: 1, anim: null,
      mode: opts.mode || 'auto', autoRotate: opts.autoRotate || 0,
      pointScale: opts.pointScale || 1, splatScale: 1, edl: opts.edl != null ? opts.edl : 1,
      interactive: opts.interactive !== false
    };
    this.panes.push(pane);
    return pane;
  };

  Viewer.prototype.setGeometry = function (pane, geo) {
    var gl = this.gl;
    pane.geo = geo;
    ['colA', 'colB', 'wipe'].forEach(function (k) { if (pane[k]) { gl.deleteTexture(pane[k]); pane[k] = null; } });
    var zero = new Uint8Array(geo.rows * TEX_W * 4);
    pane.colA = dataTexture(gl, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, TEX_W, geo.rows, zero);
    pane.colB = dataTexture(gl, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, TEX_W, geo.rows, zero);
    pane.wipe = dataTexture(gl, gl.R8, gl.RED, gl.UNSIGNED_BYTE, TEX_W, geo.rows, new Uint8Array(geo.rows * TEX_W));
    pane.buf = new Uint8Array(geo.rows * TEX_W * 4);
    pane.mix = 0; pane.anim = null;
    this.invalidate();
  };

  function upload(gl, tex, rows, data, format) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX_W, rows, format, gl.UNSIGNED_BYTE, data);
  }

  Viewer.prototype.setColors = function (pane, rgba, opts) {
    opts = opts || {};
    var gl = this.gl, geo = pane.geo;
    pane.buf.set(rgba.length === pane.buf.length ? rgba : rgba.subarray(0, geo.count * 4));
    if (!opts.duration) {
      upload(gl, pane.colA, geo.rows, pane.buf, gl.RGBA);
      upload(gl, pane.colB, geo.rows, pane.buf, gl.RGBA);
      pane.mix = 0; pane.anim = null; pane.wipeOn = 0;
    } else {
      if (pane.anim || pane.mix > 0) {
        var t = pane.colA; pane.colA = pane.colB; pane.colB = t;
      }
      upload(gl, pane.colB, geo.rows, pane.buf, gl.RGBA);
      if (opts.wipe) {
        var w = new Uint8Array(geo.rows * TEX_W); w.set(opts.wipe);
        upload(gl, pane.wipe, geo.rows, w, gl.RED);
      }
      pane.wipeOn = opts.wipe ? 1 : 0;
      pane.mix = 0;
      pane.anim = { t: 0, duration: opts.duration, ease: opts.ease || 'inout', done: opts.done };
    }
    this.invalidate();
  };

  Viewer.prototype._resize = function () {
    var r = this.container.getBoundingClientRect();
    var dpr = Math.min(global.devicePixelRatio || 1, this.pixelRatioCap) * this.quality;
    var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    this.cssW = r.width; this.cssH = r.height;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      if (this.fbo) { var gl = this.gl; gl.deleteFramebuffer(this.fbo.fb); gl.deleteTexture(this.fbo.color); gl.deleteTexture(this.fbo.depth); this.fbo = null; }
    }
  };

  Viewer.prototype._ensureFbo = function () {
    if (this.fbo) return this.fbo;
    var gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    var color = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, color);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var depth = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbo = { fb: fb, color: color, depth: depth };
    return this.fbo;
  };

  function paneMode(pane) { return pane.mode === 'auto' ? (pane.geo && pane.geo.splats ? 'splats' : 'points') : pane.mode; }
  Viewer.paneMode = paneMode;

  Viewer.prototype._viewport = function (pane) {
    var W = this.canvas.width, H = this.canvas.height, r = pane.rect;
    var x = Math.round(r.x * W), w = Math.round(r.w * W), h = Math.round(r.h * H), y = H - Math.round(r.y * H) - h;
    return [x, y, w, h];
  };
  Viewer.prototype._scissor = function (pane) {
    var gl = this.gl, W = this.canvas.width, H = this.canvas.height, r = pane.clip || pane.rect;
    var x0 = Math.round(Math.max(0, r.x) * W), x1 = Math.round(Math.min(1, r.x + r.w) * W);
    var y0 = Math.round(Math.max(0, r.y) * H), y1 = Math.round(Math.min(1, r.y + r.h) * H);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x0, H - y1, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
  };

  Viewer.prototype._frame = function (now) {
    this._raf = 0;
    if (!this.alive) return;
    var real = (now - (this.lastTime || now)) / 1000, dt = Math.min(0.1, real); this.lastTime = now;
    if (!this.visible || this.lost) return;
    var animating = false, i, pane;
    var stepped = [];
    for (i = 0; i < this.panes.length; i++) {
      pane = this.panes[i];
      if (stepped.indexOf(pane.camera) < 0) {
        stepped.push(pane.camera);
        if (pane.camera.step(dt)) animating = true;
        if (pane.autoRotate && !this.dragging && !pane.camera.goal && !this.paused) {
          if (pane.sway) {
            pane.sway.phase += pane.autoRotate * dt / pane.sway.amplitude;
            pane.camera.yaw = pane.sway.center + pane.sway.amplitude * Math.sin(pane.sway.phase);
          } else pane.camera.yaw += pane.autoRotate * dt;
          animating = true;
        }
      }
      if (pane.anim) {
        pane.anim.t += (pane.anim.started ? Math.min(real, 0.5) : 0) / pane.anim.duration; pane.anim.started = true;
        var t = Math.min(1, pane.anim.t);
        pane.mix = pane.anim.ease === 'linear' ? t : t * t * (3 - 2 * t);
        if (t >= 1) {
          var done = pane.anim.done; pane.anim = null; pane.mix = 0; pane.wipeOn = 0;
          var tmp = pane.colA; pane.colA = pane.colB; pane.colB = tmp;
          upload(this.gl, pane.colB, pane.geo.rows, pane.buf, this.gl.RGBA);
          if (done) done();
        }
        animating = true;
      }
    }
    if (this.dirty || animating) {
      var start = performance.now();
      this._draw();
      this.dirty = false;
      this._emit('frame', { animating: animating });
      if (animating || this.dragging) {
        var cost = performance.now() - start;
        this.slow = dt > 0.045 ? this.slow + 1 : Math.max(0, this.slow - 1);
        if (this.slow > 20 && this.quality > 0.5) { this.quality *= 0.8; this.slow = 0; this.dirty = true; }
      }
    }
    if (animating || this.dirty) this._kick();
  };

  Viewer.prototype._draw = function () {
    var gl = this.gl, i, pane, vp, mode;
    this._resize();
    var anyPoints = false;
    for (i = 0; i < this.panes.length; i++) {
      pane = this.panes[i];
      if (!pane.geo) continue;
      if (!pane.hidden && paneMode(pane) === 'points') anyPoints = true;
    }
    gl.bindVertexArray(this.emptyVao);
    if (anyPoints) {
      var fbo = this._ensureFbo();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.fb);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
      gl.useProgram(this.pPoint.program);
      for (i = 0; i < this.panes.length; i++) {
        pane = this.panes[i];
        if (!pane.geo || pane.hidden || paneMode(pane) !== 'points') continue;
        this._drawPoints(pane);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (anyPoints) {
      var u = this.pEdl.u;
      gl.useProgram(this.pEdl.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbo.color); gl.uniform1i(u.u_color, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fbo.depth); gl.uniform1i(u.u_depth, 1);
      gl.uniform2f(u.u_px, 1 / this.canvas.width, 1 / this.canvas.height);
      gl.enable(gl.SCISSOR_TEST);
      for (i = 0; i < this.panes.length; i++) {
        pane = this.panes[i];
        if (!pane.geo || pane.hidden || paneMode(pane) !== 'points') continue;
        this._scissor(pane);
        gl.uniform2f(u.u_nearFar, pane.nearFar[0], pane.nearFar[1]);
        gl.uniform1f(u.u_strength, pane.edl); gl.uniform1f(u.u_radius, 1.4 * this.canvas.height / Math.max(1, this.cssH));
        gl.uniform1f(u.u_fade, pane.fade);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.SCISSOR_TEST);
    }
    for (i = 0; i < this.panes.length; i++) {
      pane = this.panes[i];
      if (!pane.geo || pane.hidden || paneMode(pane) !== 'splats') continue;
      this._drawSplats(pane);
    }
    gl.bindVertexArray(null);
  };

  Viewer.prototype._bindCommon = function (prog, pane) {
    var gl = this.gl, u = prog.u, geo = pane.geo;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, geo.posTex); gl.uniform1i(u.u_pos, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pane.colA); gl.uniform1i(u.u_colA, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, pane.colB); gl.uniform1i(u.u_colB, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, pane.wipe); gl.uniform1i(u.u_wipe, 3);
    gl.uniformMatrix4fv(u.u_view, false, pane.camera.view);
    gl.uniformMatrix4fv(u.u_proj, false, pane.camera.proj);
    gl.uniform1f(u.u_mix, pane.mix); gl.uniform1f(u.u_wipeOn, pane.wipeOn);
    if (u.u_fade) gl.uniform1f(u.u_fade, pane.fade);
  };

  Viewer.prototype._drawPoints = function (pane) {
    var gl = this.gl, u = this.pPoint.u, geo = pane.geo, vp = this._viewport(pane);
    pane.camera.update(vp[2] / Math.max(1, vp[3]), geo.sceneRadius);
    pane.nearFar = [pane.camera.near, pane.camera.far];
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    this._scissor(pane);
    this._bindCommon(this.pPoint, pane);
    var hasNorm = geo.normTex && pane.shading !== false;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, geo.normTex || geo.posTex); gl.uniform1i(u.u_norm, 4);
    gl.uniform1f(u.u_hasNorm, hasNorm ? 1 : 0);
    var focal = pane.camera.proj[5] * vp[3] * 0.5, scale = this.canvas.height / Math.max(1, this.cssH);
    gl.uniform1f(u.u_focal, focal);
    gl.uniform1f(u.u_size, 2 * geo.radius * pane.pointScale);
    gl.uniform2f(u.u_sizeClamp, 1.6 * scale, 48 * scale);
    gl.uniform1f(u.u_alphaCut, pane.alphaCut != null ? pane.alphaCut : 0.02);
    gl.drawArrays(gl.POINTS, 0, geo.count);
    gl.disable(gl.SCISSOR_TEST);
  };

  Viewer.prototype._drawSplats = function (pane) {
    var gl = this.gl, u = this.pSplat.u, geo = pane.geo, vp = this._viewport(pane), cam = pane.camera;
    cam.update(vp[2] / Math.max(1, vp[3]), geo.sceneRadius);
    var fx = cam.target[0] - cam.eye[0], fy = cam.target[1] - cam.eye[1], fz = cam.target[2] - cam.eye[2];
    var fl = 1 / Math.hypot(fx, fy, fz); fx *= fl; fy *= fl; fz *= fl;
    var d = geo.sortDir;
    if (!d || d[0] * fx + d[1] * fy + d[2] * fz < 0.999) this._requestSort(geo, [fx, fy, fz]);
    if (!geo.sorted) return;
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    this._scissor(pane);
    gl.useProgram(this.pSplat.program);
    this._bindCommon(this.pSplat, pane);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, geo.covATex); gl.uniform1i(u.u_covA, 4);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, geo.covBTex); gl.uniform1i(u.u_covB, 5);
    gl.uniform2f(u.u_focal2, cam.proj[0] * vp[2] * 0.5, cam.proj[5] * vp[3] * 0.5);
    gl.uniform2f(u.u_viewport, vp[2], vp[3]);
    gl.uniform1f(u.u_splatScale, pane.splatScale * pane.splatScale);
    gl.bindVertexArray(geo.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, geo.indexBuf);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, geo.count);
    gl.bindVertexArray(this.emptyVao);
    gl.disable(gl.SCISSOR_TEST);
  };

  Viewer.prototype.paneAt = function (clientX, clientY) {
    var r = this.canvas.getBoundingClientRect(), x = (clientX - r.left) / r.width, y = (clientY - r.top) / r.height;
    for (var i = this.panes.length - 1; i >= 0; i--) {
      var q = this.panes[i].clip || this.panes[i].rect;
      if (this.panes[i].hidden) continue;
      if (x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) return this.panes[i];
    }
    return null;
  };

  Viewer.prototype.pick = function (clientX, clientY, pane, accept, radiusPx) {
    pane = pane || this.paneAt(clientX, clientY);
    if (!pane || !pane.geo) return -1;
    var r = this.canvas.getBoundingClientRect(), q = pane.rect;
    var pw = q.w * r.width, ph = q.h * r.height;
    pane.camera.update(pw / Math.max(1, ph), pane.geo.sceneRadius);
    var mx = clientX - r.left - q.x * r.width, my = clientY - r.top - q.y * r.height;
    var m = pane.camera.vp, P = pane.geo.positions, n = pane.geo.count;
    var rad = radiusPx || 9, rad2 = rad * rad, best = -1, bestDepth = Infinity, bestD2 = Infinity;
    var hx = pw * 0.5, hy = ph * 0.5;
    var cand = this._cand || (this._cand = new Int32Array(4096)), nc = 0;
    for (var i = 0; i < n; i++) {
      if (accept && !accept[i]) continue;
      var x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
      var w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w <= 1e-6) continue;
      var sx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w * hx + hx - mx;
      if (sx > rad || sx < -rad) continue;
      var sy = hy - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * hy - my;
      var d2 = sx * sx + sy * sy;
      if (d2 > rad2) continue;
      if (w < bestDepth) bestDepth = w;
      if (nc < 4096) cand[nc++] = i;
    }
    if (!nc) return -1;
    var tol = bestDepth * 1.03 + 0.01;
    for (var k = 0; k < nc; k++) {
      i = cand[k]; x = P[3 * i]; y = P[3 * i + 1]; z = P[3 * i + 2];
      w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w > tol) continue;
      sx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w * hx + hx - mx;
      sy = hy - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * hy - my;
      d2 = sx * sx + sy * sy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return best;
  };

  Viewer.prototype.project = function (pane, index) {
    var q = pane.rect, W = this.cssW || 1, H = this.cssH || 1;
    pane.camera.update((q.w * W) / Math.max(1, q.h * H), pane.geo.sceneRadius);
    var P = pane.geo.positions, m = pane.camera.vp, x = P[3 * index], y = P[3 * index + 1], z = P[3 * index + 2];
    var w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 1e-6) return null;
    return [q.x * W + ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * q.w * W,
            q.y * H + (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * q.h * H];
  };

  Viewer.prototype._bindInput = function () {
    var self = this, el = this.canvas, pointers = new Map(), active = null, moved = 0, pinch = 0, hoverRaf = 0, lastHover = null;
    function linked(pane) {
      if (!self.linkCameras) return [pane];
      var seen = [], out = [];
      self.panes.forEach(function (p) { if (p.interactive && seen.indexOf(p.camera) < 0) { seen.push(p.camera); out.push(p); } });
      return out;
    }
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('pointerdown', function (e) {
      var pane = self.paneAt(e.clientX, e.clientY);
      if (!pane || !pane.interactive) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      active = pane; moved = 0; self.dragging = true; self.engaged = true;
      self.pan = e.button === 2 || e.button === 1 || e.shiftKey;
      if (pointers.size === 2) { var v = Array.from(pointers.values()); pinch = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); }
      self._emit('interact', { pane: pane });
      self._kick();
    });
    el.addEventListener('pointermove', function (e) {
      var p = pointers.get(e.pointerId);
      if (!p || !active) {
        if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
          lastHover = e;
          if (!hoverRaf) hoverRaf = requestAnimationFrame(function () { hoverRaf = 0; if (lastHover && !self.dragging) self._emit('hover', { x: lastHover.clientX, y: lastHover.clientY, pane: self.paneAt(lastHover.clientX, lastHover.clientY) }); });
        }
        return;
      }
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      var cams = linked(active).map(function (q) { return q.camera; });
      if (pointers.size === 2) {
        var v = Array.from(pointers.values()), dist = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
        if (pinch > 0) cams.forEach(function (c) { c.goal = null; c.dist = Math.min(c.maxDist, Math.max(c.minDist, c.dist * pinch / Math.max(dist, 1))); });
        pinch = dist;
      } else if (self.pan) {
        cams.forEach(function (c) {
          c.goal = null;
          var k = c.dist * Math.tan(c.fov / 2) * 2 / Math.max(1, self.cssH || 1) / Math.max(0.05, active.rect.h);
          var v = c.view;
          for (var i = 0; i < 3; i++) c.target[i] += (-dx * v[i * 4] + dy * v[i * 4 + 1]) * k;
        });
      } else {
        cams.forEach(function (c) {
          c.goal = null;
          c.yaw -= dx * 0.0085;
          c.pitch = Math.min(1.553, Math.max(-1.2, c.pitch + dy * 0.0085));
        });
      }
      self.dirty = true; self._kick();
    });
    function release(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        self.dragging = false;
        if (moved < 5 && active) self._emit('click', { x: e.clientX, y: e.clientY, pane: active, shift: e.shiftKey });
        active = null;
      }
      pinch = 0;
    }
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', function () { lastHover = null; self._emit('leave', {}); });
    el.addEventListener('wheel', function (e) {
      var pane = self.paneAt(e.clientX, e.clientY);
      if (!pane || !pane.interactive) return;
      if (!(e.ctrlKey || e.metaKey || self.wheelZoom === 'always' || (self.wheelZoom === 'engaged' && self.engaged))) { self._emit('wheelhint', {}); return; }
      e.preventDefault();
      var f = Math.exp((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0016);
      linked(pane).forEach(function (q) { var c = q.camera; c.goal = null; c.dist = Math.min(c.maxDist, Math.max(c.minDist, c.dist * f)); });
      self.dirty = true; self._kick();
    }, { passive: false });
    el.addEventListener('dblclick', function (e) {
      var pane = self.paneAt(e.clientX, e.clientY);
      if (pane && pane.interactive) linked(pane).forEach(function (q) { q.camera.flyTo(q.camera.home); });
      self._kick();
    });
    el.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var pane = null, i;
      for (i = 0; i < self.panes.length && !pane; i++) if (self.panes[i].interactive && !self.panes[i].hidden && self.panes[i].geo) pane = self.panes[i];
      if (!pane) return;
      var cams = linked(pane).map(function (q) { return q.camera; }), k = e.key;
      function each(fn) { cams.forEach(function (c) { c.goal = null; fn(c); }); }
      if (k === 'ArrowLeft') each(function (c) { c.yaw -= 0.12; });
      else if (k === 'ArrowRight') each(function (c) { c.yaw += 0.12; });
      else if (k === 'ArrowUp') each(function (c) { c.pitch = Math.min(1.553, c.pitch + 0.08); });
      else if (k === 'ArrowDown') each(function (c) { c.pitch = Math.max(-1.2, c.pitch - 0.08); });
      else if (k === '+' || k === '=') each(function (c) { c.dist = Math.max(c.minDist, c.dist * 0.87); });
      else if (k === '-' || k === '_') each(function (c) { c.dist = Math.min(c.maxDist, c.dist / 0.87); });
      else if (k === 'Home') cams.forEach(function (c) { c.flyTo(c.home); });
      else if (k === 'Enter' || k === ' ' || k === 'Escape') {
        if (!self.listeners.key || !self.listeners.key.length) return;
        self._emit('key', { key: k });
      } else return;
      e.preventDefault();
      self.engaged = true;
      self._emit('interact', { pane: pane, key: true });
      self.dirty = true; self._kick();
    });
  };

  Viewer.prototype.enableKeyboard = function (label) {
    var el = this.canvas;
    el.tabIndex = 0;
    el.setAttribute('role', 'application');
    el.setAttribute('aria-roledescription', '3D view');
    if (label) el.setAttribute('aria-label', label);
  };

  Viewer.prototype.zoom = function (factor, pane) {
    var list = pane ? [pane] : this.panes;
    list.forEach(function (q) { var c = q.camera, s = c.goal || c.snapshot(); c.flyTo({ target: s.target, yaw: s.yaw, pitch: s.pitch, dist: Math.min(c.maxDist, Math.max(c.minDist, s.dist * factor)) }); });
    this._kick();
  };

  Viewer.prototype.dispose = function () {
    this.alive = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._ro.disconnect(); this._io.disconnect();
    var seen = [], self = this;
    this.panes.forEach(function (p) { if (p.geo && seen.indexOf(p.geo) < 0) { seen.push(p.geo); self.destroyGeometry(p.geo); } });
    var ext = this.gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  };

  CHORD.Viewer = Viewer;
  CHORD.Camera = Camera;
  CHORD.TEX_W = TEX_W;
})(window);
