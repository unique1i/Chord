(function (global) {
  'use strict';
  var CHORD = global.CHORD = global.CHORD || {};
  var defs = new Map();
  var waiting = new Map();
  var packs = new Map();
  var scripts = new Map();

  CHORD.def = function (id, meta, b64) {
    defs.set(id, { meta: meta, b64: b64 });
    var list = waiting.get(id);
    if (list) { waiting.delete(id); list.forEach(function (f) { f(); }); }
  };

  function loadScript(src) {
    if (scripts.has(src)) return scripts.get(src);
    var p = new Promise(function (resolve, reject) {
      var el = document.createElement('script');
      el.src = src; el.async = true;
      el.onload = function () { resolve(); };
      el.onerror = function () { scripts.delete(src); reject(new Error('Could not load ' + src)); };
      document.head.appendChild(el);
    });
    scripts.set(src, p);
    return p;
  }
  CHORD.loadScript = loadScript;

  function fromBase64(b64) {
    if (typeof Uint8Array.fromBase64 === 'function') {
      try { return Uint8Array.fromBase64(b64); } catch (e) {  }
    }
    var bin = atob(b64), n = bin.length, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function inflateJS(src, size) {
    var out = new Uint8Array(size), op = 0, ip = 2, bitBuf = 0, bitCnt = 0;
    var LBASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    var LEXT = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    var DBASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    var DEXT = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    var ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
    function bits(n) {
      while (bitCnt < n) { bitBuf |= src[ip++] << bitCnt; bitCnt += 8; }
      var v = bitBuf & ((1 << n) - 1); bitBuf >>>= n; bitCnt -= n; return v;
    }
    function build(lengths, n) {
      var count = new Uint16Array(16), symbol = new Uint16Array(n), offs = new Uint16Array(16), i;
      for (i = 0; i < n; i++) count[lengths[i]]++;
      count[0] = 0;
      for (i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
      for (i = 0; i < n; i++) if (lengths[i]) symbol[offs[lengths[i]]++] = i;
      return { count: count, symbol: symbol };
    }
    function decode(h) {
      var code = 0, first = 0, index = 0;
      for (var len = 1; len < 16; len++) {
        code |= bits(1);
        var c = h.count[len];
        if (code - c < first) return h.symbol[index + (code - first)];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw new Error('inflate: bad code');
    }
    var fixedL = null, fixedD = null;
    for (;;) {
      var last = bits(1), type = bits(2), i;
      if (type === 0) {
        bitBuf = 0; bitCnt = 0;
        var len = src[ip] | (src[ip + 1] << 8); ip += 4;
        out.set(src.subarray(ip, ip + len), op); op += len; ip += len;
      } else {
        var hl, hd;
        if (type === 1) {
          if (!fixedL) {
            var l = new Uint8Array(288);
            for (i = 0; i < 144; i++) l[i] = 8;
            for (; i < 256; i++) l[i] = 9;
            for (; i < 280; i++) l[i] = 7;
            for (; i < 288; i++) l[i] = 8;
            fixedL = build(l, 288);
            var d = new Uint8Array(30); d.fill(5); fixedD = build(d, 30);
          }
          hl = fixedL; hd = fixedD;
        } else if (type === 2) {
          var nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4;
          var cl = new Uint8Array(19);
          for (i = 0; i < ncode; i++) cl[ORDER[i]] = bits(3);
          var hc = build(cl, 19), lens = new Uint8Array(nlen + ndist), idx = 0;
          while (idx < nlen + ndist) {
            var sym = decode(hc), rep, val;
            if (sym < 16) { lens[idx++] = sym; continue; }
            if (sym === 16) { val = lens[idx - 1]; rep = 3 + bits(2); }
            else if (sym === 17) { val = 0; rep = 3 + bits(3); }
            else { val = 0; rep = 11 + bits(7); }
            while (rep--) lens[idx++] = val;
          }
          hl = build(lens.subarray(0, nlen), nlen);
          hd = build(lens.subarray(nlen), ndist);
        } else throw new Error('inflate: bad block');
        for (;;) {
          var s = decode(hl);
          if (s < 256) { out[op++] = s; continue; }
          if (s === 256) break;
          s -= 257;
          var length = LBASE[s] + bits(LEXT[s]);
          var ds = decode(hd), dist = DBASE[ds] + bits(DEXT[ds]);
          var from = op - dist;
          for (var k = 0; k < length; k++) out[op++] = out[from++];
        }
      }
      if (last) break;
    }
    return out;
  }
  CHORD._inflateJS = inflateJS;

  function inflate(bytes, size) {
    if (typeof DecompressionStream === 'function' && typeof Response === 'function') {
      try {
        var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
        return new Response(stream).arrayBuffer().then(
          function (buf) { return new Uint8Array(buf); },
          function () { return inflateJS(bytes, size); });
      } catch (e) {  }
    }
    return Promise.resolve(inflateJS(bytes, size));
  }

  var TYPES = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, i16: Int16Array, f32: Float32Array };

  function decodeArray(entry, blob) {
    var bytes = blob.subarray(entry.offset, entry.offset + entry.bytes);
    if (entry.codec === 'varint') return bytes;
    var T = TYPES[entry.dtype], width = T.BYTES_PER_ELEMENT;
    var n = entry.count, comps = entry.comps, total = n * comps;
    var out = new T(total), view = new Uint8Array(out.buffer);
    if (entry.codec === 'raw') { view.set(bytes); return out; }
    for (var c = 0; c < comps; c++) {
      for (var b = 0; b < width; b++) {
        var plane = (c * width + b) * n, dst = c * width + b, stride = comps * width;
        for (var i = 0; i < n; i++) view[i * stride + dst] = bytes[plane + i];
      }
    }
    if (entry.codec === 'delta') {
      for (var j = comps; j < total; j++) out[j] = out[j] + out[j - comps];
    }
    return out;
  }

  function Pack(id, meta, blob) {
    this.id = id; this.meta = meta; this.blob = blob; this.cache = new Map(); this.index = new Map();
    for (var i = 0; i < meta.arrays.length; i++) this.index.set(meta.arrays[i].name, meta.arrays[i]);
  }
  Pack.prototype.has = function (name) { return this.index.has(name); };
  Pack.prototype.info = function (name) { return this.index.get(name); };
  Pack.prototype.get = function (name) {
    if (this.cache.has(name)) return this.cache.get(name);
    var entry = this.index.get(name);
    if (!entry) throw new Error('Pack ' + this.id + ' has no array ' + name);
    var value = decodeArray(entry, this.blob);
    this.cache.set(name, value);
    return value;
  };

  CHORD.load = function (id, src) {
    if (packs.has(id)) return packs.get(id);
    var p = new Promise(function (resolve, reject) {
      function ready() {
        var d = defs.get(id);
        var bytes = fromBase64(d.b64);
        d.b64 = null;
        inflate(bytes, d.meta.rawBytes).then(function (blob) {
          defs.delete(id);
          resolve(new Pack(id, d.meta, blob));
        }, reject);
      }
      if (defs.has(id)) { ready(); return; }
      if (!waiting.has(id)) waiting.set(id, []);
      waiting.get(id).push(ready);
      if (src) loadScript(src).catch(function (err) { packs.delete(id); reject(err); });
    });
    packs.set(id, p);
    return p;
  };

  CHORD.eachRun = function (stream, begin, end, fn) {
    var pos = begin, at = 0;
    while (pos < end) {
      var gap = 0, shift = 0, b;
      do { b = stream[pos++]; gap |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
      var len = 0; shift = 0;
      do { b = stream[pos++]; len |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
      var start = at + gap, stop = start + len + 1;
      fn(start, stop);
      at = stop;
    }
  };

  CHORD.PALETTE = [
    [113,191,255],[59,223,137],[246,145,204],[169,205,99],[156,150,248],[38,192,207],[223,126,127],
    [230,184,22],[243,117,19],[63,173,30],[142,111,251],[27,138,189],[209,82,187],[232,71,124],
    [23,137,91],[208,46,30],[41,85,211],[134,50,182],[105,83,160],[140,70,126]
  ];
})(window);
