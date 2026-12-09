(function (global) {
  'use strict';
  var C = global.CHORD;
  var HOVER = [255, 106, 0];
  var PINS = [[37, 99, 235], [219, 39, 119], [5, 150, 105], [124, 58, 237], [202, 138, 4], [8, 145, 178], [220, 38, 38], [101, 163, 13]];
  var NONE = [198, 203, 211];
  var NO_MASK = 65535;

  function alphaOf(pack) { return pack.has('opacity') ? pack.get('opacity') : null; }
  function lumOf(pack) {
    if (pack._lum) return pack._lum;
    var rgb = pack.get('rgb'), n = pack.meta.count, lum = new Uint8Array(n);
    for (var i = 0; i < n; i++) lum[i] = (rgb[3 * i] * 77 + rgb[3 * i + 1] * 150 + rgb[3 * i + 2] * 29) >> 8;
    return (pack._lum = lum);
  }
  function rgba(pack, name) {
    var n = pack.meta.count, src = pack.get(name), a = alphaOf(pack), out = new Uint8Array(n * 4);
    for (var i = 0; i < n; i++) { out[4 * i] = src[3 * i]; out[4 * i + 1] = src[3 * i + 1]; out[4 * i + 2] = src[3 * i + 2]; out[4 * i + 3] = a ? a[i] : 255; }
    return out;
  }
  function labels(pack, labelName, colorName) {
    var n = pack.meta.count, lab = pack.get(labelName), col = pack.get(colorName), lum = lumOf(pack), a = alphaOf(pack), pal = C.PALETTE, out = new Uint8Array(n * 4);
    for (var i = 0; i < n; i++) {
      var l = lab[i], c = l ? pal[col[l - 1] % pal.length] : NONE;
      var k = a ? (l ? 0.6 + 0.4 * lum[i] / 255 : 0.78 + 0.22 * lum[i] / 255) : 1;
      out[4 * i] = c[0] * k; out[4 * i + 1] = c[1] * k; out[4 * i + 2] = c[2] * k; out[4 * i + 3] = a ? a[i] : 255;
    }
    return out;
  }
  function wash(normal) {
    var n = normal.length >> 2, dim = new Uint8Array(n * 4);
    for (var i = 0; i < n; i++) {
      var g = (normal[4 * i] * 77 + normal[4 * i + 1] * 150 + normal[4 * i + 2] * 29) >> 8;
      dim[4 * i] = normal[4 * i] * 0.26 + g * 0.2 + 122; dim[4 * i + 1] = normal[4 * i + 1] * 0.26 + g * 0.2 + 124; dim[4 * i + 2] = normal[4 * i + 2] * 0.26 + g * 0.2 + 128; dim[4 * i + 3] = normal[4 * i + 3];
    }
    return dim;
  }
  C.paint = { rgba: rgba, labels: labels, wash: wash, lum: lumOf, alpha: alphaOf, HOVER: HOVER, NONE: NONE };

  function SceneView(host, opts) {
    this.host = host;
    this.opts = opts || {};
    this.viewer = new C.Viewer(host, { pixelRatio: this.opts.pixelRatio || 2 });
    this.pane = this.viewer.addPane({ autoRotate: this.opts.autoRotate || 0 });
    this.pack = null;
    this.layer = 'rgb';
    this.layers = {};
    this.hoverMask = -1; this.hoverSeed = -1;
    this.pins = [];
    this.pinCount = 0;
    var self = this;
    this.viewer.on('hover', function (e) { self._hover(e.x, e.y); });
    this.viewer.on('leave', function () { if (!self.scripted) self._setHover(-1, -1); });
    this.viewer.on('click', function (e) { self._click(e.x, e.y); });
    this.viewer.on('interact', function () { if (self.opts.onInteract) self.opts.onInteract(); });
    this.viewer.on('key', function (e) { self._key(e.key); });
    this.viewer.on('frame', function () { self._placeMarks(); });
  }

  SceneView.prototype.describe = function (label) { this.viewer.enableKeyboard(label); };

  SceneView.prototype.setPack = function (pack, view) {
    var v = this.viewer, m = pack.meta;
    if (this.geo) v.destroyGeometry(this.geo);
    this.pack = pack;
    this.geo = v.createGeometry(pack);
    this.layers = {};
    this.pins = []; this.pinCount = 0; this.hoverMask = -1; this.hoverSeed = -1; this.scripted = false; this.cursor = null;
    this.keyPool = null; this.keyAt = -1;
    v.setGeometry(this.pane, this.geo);
    var d = view || m.view || {};
    var cam = this.pane.camera;
    cam.set({ target: d.target || [0, 0, 0], yaw: d.yaw != null ? d.yaw : 0.9, pitch: d.pitch != null ? d.pitch : 0.72, dist: m.radius * 2 });
    this.turn = this.pane.autoRotate ? (this.opts.sway || true) : false;
    this.pane.sway = this.pane.autoRotate && this.opts.sway ? { center: cam.yaw, amplitude: this.opts.sway, phase: 0 } : null;
    cam.dist = v.fitPoints(this.pane, this.geo, this._margin(), this.turn) / (d.zoom || 1);
    cam.home = cam.snapshot();
    cam.minDist = m.radius * 0.08; cam.maxDist = m.radius * 6;
    this.zoom = d.zoom || 1;
    this.n = m.count;
    this.work = new Uint8Array(this.n * 4);
    this.lum = lumOf(pack);
    this.alpha = alphaOf(pack);
    this.pickable = null;
    if (this.alpha) { var acc = new Uint8Array(this.n); for (var i = 0; i < this.n; i++) acc[i] = this.alpha[i] > 76 ? 1 : 0; this.pickable = acc; }
    if (pack.has('seed') && this.opts.prompts !== false) {
      this.seed = pack.get('seed'); this.seedOf = pack.get('seedOf'); this.seedMask = pack.get('seedMask');
      this.maskRuns = pack.get('maskRuns'); this.maskOffset = pack.get('maskOffset'); this.maskQuality = pack.get('maskQuality');
    } else this.seed = null;
    this.layer = 'rgb';
    this._show(false);
    this._placeMarks();
  };

  SceneView.prototype.layerColors = function (name) {
    if (this.layers[name]) return this.layers[name];
    var p = this.pack;
    var normal = name === 'rgb' ? rgba(p, 'rgb') : name === 'auto' ? labels(p, 'auto', 'autoColor') : rgba(p, name);
    return (this.layers[name] = { normal: normal, dim: wash(normal) });
  };

  SceneView.prototype._paint = function (buf, mask, color) {
    var lum = this.lum, a = this.alpha, splat = !!a;
    C.eachRun(this.maskRuns, this.maskOffset[mask], this.maskOffset[mask + 1], function (s, e) {
      for (var j = s; j < e; j++) {
        var k = splat ? 0.76 + 0.24 * lum[j] / 255 : 0.86 + 0.14 * lum[j] / 255;
        buf[4 * j] = color[0] * k; buf[4 * j + 1] = color[1] * k; buf[4 * j + 2] = color[2] * k;
        if (a && a[j] < 150) buf[4 * j + 3] = Math.min(255, a[j] + 60);
      }
    });
  };

  SceneView.prototype._compose = function () {
    var L = this.layerColors(this.layer), active = this.hoverMask >= 0 || this.pins.length > 0;
    this.work.set(active ? L.dim : L.normal);
    for (var i = 0; i < this.pins.length; i++) this._paint(this.work, this.pins[i].mask, this.pins[i].color);
    if (this.hoverMask >= 0) this._paint(this.work, this.hoverMask, HOVER);
    return this.work;
  };

  SceneView.prototype._show = function (opts) {
    this.viewer.setColors(this.pane, this._compose(), opts || undefined);
  };

  SceneView.prototype.setLayer = function (name, opts) {
    opts = opts || {};
    if (!this.pack) return;
    var prev = this.layer;
    this.layer = name;
    if (name !== 'rgb') { this.pins = []; this.hoverMask = -1; this.hoverSeed = -1; this.scripted = false; this._placeMarks(); }
    if (opts.instant || (C.ui && C.ui.reduceMotion)) { this._show(false); if (opts.done) opts.done(); return; }
    var useWipe = opts.wipe && name === 'auto' && this.pack.has('autoWipe') && !this.pins.length && this.hoverMask < 0;
    this._show(useWipe ? { duration: opts.duration || 2.6, wipe: this.pack.get('autoWipe'), ease: 'linear', done: opts.done }
                       : { duration: prev === name ? 0.001 : 0.5, done: opts.done });
  };

  SceneView.prototype._pickSeed = function (x, y) {
    if (!this.seed || this.layer !== 'rgb') return -1;
    var idx = this.viewer.pick(x, y, this.pane, this.pickable, 10);
    if (idx < 0) return -1;
    var seed = this.seedOf[idx];
    return this.seedMask[seed] === NO_MASK ? -1 : seed;
  };

  SceneView.prototype._hover = function (x, y) {
    if (!this.pack) return;
    var seed = this._pickSeed(x, y);
    this.scripted = false;
    this.cursor = [x, y];
    this._setHover(seed < 0 ? -1 : this.seedMask[seed], seed);
  };

  SceneView.prototype._setHover = function (mask, seed) {
    if (seed === this.hoverSeed && mask === this.hoverMask) { this._placeMarks(); return; }
    var changed = mask !== this.hoverMask;
    this.hoverMask = mask; this.hoverSeed = seed;
    if (changed && this.pack) this._show(this.scripted && !(C.ui && C.ui.reduceMotion) ? { duration: 0.28 } : false);
    this._placeMarks();
  };

  SceneView.prototype._click = function (x, y) {
    var seed = this._pickSeed(x, y);
    if (seed >= 0) this._togglePin(seed);
  };
  SceneView.prototype._togglePin = function (seed) {
    var mask = this.seedMask[seed];
    for (var i = 0; i < this.pins.length; i++) if (this.pins[i].mask === mask) { this.pins.splice(i, 1); this._show(false); return; }
    this.pins.push({ mask: mask, seed: seed, color: PINS[this.pinCount++ % PINS.length] });
    if (this.pins.length > 12) this.pins.shift();
    this._show(false);
  };
  SceneView.prototype._key = function (key) {
    if (!this.pack || !this.seed || this.layer !== 'rgb') return;
    if (key === 'Escape') { this.pins = []; this.keyAt = -1; if (this.hoverSeed >= 0) this.promptSeed(-1); else this._show(false); return; }
    if (key === ' ') { if (this.hoverSeed >= 0) this._togglePin(this.hoverSeed); return; }
    if (!this.keyPool) this.keyPool = this.demoSeeds(24);
    var pool = this.keyPool, n = pool.length;
    for (var step = 1; step <= n; step++) {
      var at = (this.keyAt + step) % n;
      if (this.seedVisible(pool[at])) { this.keyAt = at; this.promptSeed(pool[at]); return; }
    }
  };
  SceneView.prototype.clearPins = function () { this.pins = []; if (this.pack) this._show(false); };

  SceneView.prototype.promptSeed = function (seed) {
    if (!this.pack || !this.seed) return;
    this.scripted = seed >= 0; this.cursor = null;
    this._setHover(seed < 0 ? -1 : this.seedMask[seed], seed);
  };

  SceneView.prototype._placeMarks = function () {
    var mark = this.opts.seedMark, tip = this.opts.tip;
    if (!mark && !tip) return;
    var show = this.hoverSeed >= 0 && !!this.pack;
    var hostRect = this.host.getBoundingClientRect(), parent = (mark || tip).offsetParent, base = parent ? parent.getBoundingClientRect() : hostRect;
    var p = show ? this.viewer.project(this.pane, this.seed[this.hoverSeed]) : null;
    var sx = p ? hostRect.left - base.left + p[0] : 0, sy = p ? hostRect.top - base.top + p[1] : 0;
    if (p && (p[0] < 0 || p[1] < 0 || p[0] > hostRect.width || p[1] > hostRect.height)) p = null;
    if (mark) {
      mark.hidden = !p;
      if (p) { mark.style.left = sx + 'px'; mark.style.top = sy + 'px'; }
    }
    if (tip) {
      var at = this.cursor ? [this.cursor[0] - base.left, this.cursor[1] - base.top] : (this.scripted && p ? [sx, sy] : null);
      tip.hidden = !(show && at);
      if (show && at) {
        var q = (this.maskQuality[this.hoverMask] / 255).toFixed(2);
        if (tip._q !== q) { tip.innerHTML = 'predicted IoU <b>' + q + '</b>'; tip._q = q; }
        var tx = at[0], ty = at[1];
        if (tx > base.width - 160) tx -= 168;
        if (ty > base.height - 60) ty -= 58;
        tip.style.left = tx + 'px'; tip.style.top = ty + 'px';
      }
    }
  };

  SceneView.prototype.demoSeeds = function (count) {
    if (!this.seed) return [];
    var M = this.maskQuality.length, size = new Uint32Array(M), seedFor = new Int32Array(M).fill(-1), runs = this.maskRuns, off = this.maskOffset, m, i;
    for (m = 0; m < M; m++) { var total = 0; C.eachRun(runs, off[m], off[m + 1], function (a, b) { total += b - a; }); size[m] = total; }
    for (i = 0; i < this.seed.length; i++) if (seedFor[this.seedMask[i]] < 0) seedFor[this.seedMask[i]] = i;
    var cand = [], n = this.n;
    for (m = 0; m < M; m++) { var share = size[m] / n; if (seedFor[m] >= 0 && this.maskQuality[m] >= 218 && share > 0.004 && share < 0.05) cand.push(m); }
    var Q = this.maskQuality; cand.sort(function (a, b) { return Q[b] - Q[a]; });
    var P = this.geo.positions, seed = this.seed, out = [], gap = this.pack.meta.radius * 0.18;
    cand.forEach(function (c) {
      if (out.length >= count) return;
      var a = seed[seedFor[c]];
      for (var k = 0; k < out.length; k++) { var b = seed[out[k]]; if (Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]) < gap) return; }
      out.push(seedFor[c]);
    });
    return out;
  };

  SceneView.prototype.seedVisible = function (seed) {
    var p = this.viewer.project(this.pane, this.seed[seed]), r = this.host.getBoundingClientRect();
    if (!p || p[0] < 24 || p[1] < 24 || p[0] > r.width - 24 || p[1] > r.height - 24) return false;
    var idx = this.viewer.pick(r.left + p[0], r.top + p[1], this.pane, this.pickable, 6);
    return idx >= 0 && this.seedMask[this.seedOf[idx]] === this.seedMask[seed];
  };

  SceneView.prototype.refit = function () {
    var m = this.pack && this.pack.meta, cam = this.pane.camera;
    if (!m) return;
    var moved = Math.abs(cam.dist - cam.home.dist) > 1e-6, keep = cam.snapshot();
    cam.set(cam.home);
    cam.home.dist = this.viewer.fitPoints(this.pane, this.geo, this._margin(), this.turn) / (this.zoom || 1);
    cam.set(keep);
    if (!moved) cam.dist = cam.home.dist;
    this.viewer.invalidate();
  };
  SceneView.prototype._margin = function () {
    if (this.turn === true) return this.geo.splats ? 1.05 : 1.04;
    if (this.turn) return this.geo.splats ? 1.16 : 1.08;
    return this.geo.splats ? 1.3 : 1.12;
  };
  SceneView.prototype.setAutoRotate = function (speed) { this.pane.autoRotate = speed; this.viewer.invalidate(); };
  SceneView.prototype.destroy = function () {
    if (this.opts.seedMark) this.opts.seedMark.hidden = true;
    if (this.opts.tip) this.opts.tip.hidden = true;
    this.viewer.dispose();
  };

  C.SceneView = SceneView;
})(window);
