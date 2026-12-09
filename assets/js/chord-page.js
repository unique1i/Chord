(function (global) {
  'use strict';
  var C = global.CHORD, doc = document, paint = C.paint;
  var reduceMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  C.ui = { reduceMotion: reduceMotion };

  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  function el(tag, attrs, html) {
    var e = doc.createElement(tag), k;
    if (attrs) for (k in attrs) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); }
    if (html != null) e.innerHTML = html;
    return e;
  }
  function svgEl(tag, attrs, text) {
    var e = doc.createElementNS(doc.querySelector('svg').namespaceURI, tag), k;
    if (attrs) for (k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function short(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 2).replace(/\.?0+$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); }
  function dot(kind) { return '<i class="dot ' + kind + '"></i>'; }
  function sideTag(kind, predicted) { return dot(kind) + twoForms((predicted ? C.page.tags.predicted : C.page.tags.input)[kind]); }
  function twoForms(pair) { return '<span class="long">' + pair[0] + '</span><span class="short">' + pair[1] + '</span>'; }

  var catalog = {};
  (C.catalog || []).forEach(function (s) { catalog[s.id] = s; });

  var figures = [], roomy = global.innerWidth >= 1000;
  function lazy(target, make) {
    var inst = null;
    function create() {
      if (inst) return;
      create.started = true;
      try { inst = make() || {}; } catch (err) { console.error(err); inst = {}; }
    }
    new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) create(); }, { rootMargin: '900px 0px' }).observe(target);
    new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting && inst && inst.destroy) { inst.destroy(); inst = null; }
    }, { rootMargin: '3600px 0px' }).observe(target);
    figures.push(create);
  }
  function prepareNext() {
    if (!roomy) return;
    setTimeout(function () {
      for (var i = 0; i < figures.length; i++) if (!figures[i].started) { figures[i](); return; }
    }, 600);
  }
  function busy(loadEl, text) { loadEl.classList.remove('gone'); loadEl.innerHTML = '<span class="spinner"></span>' + (text ? '<span>' + text + '</span>' : ''); }
  function coverUp(loadEl, text) {
    busy(loadEl, text);
    return new Promise(function (done) { setTimeout(done, reduceMotion ? 0 : 190); });
  }
  function fail(loadEl, err, text) {
    if (err) console.error(err);
    loadEl.classList.remove('gone');
    loadEl.innerHTML = '<span>' + (text || 'This figure needs WebGL2 and could not start.') + '</span>';
  }
  function choose(box, onPick) {
    function mark(v) { $$('button', box).forEach(function (b) { var on = b.getAttribute('data-v') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
    $$('button', box).forEach(function (b) { b.addEventListener('click', function () { var v = b.getAttribute('data-v'); mark(v); onPick(v); }); });
    var first = $('button.on', box); if (first) mark(first.getAttribute('data-v'));
    return mark;
  }
  function glide(box) {
    if (!global.MutationObserver) return;
    var pill = el('span', { class: 'glide', 'aria-hidden': 'true' }), want = null, lies = null, shown = false, timer = 0;
    function put(r) { pill.style.width = r.w + 'px'; pill.style.height = r.h + 'px'; pill.style.transform = 'translate(' + r.x + 'px,' + r.y + 'px)'; lies = r; }
    function show(yes) { pill.style.opacity = yes ? '1' : '0'; shown = yes; }
    function jump(r) { pill.style.transition = 'none'; put(r); void pill.offsetWidth; pill.style.transition = ''; show(true); }
    function place(move) {
      if (pill.parentNode !== box) box.insertBefore(pill, box.firstChild);
      var b = $('button.on', box);
      if (!b || !b.offsetWidth) { clearTimeout(timer); show(false); want = null; return; }
      var r = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight };
      if (want && want.x === r.x && want.y === r.y && want.w === r.w && want.h === r.h) return;
      clearTimeout(timer); want = r;
      if (!move || !shown || !lies || reduceMotion) jump(r);
      else if (Math.abs(lies.y - r.y) < 2) put(r);
      else { show(false); timer = setTimeout(function () { jump(r); }, 150); }
    }
    box.classList.add('glides');
    new MutationObserver(function (list) {
      place(!list.some(function (m) { return m.type === 'childList'; }));
    }).observe(box, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
    if (global.ResizeObserver) new ResizeObserver(function () { place(false); }).observe(box);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { place(false); });
    place(false);
  }
  function setCaption(node, html) {
    if (node.__html === html) return;
    var first = node.__html == null;
    node.__html = html; node.innerHTML = html;
    if (first) return;
    var part = $('.now', node) || node;
    part.classList.remove('fresh'); void part.offsetWidth; part.classList.add('fresh');
  }
  function tablist(buttons, activate) {
    buttons.forEach(function (b, i) {
      b.addEventListener('keydown', function (e) {
        var k = e.key, n = buttons.length;
        var j = k === 'ArrowRight' || k === 'ArrowDown' ? (i + 1) % n : k === 'ArrowLeft' || k === 'ArrowUp' ? (i + n - 1) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
        if (j < 0) return;
        e.preventDefault();
        buttons[j].focus();
        if (activate) activate(j);
      });
    });
    return function (at) {
      buttons.forEach(function (b, i) { b.setAttribute('aria-selected', i === at ? 'true' : 'false'); b.tabIndex = i === at ? 0 : -1; });
    };
  }
  var KEYS_VIEW = 'Arrow keys rotate, plus and minus zoom, Home resets the view.';
  var KEYS_PROMPT = KEYS_VIEW + ' Enter prompts the next object, Space keeps it, Escape clears.';

  function guide(view, stage, opts) {
    var pool = reduceMotion ? [] : view.demoSeeds(12), count = opts.count || 5, used = {}, shown = 0, timer = 0, stopped = !pool.length, seen = null;
    function stop() {
      if (stopped) return; stopped = true;
      clearTimeout(timer);
      if (seen) seen.disconnect();
      if (view.scripted && !byKey) view.promptSeed(-1);
      stage.removeEventListener('pointermove', onMove); stage.removeEventListener('pointerdown', stop); stage.removeEventListener('keydown', onKey, true);
    }
    var byKey = false;
    function onKey(e) { byKey = e.key === 'Enter' || e.key === ' '; stop(); }
    function onMove(e) { if (e.pointerType !== 'touch') stop(); }
    function upNext() {
      var k;
      for (k = 0; k < pool.length; k++) if (!used[pool[k]] && view.seedVisible(pool[k])) return pool[k];
      for (k = 0; k < pool.length; k++) if (!used[pool[k]]) return pool[k];
      return -1;
    }
    function next() {
      if (stopped) return;
      var s = shown < count ? upNext() : -1;
      if (s >= 0) { used[s] = true; shown++; view.promptSeed(s); timer = setTimeout(next, 2100); return; }
      view.promptSeed(-1);
      if (!opts.setLayer) { stop(); return; }
      timer = setTimeout(function () {
        if (stopped) return;
        opts.setLayer('auto');
        timer = setTimeout(function () { if (stopped) return; opts.setLayer('rgb'); used = {}; shown = 0; timer = setTimeout(next, 1800); }, 6500);
      }, 700);
    }
    if (!stopped) {
      stage.addEventListener('pointermove', onMove); stage.addEventListener('pointerdown', stop); stage.addEventListener('keydown', onKey, true);
      seen = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        seen.disconnect(); seen = null;
        if (!stopped) timer = setTimeout(next, opts.delay || 1200);
      }, { threshold: 0.5 });
      seen.observe(stage);
    }
    return { stop: stop };
  }

  var REEL = { fade: 0.5, rest: 0.9, label: 0.28 };
  function initReel() {
    var stage = $('#reel-stage'), load = $('#reel-load'), video = $('#reel-video'), box = $('#reel-clips'), playBtn = $('#reel-play'), tag = $('#reel-tag'), source = $('#reel-source');
    var R = C.page.reel, F = C.film;
    $('#reel-caption').innerHTML = R.caption;
    if (!F || !F.shots || !F.shots.length || !video) { fail(load, null, 'The overview is missing.'); return; }
    var shots = F.shots, n = shots.length, total = F.duration;
    box.style.setProperty('--n', n);
    var wanted = !reduceMotion, onScreen = false, ready = false, still = false, whole = false, at = -1, shown = '', raf = 0;
    function playing() { return wanted && onScreen && !doc.hidden; }
    function restOf(i) { return shots[i].end - REEL.rest; }
    function canJump() { var r = video.seekable; return !!r && r.length > 0 && r.end(r.length - 1) > total - 1; }
    function partAt(t) {
      var k = n - 1;
      for (var i = 0; i < n; i++) if (t >= shots[i].start + REEL.fade / 2) k = i;
      if (t >= total + shots[0].start + REEL.fade / 2) k = 0;
      return k;
    }
    function paintButton() {
      playBtn.classList.toggle('on', wanted); playBtn.setAttribute('aria-pressed', wanted ? 'true' : 'false');
      playBtn.setAttribute('aria-label', wanted ? 'Pause the overview' : 'Play the overview');
    }
    function setState(html) {
      var from = tag.getBoundingClientRect().width;
      tag.style.width = ''; tag.innerHTML = html;
      var to = tag.getBoundingClientRect().width;
      clearTimeout(tag.__settle);
      if (reduceMotion || from < 1 || Math.abs(to - from) < 1) return;
      tag.style.width = from + 'px'; void tag.offsetWidth; tag.style.width = to + 'px';
      tag.__settle = setTimeout(function () { tag.style.width = ''; }, 320);
    }
    function paint(t) {
      var k = partAt(t), s = shots[k], from = s.start + REEL.fade / 2;
      var predicted = ((t - s.start) % total + total) % total >= s.reveal - s.start;
      var key = k + (predicted ? 'p' : 'i');
      if (key !== shown) { shown = key; source.innerHTML = twoForms([s.source, s.name]); setState(sideTag(s.kind, predicted) + '<span class="bare">' + R.state[predicted ? 1 : 0] + '</span>'); tag.parentNode.hidden = false; }
      if (k !== at) {
        at = k;
        tabs.forEach(function (b, i) { b.classList.toggle('on', i === k); });
        markTabs(k); stage.setAttribute('aria-labelledby', 'reel-tab-' + k);
      }
      var run = !video.paused && !still, len = s.end - s.start, done = ((t - from) % total + total) % total;
      var rest = still || (!run && Math.abs(t - restOf(k)) < 0.1);
      stage.classList.toggle('changing', run && len - done < REEL.label);
      box.classList.toggle('live', run);
      bars.forEach(function (bar, i) { bar.style.transform = i === k && !rest ? 'scaleX(' + Math.min(1, done / len).toFixed(4) + ')' : ''; });
    }
    function tick() { raf = 0; paint(video.currentTime); if (!video.paused) raf = requestAnimationFrame(tick); }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    function hold() {
      video.pause();
      var t = video.currentTime, k = partAt(t);
      if (canJump() && !(t >= restOf(k) && t < shots[k].end)) video.currentTime = restOf(k);
      kick();
    }
    function sync() {
      if (!ready || still) return;
      if (playing()) {
        var p = video.play();
        if (p && p.catch) p.catch(function () { wanted = false; paintButton(); hold(); });
      } else { video.pause(); kick(); }
    }
    function go(i) {
      if (!ready || still || !canJump()) return;
      video.currentTime = playing() ? shots[i].start + REEL.fade : restOf(i);
      paint(video.currentTime); sync();
    }
    var bars = [];
    var tabs = shots.map(function (s, i) {
      var b = el('button', { type: 'button', role: 'tab', id: 'reel-tab-' + i, 'aria-controls': 'reel-stage' }, '<span class="t" data-t="' + s.name + '">' + s.name + '</span><span class="bar"></span>');
      b.addEventListener('click', function () { go(i); });
      box.appendChild(b); bars.push($('.bar', b));
      return b;
    });
    var markTabs = tablist(tabs, go);
    paint(0);
    playBtn.addEventListener('click', function () { wanted = !wanted; paintButton(); sync(); });
    paintButton();
    video.addEventListener('play', kick);
    video.addEventListener('pause', kick);
    video.addEventListener('seeked', kick);
    function begin() {
      if (ready) return;
      if (!canJump() && !whole && global.location.protocol !== 'file:') { wholeFile(); return; }
      ready = true; load.classList.add('gone');
      if (!wanted && canJump()) video.currentTime = restOf(F.posterShot || 0);
      sync(); kick(); prepareNext();
    }
    function wholeFile() {
      whole = true;
      fetch(video.currentSrc).then(function (r) { if (!r.ok) throw new Error('film: ' + r.status); return r.blob(); })
        .then(function (b) { video.src = URL.createObjectURL(b); })
        .catch(function () { begin(); });
    }
    function fallBack() {
      if (ready || still) return;
      still = true; wanted = false; paintButton(); playBtn.disabled = true;
      tabs.forEach(function (b) { b.disabled = true; });
      var seg = 'assets/video/overview_still.jpg';
      video.setAttribute('poster', (global.CHORD_MEDIA || {})[seg] || seg);
      load.classList.add('gone'); paint(restOf(F.posterShot || 0)); prepareNext();
    }
    video.addEventListener('loadeddata', begin);
    video.addEventListener('error', fallBack);
    var src = video.getAttribute('src') || '';
    if (src.indexOf('data:') === 0) {
      try {
        var raw = atob(src.slice(src.indexOf(',') + 1)), bytes = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        video.src = URL.createObjectURL(new Blob([bytes], { type: src.slice(5, src.indexOf(';')) }));
      } catch (err) { console.error(err); }
    }
    if (video.readyState >= 2) begin(); else if (video.error) fallBack();
    new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; sync(); }, { threshold: 0.2 }).observe(stage);
    doc.addEventListener('visibilitychange', sync);
  }

  var VW = 1060, VH = 560, BUS = 300;
  var IN = { x: 8, y: 112, w: 250, h: 250 };
  var ST = [0, 1, 2, 3, 4].map(function (l) { return { x: 288 + l * 84, y: 192, w: 74, h: 74 }; });
  var OUT = { lang: { x: 908, y: 46, w: 140, h: 140 }, vis: { x: 908, y: 216, w: 140, h: 140 }, inst: { x: 908, y: 386, w: 140, h: 140 } };
  var COMMON_W = [54, 108, 216, 432, 576], GS_W = [36, 72, 144, 288, 384];
  var HEAT = [[228, 231, 236], [254, 226, 150], [253, 186, 88], [249, 128, 32], [212, 70, 12]];

  function heat(t) {
    var x = Math.max(0, Math.min(0.9999, t)) * (HEAT.length - 1), i = x | 0, f = x - i, a = HEAT[i], b = HEAT[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  function heatColors(pack, values, binary) {
    var n = pack.meta.count, lum = paint.lum(pack), a = paint.alpha(pack), out = new Uint8Array(n * 4), hot = paint.HOVER;
    for (var i = 0; i < n; i++) {
      var v = values[i] / 255, l = lum[i] / 255, g = 170 + 62 * l, r, gr, b;
      if (binary) {
        if (v > 0.5) { var k = a ? 0.6 + 0.4 * l : 0.86 + 0.14 * l; r = hot[0] * k; gr = hot[1] * k; b = hot[2] * k; } else { r = g; gr = g + 1; b = g + 4; }
      } else {
        var c = heat(v), w = Math.max(0, Math.min(1, (v - 0.05) / 0.4)); w = w * w * (3 - 2 * w);
        r = g + (c[0] - g) * w; gr = g + 1 + (c[1] - g - 1) * w; b = g + 4 + (c[2] - g - 4) * w;
      }
      out[4 * i] = r; out[4 * i + 1] = gr; out[4 * i + 2] = b; out[4 * i + 3] = a ? Math.max(a[i], v > 0.5 ? 120 : 0) : 255;
    }
    return out;
  }

  function group(parent, part) { var e = svgEl('g', { 'data-part': part }); parent.appendChild(e); return e; }
  function rect(parent, r, cls, rx) { var e = svgEl('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: rx == null ? 10 : rx, class: cls }); parent.appendChild(e); return e; }
  function text(parent, x, y, str, cls, anchor) { var e = svgEl('text', { x: x, y: y, class: cls || '', 'text-anchor': anchor || 'start' }, str); parent.appendChild(e); return e; }
  function path(parent, d, cls) { var e = svgEl('path', { d: d, class: cls }); parent.appendChild(e); return e; }
  function arrow(parent, x, y, dir, cls) {
    var d = dir === 'r' ? 'M' + (x - 6) + ' ' + (y - 4) + 'L' + x + ' ' + y + 'L' + (x - 6) + ' ' + (y + 4)
      : dir === 'l' ? 'M' + (x + 6) + ' ' + (y - 4) + 'L' + x + ' ' + y + 'L' + (x + 6) + ' ' + (y + 4)
      : dir === 'u' ? 'M' + (x - 4) + ' ' + (y + 6) + 'L' + x + ' ' + y + 'L' + (x + 4) + ' ' + (y + 6)
      : 'M' + (x - 4) + ' ' + (y - 6) + 'L' + x + ' ' + y + 'L' + (x + 4) + ' ' + (y - 6);
    return path(parent, d, 'flow ' + (cls || ''));
  }

  function buildDiagram(root) {
    var P = {}, mid = 37, GY = BUS + 34, L = IN.x, R = IN.x + IN.w, X0 = ST[0].x, ZX = 734, HX = 774, HW = 124;
    var GH = IN.y + IN.h - GY, GM = GY + GH / 2;
    P.input = group(root, 'input');
    rect(P.input, IN, 'frame', 12);
    P.inTitle = text(P.input, L + 2, IN.y - 31, 'Input scene', 'b');
    P.inSub = text(P.input, L + 2, IN.y - 11, '', 's');
    P.shared = group(root, 'shared');
    rect(P.shared, { x: L, y: 374, w: IN.w, h: 48 }, 'f-common');
    text(P.shared, L + 14, 394, 'Shared attributes', 'b t-common');
    text(P.shared, L + 14, 412, 'position · color · optional normals', 's');
    path(P.shared, 'M' + R + ' 398 C ' + (R + 22) + ' 398, ' + (R + 10) + ' ' + (ST[0].y + mid) + ', ' + X0 + ' ' + (ST[0].y + mid), 'flow c-common run');
    P.gattr = group(root, 'gattr');
    rect(P.gattr, { x: L, y: 432, w: IN.w, h: 48 }, 'f-gs');
    text(P.gattr, L + 14, 452, 'Gaussian attributes', 'b t-gs');
    text(P.gattr, L + 14, 470, 'opacity · rotation · scale', 's');
    path(P.gattr, 'M' + R + ' 456 C ' + (R + 26) + ' 456, ' + (R + 6) + ' ' + GM + ', ' + X0 + ' ' + GM, 'flow c-gs run');
    P.enc = group(root, 'enc');
    text(P.enc, X0, ST[0].y - 58, 'COMMON ENCODER', 'm t-common');
    text(P.enc, X0 + 136, ST[0].y - 58, 'Point Transformer V3', 's');
    P.tok = [];
    P.dims = svgEl('g', { class: 'dims' });
    ST.forEach(function (s, l) {
      rect(P.enc, s, 'frame', 10);
      text(P.enc, s.x + 1, s.y - 27, 'Stage ' + (l + 1), 'b small');
      P.tok.push(text(P.enc, s.x + 1, s.y - 9, '', 's'));
      if (l < 4) { path(P.enc, 'M' + (s.x + s.w + 1) + ' ' + (s.y + mid) + 'H' + (s.x + 83), 'flow c-common'); arrow(P.enc, s.x + 83, s.y + mid, 'r', 'c-common'); }
      path(P.enc, 'M' + (s.x + mid) + ' ' + (s.y + s.h) + 'V' + (BUS - 10), 'flow c-common run');
      text(P.dims, s.x + mid + 7, s.y + s.h + 18, COMMON_W[l] + '-d', 's t-common');
    });
    P.enc.appendChild(P.dims);
    P.gs = group(root, 'gs');
    ST.forEach(function (s, l) {
      rect(P.gs, { x: s.x, y: GY, w: s.w, h: GH }, 'f-gs', 8);
      text(P.gs, s.x + mid, GM + 5, GS_W[l] + '-d', 's t-gs', 'middle');
      if (l < 4) { path(P.gs, 'M' + (s.x + s.w + 1) + ' ' + GM + 'H' + (s.x + 83), 'flow c-gs'); arrow(P.gs, s.x + 83, GM, 'r', 'c-gs'); }
      path(P.gs, 'M' + (s.x + mid) + ' ' + GY + 'V' + (BUS + 12), 'flow c-gs run');
      arrow(P.gs, s.x + mid, BUS + 11, 'u', 'c-gs');
    });
    text(P.gs, X0, GY + 58, 'GS-SPECIFIC STREAM', 'm t-gs');
    P.gsNote = text(root, X0 + 172, GY + 58, '', 's');
    P.read = group(root, 'read');
    path(P.read, 'M' + (X0 + mid) + ' ' + BUS + 'H' + ZX, 'flow run');
    ST.forEach(function (s) {
      P.read.appendChild(svgEl('circle', { cx: s.x + mid, cy: BUS, r: 10, class: 'node' }));
      text(P.read, s.x + mid, BUS + 5, '+', 'b', 'middle');
    });
    text(P.read, (ST[4].x + mid + 10 + ZX) / 2, BUS + 18, 'readouts', 's', 'middle');
    var zy = BUS - 46;
    COMMON_W.forEach(function (w) { var h = 8 + 52 * w / 1386; rect(P.read, { x: ZX, y: zy, w: 16, h: h - 2 }, 'node', 3); zy += h; });
    text(P.read, ZX + 8, BUS - 55, 'z', 'b', 'middle');
    text(P.read, (ST[4].x + ST[4].w + ZX + 16 + 10) / 2, zy + 16, '1,386-d', 's', 'middle');
    P.heads = group(root, 'heads');
    [['lang', 'Language head', '1,152-d', 'Language features'], ['vis', 'Visual head', '1,024-d', 'Visual features'], ['inst', 'Instance head', '64-d', 'Instance masks']].forEach(function (h, i) {
      var o = OUT[h[0]], cy = o.y + o.h / 2, sy = BUS + (i - 1) * 22;
      path(P.read, 'M' + (ZX + 16) + ' ' + sy + ' C ' + (ZX + 34) + ' ' + sy + ', ' + (HX - 18) + ' ' + cy + ', ' + HX + ' ' + cy, 'flow c-' + h[0] + ' run');
      rect(P.heads, { x: HX, y: cy - 26, w: HW, h: 52 }, 'f-' + h[0], 10);
      text(P.heads, HX + HW / 2, cy - 4, h[1], 'b small t-' + h[0], 'middle');
      text(P.heads, HX + HW / 2, cy + 15, h[2], 's', 'middle');
      path(P.heads, 'M' + (HX + HW) + ' ' + cy + 'H' + o.x, 'flow c-' + h[0] + ' run');
      rect(P.heads, o, 'frame', 12);
      text(P.heads, o.x + 2, o.y - 10, h[3], 'b small t-' + h[0]);
    });
    P.dec = group(root, 'dec');
    var BH = 52, Y = [0, 1, 2].map(function (r) { return IN.y + r * (IN.h - BH) / 2; }), A = { x: X0, w: 144 }, B = { x: X0 + 160, w: 142 }, D = { x: X0 + 318, w: 144 };
    text(P.dec, X0, IN.y - 31, 'MASK DECODER', 'm t-inst');
    function box(c, y, t1, t2, cls) {
      var frame = rect(P.dec, { x: c.x, y: y, w: c.w, h: BH }, cls || 'node', 10);
      text(P.dec, c.x + c.w / 2, y + 22, t1, 'b small', 'middle');
      return { frame: frame, sub: text(P.dec, c.x + c.w / 2, y + 40, t2, 's', 'middle') };
    }
    box(A, Y[0], 'Point prompt', 'seed on the object');
    box(B, Y[0], 'Query u', 'seed mask feature');
    P.lit = { fine: box(D, Y[0], 'Fine term', 'τ · cos(m, u) + b', 'f-inst') };
    box(A, Y[1], 'Coarse context', 'two deepest stages');
    box(B, Y[1], 'Two-way decoder', 'query ↔ context');
    P.lit.coarse = box(D, Y[1], 'Coarse correction', 'η · τ · cos(v′, u′)', 'f-inst');
    P.lit.mask = box(D, Y[2], 'Mask logit', 'sum, then sigmoid', 'f-inst');
    P.lit.quality = box({ x: A.x, w: B.x + B.w - A.x }, Y[2], 'Quality head', '');
    [Y[0], Y[1]].forEach(function (y) {
      path(P.dec, 'M' + (A.x + A.w) + ' ' + (y + BH / 2) + 'H' + B.x, 'flow c-inst run'); arrow(P.dec, B.x, y + BH / 2, 'r', 'c-inst');
      path(P.dec, 'M' + (B.x + B.w) + ' ' + (y + BH / 2) + 'H' + D.x, 'flow c-inst run'); arrow(P.dec, D.x, y + BH / 2, 'r', 'c-inst');
    });
    var bx = B.x + B.w / 2, dx = D.x + D.w / 2;
    path(P.dec, 'M' + bx + ' ' + (Y[0] + BH) + 'V' + Y[1], 'flow c-inst run'); arrow(P.dec, bx, Y[1], 'd', 'c-inst');
    path(P.dec, 'M' + dx + ' ' + (Y[0] + BH) + 'V' + Y[1] + 'M' + dx + ' ' + (Y[1] + BH) + 'V' + Y[2], 'flow c-inst run'); arrow(P.dec, dx, Y[1], 'd', 'c-inst'); arrow(P.dec, dx, Y[2], 'd', 'c-inst');
    path(P.dec, 'M' + D.x + ' ' + (Y[2] + BH / 2) + 'H' + (B.x + B.w), 'flow c-inst run'); arrow(P.dec, B.x + B.w, Y[2] + BH / 2, 'l', 'c-inst');
    var iy = OUT.inst.y + OUT.inst.h / 2;
    path(P.dec, 'M' + (D.x + D.w) + ' ' + (Y[2] + BH / 2) + ' C ' + (D.x + D.w + 30) + ' ' + (Y[2] + BH / 2) + ', ' + (HX - 30) + ' ' + iy + ', ' + HX + ' ' + iy, 'flow c-inst run');
    return P;
  }

  var COMMON = '<b class="t-pc">common encoder</b>', GSS = '<b class="t-gs">GS-specific stream</b>';
  var TERMS = [['fine', 'Fine'], ['final', 'Fine + coarse'], ['mask', 'Mask']];
  var STEPS = [
    { key: 'overview', tab: 'Overview', on: ['input', 'shared', 'gattr', 'enc', 'gs', 'read', 'heads'], panes: ['in', 'st', 'out'],
      title: 'Overview of Chord',
      body: function () { return '<p>A ' + COMMON + ' processes Gaussian splats or point clouds, with a ' + GSS + ' adding gated residuals to its multi-stage readouts. The heads predict language and visual features and prompted instance masks.</p>'; } },
    { key: 'input', tab: 'Input', on: ['input', 'shared', 'gattr'], panes: ['in'],
      title: 'Input attributes',
      body: function (f) { return '<p>The shared attributes of both representations pass through the same ' + COMMON + '. ' +
        (f === 'gs' ? 'The ' + GSS + ' additionally takes the Gaussian attributes.' : 'Point-cloud input uses the common encoder alone.') + '</p>'; } },
    { key: 'encode', tab: 'Encoder', on: ['input', 'shared', 'gattr', 'enc', 'gs'], panes: ['in', 'st'],
      title: 'Two streams',
      body: function (f) { return '<p>The ' + COMMON + ', a Point Transformer V3, pools the input into progressively coarser tokens. ' +
        (f === 'gs' ? 'The ' + GSS + ' follows the same design with fewer channels and reuses its pooling.' : 'Point-cloud input uses it alone, as does downstream transfer.') + '</p>'; } },
    { key: 'read', tab: 'Heads', on: ['input', 'enc', 'gs', 'read', 'heads'], panes: ['in', 'st', 'out'],
      title: 'Readouts and heads',
      body: function (f) { return (f === 'gs'
        ? '<p>Each stage’s readout adds a gated Gaussian residual to the common feature.</p><p class="eq"><i>f</i> = <i>c</i> + <i>α</i> <i>w</i> <i>φ</i>(<i>ĝ</i>)</p>'
        : '<p>With point-cloud input, each stage’s readout is the common feature itself.</p><p class="eq"><i>f</i> = <i>c</i></p>') +
        '<p>Concatenating the readouts of a ' + (f === 'gs' ? 'Gaussian' : 'point') + ' gives its dense descriptor <i class="var">z</i>, which the heads map to language, visual and mask features.</p>'; } },
    { key: 'prompt', tab: 'Prompt', on: ['input', 'dec', 'heads'], panes: ['in', 'out'],
      title: 'A click becomes a mask',
      body: function (f, m, term) {
        return '<p>The query comes from the mask feature at the clicked seed. A fine term compares it with every ' + (f === 'gs' ? 'Gaussian' : 'point') + ', and a coarse correction adds scene context.</p>' +
          '<div class="seg plain" id="walk-term" role="group" aria-label="What the input view shows">' + TERMS.map(function (t) {
            return '<button type="button" data-v="' + t[0] + '"' + (t[0] === term ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + t[1] + '</button>'; }).join('') + '</div>'; } },
    { key: 'auto', tab: 'Segment all', on: ['input', 'dec', 'heads'], panes: ['in', 'out'],
      title: 'Automatic segmentation',
      body: function () { return '<p>Spatially sampled seeds serve as prompts, and the quality scores rank the resulting masks before suppression.</p>'; } }
  ];
  var STEP_MS = 7500, REST_MS = 5000, SUB_MS = 2300, DEMOS = 2;

  function initWalk() {
    var walk = $('#walk'), canvas = $('#walk-canvas'), load = $('#walk-load'), stepsBox = $('#walk-steps'), caption = $('#walk-caption'), playBtn = $('#walk-play');
    var scenes = { gs: catalog[C.page.pair.gs], pc: catalog[C.page.pair.pc] };
    var P = buildDiagram($('#walk-svg'));
    var format = scenes.gs ? 'gs' : 'pc', step = 0, playing = false, timer = 0, live = null, demo = 0, term = 'mask', touched = false, wantAuto = false;
    var body = $('#walk-body'), panAt = -1;
    var tabs = STEPS.map(function (s, i) {
      var b = el('button', { type: 'button', role: 'tab', id: 'walk-tab-' + i, 'aria-controls': 'walk-body' }, (i ? '<span class="n">' + i + '</span> ' : '') + '<span class="t">' + s.tab + '</span><span class="bar"></span>');
      b.addEventListener('click', function () { stop(); go(i); });
      stepsBox.appendChild(b);
      return b;
    });
    var markTabs = tablist(tabs, function (i) { stop(); go(i); });
    if (!scenes.gs && !scenes.pc) { fail(load, null, 'The walkthrough scene is missing.'); return; }
    var markFormat = choose($('#walk-format'), function (f) { if (f === format) return; format = f; if (live) live.setFormat(f); render(); });
    $$('#walk-format button').forEach(function (b) { if (!scenes[b.getAttribute('data-v')]) b.disabled = true; });
    markFormat(format);
    function meta() { return live && live.packs[format] ? live.packs[format].meta : (scenes[format] || {}); }

    var shown = '';
    function render() {
      var s = STEPS[step], m = meta(), decoder = s.on.indexOf('dec') >= 0, idle = format === 'pc', prompt = s.key === 'prompt';
      tabs.forEach(function (b, i) { b.classList.toggle('on', i === step); });
      markTabs(step); body.setAttribute('aria-labelledby', 'walk-tab-' + step);
      Object.keys(P).forEach(function (k) { if (P[k].getAttribute && P[k].getAttribute('data-part')) P[k].classList.toggle('off', s.on.indexOf(k) < 0); });
      P.dec.classList.toggle('gone', !decoder);
      ['shared', 'gattr', 'enc', 'gs', 'read'].forEach(function (k) { P[k].classList.toggle('gone', decoder); });
      P.gs.classList.toggle('off', idle || s.on.indexOf('gs') < 0);
      P.gattr.classList.toggle('off', idle || s.on.indexOf('gattr') < 0);
      P.gsNote.textContent = idle && !decoder ? 'off for point-cloud input' : '';
      P.dims.classList.toggle('gone', s.key !== 'encode' && s.key !== 'read');
      P.inTitle.textContent = format === 'gs' ? 'Gaussian splats' : 'Point cloud';
      P.inSub.textContent = m.sourceRows ? fmt(m.sourceRows) + (format === 'gs' ? ' Gaussians' : ' points') + ' · ScanNet++ val' : '';
      if (m.tokens) m.tokens.forEach(function (t, l) { P.tok[l].textContent = short(t.full) + (l === 4 ? ' tokens' : ''); });
      var lit = prompt ? (term === 'fine' ? ['fine'] : term === 'final' ? ['fine', 'coarse'] : ['mask']) : s.key === 'auto' ? ['quality'] : [];
      Object.keys(P.lit).forEach(function (k) { P.lit[k].frame.classList.toggle('lit', lit.indexOf(k) >= 0); });
      P.lit.quality.sub.textContent = prompt && m.demo ? 'predicted IoU ' + m.demo.quality[demo].toFixed(2) : 'predicted IoU ranks the masks';
      var key = step + ':' + format + ':' + (m.tokens ? 1 : 0);
      if (key !== shown) {
        shown = key;
        caption.innerHTML = captionHTML(step, format, m, term);
        $$('#walk-term button').forEach(function (b) { b.onclick = function () { stop(); term = b.getAttribute('data-v'); render(); }; });
      }
      $$('#walk-term button').forEach(function (b) { var on = b.getAttribute('data-v') === term; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (panAt !== step && canvas.scrollWidth > canvas.clientWidth + 4) {
        var pan = { encode: 0.47, read: 1 }[s.key] || 0;
        canvas.scrollTo({ left: pan * (canvas.scrollWidth - canvas.clientWidth), behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      panAt = step;
      if (live) live.apply(s, demo, term);
    }
    function captionHTML(i, f, m, termName) {
      return '<h3>' + STEPS[i].title + '</h3>' + (m.tokens ? STEPS[i].body(f, m, termName) : '<p>Loading the scene…</p>');
    }
    function steady() {
      var metas = ['gs', 'pc'].map(function (f) { return live && live.packs[f] ? live.packs[f].meta : null; });
      if (!metas[0] && !metas[1]) return;
      var probe = caption.cloneNode(false), tallest = 0;
      probe.removeAttribute('id'); probe.removeAttribute('aria-live');
      probe.style.cssText = 'position:absolute;visibility:hidden;left:0;top:0;min-height:0;height:auto;width:' + caption.offsetWidth + 'px';
      caption.parentNode.appendChild(probe);
      metas.forEach(function (m, k) { if (m) STEPS.forEach(function (st, i) { probe.innerHTML = captionHTML(i, k ? 'pc' : 'gs', m, 'fine'); tallest = Math.max(tallest, probe.offsetHeight); }); });
      caption.parentNode.removeChild(probe);
      caption.style.minHeight = Math.ceil(tallest) + 'px';
    }
    var resizeTimer = 0;
    global.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(steady, 160); });
    function go(i) { step = i; if (demo >= ((meta().demo || {}).count || 1)) demo = 0; render(); }
    function bar(ms) {
      tabs.forEach(function (b) { b.classList.remove('run'); });
      if (!ms) return;
      var b = tabs[step]; void b.offsetWidth; b.style.setProperty('--dur', ms + 'ms'); b.classList.add('run');
    }
    function stop() { playing = false; clearTimeout(timer); playBtn.classList.remove('on'); playBtn.setAttribute('aria-pressed', 'false'); playBtn.setAttribute('aria-label', 'Play the walkthrough'); bar(0); }
    function isPrompt() { return STEPS[step].key === 'prompt'; }
    var ORDER = TERMS.map(function (t) { return t[0]; });
    function span() { return isPrompt() ? SUB_MS : step ? STEP_MS : REST_MS; }
    function enter() { bar(isPrompt() ? SUB_MS * ORDER.length * DEMOS : span()); tick(); }
    function tick() {
      timer = setTimeout(function () {
        if (!playing) return;
        if (isPrompt() && term !== 'mask') { term = ORDER[ORDER.indexOf(term) + 1]; render(); tick(); return; }
        if (isPrompt() && demo < DEMOS - 1 && demo < ((meta().demo || {}).count || 1) - 1) { demo++; term = 'fine'; render(); tick(); return; }
        if (step === STEPS.length - 1) { stop(); return; }
        if (STEPS[step + 1].key === 'prompt') { demo = 0; term = 'fine'; }
        go(step + 1); enter();
      }, span());
    }
    function play(byItself) {
      if (playing) return;
      playing = true; playBtn.classList.add('on'); playBtn.setAttribute('aria-pressed', 'true'); playBtn.setAttribute('aria-label', 'Pause the walkthrough');
      if (step === STEPS.length - 1 || (step === 0 && !byItself)) { demo = 0; go(1); }
      if (isPrompt()) { term = 'fine'; render(); }
      enter();
    }
    playBtn.addEventListener('click', function () { touched = true; if (playing) stop(); else play(); });
    render();
    walk.addEventListener('pointerdown', function () { touched = true; }, true);
    function autoStart() { if (!touched && !playing && live && live.current) { touched = true; play(true); } }
    if (!reduceMotion) {
      var seen = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        seen.disconnect(); wantAuto = true; setTimeout(autoStart, 900);
      }, { threshold: 0.6 });
      seen.observe(canvas);
    }

    lazy(walk, function () {
      var viewer, alive = true, seedMark = $('#walk-seed');
      try { viewer = new C.Viewer($('#walk-gl'), { pixelRatio: 2 }); } catch (err) { fail(load, err, 'Needs WebGL2'); return {}; }
      viewer.linkCameras = true;
      var cam = new C.Camera({ yaw: 0.9, pitch: 0.74 });
      function R(r) { return { x: (r.x + 3) / VW, y: (r.y + 3) / VH, w: (r.w - 6) / VW, h: (r.h - 6) / VH }; }
      var panes = { in: viewer.addPane({ rect: R(IN), camera: cam }), st: ST.map(function (s) { return viewer.addPane({ rect: R(s), camera: cam }); }),
        lang: viewer.addPane({ rect: R(OUT.lang), camera: cam }), vis: viewer.addPane({ rect: R(OUT.vis), camera: cam }), inst: viewer.addPane({ rect: R(OUT.inst), camera: cam }) };
      panes.in.autoRotate = reduceMotion ? 0 : 0.07;
      [panes.in, panes.lang, panes.vis, panes.inst].concat(panes.st).forEach(function (p) { p.hidden = true; });
      live = { packs: {}, geo: {}, tok: {}, cache: {}, current: null, seed: -1 };

      function prepare(f, pack, center) {
        live.packs[f] = pack;
        live.geo[f] = viewer.createGeometry(pack, { center: center });
        live.tok[f] = pack.meta.tokens.map(function (t, l) { return viewer.createGeometry(pack, { pos: 'tok' + l + 'Pos', count: t.count, radius: Math.max(t.cell * 0.62, pack.meta.pointRadius || 0.012), center: center }); });
        var c = live.cache[f] = {};
        c.rgb = paint.rgba(pack, 'rgb'); c.auto = paint.labels(pack, 'auto', 'autoColor');
        c.lang = paint.rgba(pack, 'pcaLang'); c.vis = paint.rgba(pack, 'pcaDino');
        c.tok = pack.meta.tokens.map(function (t, l) { var src = pack.get('tok' + l + 'Rgb'), out = new Uint8Array(t.count * 4); for (var i = 0; i < t.count; i++) { out[4 * i] = src[3 * i]; out[4 * i + 1] = src[3 * i + 1]; out[4 * i + 2] = src[3 * i + 2]; out[4 * i + 3] = 255; } return out; });
      }
      live.setFormat = function (f) {
        if (!live.packs[f]) return;
        var c = live.cache[f];
        live.current = f;
        viewer.setGeometry(panes.in, live.geo[f]);
        ['lang', 'vis', 'inst'].forEach(function (k) { viewer.setGeometry(panes[k], live.geo[f]); panes[k].mode = 'points'; panes[k].alphaCut = 0.3; panes[k].pointScale = f === 'gs' ? 1.5 : 1; });
        panes.st.forEach(function (p, l) { viewer.setGeometry(p, live.tok[f][l]); viewer.setColors(p, c.tok[l]); });
        viewer.setColors(panes.lang, c.lang); viewer.setColors(panes.vis, c.vis); viewer.setColors(panes.inst, c.auto);
        live.inLayer = null; live.focus = f + ':-1';
      };
      function frame(kinds) {
        var dist = 0, radius = 0;
        cam.target = [0, 0, 0];
        kinds.forEach(function (f) { dist = Math.max(dist, viewer.fitPoints(panes.in, live.geo[f], 1.1, true)); radius = Math.max(radius, live.packs[f].meta.radius); });
        cam.dist = dist;
        cam.minDist = radius * 0.1; cam.maxDist = radius * 6;
        cam.home = { target: [0, 0, 0], yaw: 0.9, pitch: 0.74, dist: dist };
      }
      live.apply = function (s, demoIdx, termName) {
        var f = live.current; if (!f) return;
        var pack = live.packs[f], c = live.cache[f], show = s.panes;
        panes.in.hidden = false;
        panes.st.forEach(function (p) { p.hidden = show.indexOf('st') < 0; });
        ['lang', 'vis', 'inst'].forEach(function (k) { panes[k].hidden = show.indexOf('out') < 0; });
        var want = s.key === 'auto' ? 'auto' : s.key === 'prompt' && pack.meta.demo ? 'demo:' + demoIdx + ':' + termName : 'rgb';
        if (want !== live.inLayer) {
          var colors = want === 'rgb' ? c.rgb : want === 'auto' ? c.auto
            : heatColors(pack, pack.get((termName === 'fine' ? 'demoFine' : 'demoFinal') + demoIdx), termName === 'mask');
          var first = live.inLayer == null;
          viewer.setColors(panes.in, colors, first || reduceMotion ? null : (want === 'auto' ? { duration: 2.4, wipe: pack.get('autoWipe'), ease: 'linear' } : { duration: 0.45 }));
          live.inLayer = want;
        }
        live.seed = s.key === 'prompt' && pack.meta.demo ? pack.get('demoSeed')[demoIdx] : -1;
        if (live.seed < 0) seedMark.hidden = true;
        var goal = { target: [0, 0, 0], yaw: cam.yaw, pitch: cam.pitch, dist: cam.home.dist };
        if (live.seed >= 0) {
          var Q = live.geo[f].positions, q = 3 * live.seed;
          goal = { target: [Q[q], Q[q + 1], Q[q + 2]], yaw: Math.atan2(-Q[q + 1], -Q[q]), pitch: 0.95, dist: cam.home.dist * 0.48 };
        } else if (live.focus && live.focus.split(':')[1] !== '-1') { goal.yaw = cam.home.yaw; goal.pitch = cam.home.pitch; }
        panes.in.autoRotate = reduceMotion || live.grabbed || live.seed >= 0 ? 0 : 0.07;
        var key = f + ':' + live.seed;
        if (key !== live.focus) {
          if (reduceMotion || live.focus == null || live.focus.split(':')[0] !== f) cam.set(goal); else cam.flyTo(goal);
          live.focus = key;
        }
        viewer.invalidate();
      };
      viewer.on('frame', function () {
        if (!live) return;
        var p = live.seed >= 0 && live.current ? viewer.project(panes.in, live.seed) : null;
        seedMark.hidden = !p;
        if (p) { seedMark.style.left = p[0] + 'px'; seedMark.style.top = p[1] + 'px'; }
      });
      viewer.on('interact', function () { live.grabbed = true; panes.in.autoRotate = 0; });
      var kinds = ['gs', 'pc'].filter(function (f) { return scenes[f]; });
      Promise.all(kinds.map(function (f) { return C.load(scenes[f].id, scenes[f].file); })).then(function (loaded) {
        if (!alive) return;
        var center = loaded[0].meta.center;
        kinds.forEach(function (f, k) { prepare(f, loaded[k], center); });
        frame(kinds); steady();
        live.setFormat(format in live.packs ? format : kinds[0]); render();
        load.classList.add('gone'); prepareNext();
        if (wantAuto) setTimeout(autoStart, 1600);
      }).catch(function (err) { fail(load, err, 'Could not load'); });
      return { destroy: function () { alive = false; stop(); live = null; seedMark.hidden = true; viewer.dispose(); busy(load); } };
    });
  }

  function initPlay() {
    var stage = $('#play-stage'), load = $('#play-load'), chips = $('#play-chips'), cap = $('#play-caption'), tag = $('#play-tag');
    var list = C.page.play.filter(function (p) { return catalog[p.id]; });
    if (!list.length) { fail(load, null, 'No scenes are packed.'); return; }
    var current = list[0], view = null, token = 0, tour = null, alive = false, first = true;
    function layer(v) { stage.classList.toggle('seg-all', v !== 'rgb'); tag.innerHTML = sideTag(catalog[current.id].kind, v !== 'rgb'); if (view && view.pack) view.setLayer(v, { wipe: true }); }
    var mark = choose($('#play-layers'), function (v) { if (tour) tour.stop(); layer(v); });
    var chipEls = list.map(function (p, i) {
      var s = catalog[p.id], b = el('button', { class: 'chip', type: 'button', role: 'tab', id: 'play-tab-' + i, 'aria-controls': 'play-stage' }, dot(s.kind) + p.chip);
      b.addEventListener('click', function () { if (p !== current) select(p); });
      if (i && catalog[list[i - 1].id].kind !== s.kind) chips.appendChild(el('span', { class: 'break', 'aria-hidden': 'true' }));
      chips.appendChild(b);
      return b;
    });
    var markChips = tablist(chipEls);
    function describe(p) {
      var s = catalog[p.id], at = list.indexOf(p);
      chipEls.forEach(function (b, i) { b.classList.toggle('on', i === at); });
      markChips(at); stage.setAttribute('aria-labelledby', 'play-tab-' + at);
      tag.innerHTML = sideTag(s.kind, false);
      setCaption(cap, p.text.replace('{n}', fmt(s.sourceRows)));
      if (view) view.describe(p.chip + ', 3D view. ' + KEYS_PROMPT);
      mark('rgb'); stage.classList.remove('seg-all');
    }
    function show(p) {
      var s = catalog[p.id], mine = ++token;
      if (tour) { tour.stop(); tour = null; }
      Promise.all([C.load(s.id, s.file), coverUp(load, 'Loading scene')]).then(function (got) {
        var pack = got[0];
        if (!alive || mine !== token) return;
        view.setPack(pack);
        load.classList.add('gone'); prepareNext();
        tour = guide(view, stage, first ? { count: 4, delay: 900, setLayer: function (v) { mark(v); layer(v); } } : { count: 3, delay: 900 });
        first = false;
      }).catch(function (err) { if (mine === token) fail(load, err, 'The scene could not be loaded.'); });
    }
    function select(p) { current = p; describe(p); if (view) show(p); }
    describe(current);
    lazy(stage, function () {
      try {
        view = new C.SceneView($('#play-gl'), { pixelRatio: 1.5, tip: $('#play-tip'), seedMark: $('#play-seed') });
      } catch (err) { fail(load, err); return {}; }
      view.describe(current.chip + ', 3D view. ' + KEYS_PROMPT);
      alive = true; mark('rgb'); show(current);
      return { destroy: function () { alive = false; token++; if (tour) tour.stop(); tour = null; view.destroy(); view = null; busy(load); } };
    });
  }

  function splitFigure(o) {
    var stage = o.stage, load = $('.loading', stage), handle = $('.handle', stage), cap = o.caption;
    var scenes = o.packs.map(function (id) { return catalog[id]; });
    if (!scenes[0] || !scenes[1]) { fail(load, null, 'The scene of this figure is missing.'); return; }
    var same = scenes[0] === scenes[1];
    var view = o.start, t = 0.5, viewer = null, packs = null, colors = [{}, {}], panes = [], timer = 0, acted = false, onScreen = false;
    function colorsOf(side, name) {
      var c = colors[same ? 0 : side], pack = packs[side];
      if (!c[name]) c[name] = name === 'auto' ? paint.labels(pack, 'auto', 'autoColor') : paint.rgba(pack, name === 'lang' ? 'pcaLang' : name === 'vis' ? 'pcaDino' : 'rgb');
      return c[name];
    }
    function show(animate) {
      var v = o.views[view];
      o.tags[0].innerHTML = v.tags[0]; o.tags[1].innerHTML = v.tags[1];
      setCaption(cap, (o.claim ? '<span class="claim">' + o.claim + '</span>' : '') + '<span class="now">' + v.note + '</span>');
      if (!viewer || !packs) return;
      var fade = animate && !reduceMotion ? { duration: 0.5 } : null;
      viewer.setColors(panes[0], colorsOf(0, v.draw[0]), fade); viewer.setColors(panes[1], colorsOf(1, v.draw[1]), fade);
    }
    function clip() {
      handle.style.left = (t * 100) + '%'; handle.setAttribute('aria-valuenow', Math.round(t * 100));
      if (!viewer || panes.length < 2) return;
      panes[0].clip = { x: 0, y: 0, w: t, h: 1 }; panes[1].clip = { x: t, y: 0, w: 1 - t, h: 1 };
      viewer.invalidate();
    }
    function still() { acted = true; clearInterval(timer); timer = 0; if (panes[0]) panes[0].autoRotate = 0; }
    function turn() {
      clearInterval(timer); timer = 0;
      if (!o.cycle || acted || reduceMotion || !onScreen || !packs) return;
      timer = setInterval(function () { view = o.cycle[(o.cycle.indexOf(view) + 1) % o.cycle.length]; mark(view); show(true); }, o.every || 4500);
    }
    var mark = choose(o.layers, function (v) { still(); view = v; show(true); });
    stage.addEventListener('pointerdown', still, true);
    stage.addEventListener('keydown', still, true);
    if (o.cycle) new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; turn(); }, { threshold: 0.4 }).observe(stage);
    var dragging = false;
    function move(e) { if (!dragging) return; var r = stage.getBoundingClientRect(); t = Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width)); clip(); }
    handle.addEventListener('pointerdown', function (e) { dragging = true; handle.setPointerCapture(e.pointerId); e.preventDefault(); });
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', function () { dragging = false; });
    handle.addEventListener('pointercancel', function () { dragging = false; });
    handle.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') t = Math.max(0.03, t - 0.03); else if (e.key === 'ArrowRight') t = Math.min(0.97, t + 0.03); else return; e.preventDefault(); clip(); });
    mark(view); show(false); clip();
    lazy(stage, function () {
      var alive = true;
      try { viewer = new C.Viewer($('.gl', stage), { pixelRatio: 1.5 }); } catch (err) { viewer = null; fail(load, err); return {}; }
      var cam = new C.Camera({ yaw: 0.9, pitch: 0.72 });
      panes = [viewer.addPane({ camera: cam }), viewer.addPane({ camera: cam })];
      viewer.linkCameras = true;
      viewer.enableKeyboard(o.label + ' ' + KEYS_VIEW);
      var wanted = [C.load(scenes[0].id, scenes[0].file)];
      if (!same) wanted.push(C.load(scenes[1].id, scenes[1].file));
      Promise.all(wanted).then(function (r) {
        if (!alive) return;
        packs = [r[0], r[same ? 0 : 1]]; colors = [{}, {}];
        var d = o.view || packs[0].meta.view || {};
        viewer.setGeometry(panes[0], viewer.createGeometry(packs[0]));
        viewer.setGeometry(panes[1], same ? viewer.createGeometry(packs[1]) : viewer.createGeometry(packs[1], { center: packs[0].meta.center }));
        if (d.yaw != null) cam.yaw = d.yaw;
        if (d.pitch != null) cam.pitch = d.pitch;
        if (d.splat) panes.forEach(function (pane, side) { if (packs[side].meta.kind === 'gs') pane.splatScale = d.splat; });
        var sway = o.sway && !reduceMotion ? o.sway : 0;
        cam.dist = viewer.fitPoints(panes[0], panes[0].geo, d.margin || 1.26, sway || false) / (d.zoom || 1);
        cam.home = cam.snapshot();
        cam.minDist = packs[0].meta.radius * 0.1; cam.maxDist = packs[0].meta.radius * 6;
        if (sway) { panes[0].autoRotate = 0.03; panes[0].sway = { center: cam.yaw, amplitude: sway, phase: 0 }; }
        show(false); clip(); load.classList.add('gone'); prepareNext(); turn();
      }).catch(function (err) { fail(load, err, 'The scene could not be loaded.'); });
      return { destroy: function () { alive = false; clearInterval(timer); timer = 0; viewer.dispose(); viewer = null; packs = null; panes = []; busy(load); } };
    });
  }

  function versus(o) {
    var stage = o.stage, load = $('.loading', stage), handle = $('.handle', stage), pair = !!o.pair;
    var list = o.scenes.filter(function (s) { return catalog[s.id] && catalog[s.layers]; });
    if (!list.length) { fail(load, null, 'The scene of this figure is missing.'); return; }
    var current = list[0], option = null, t = 0.5, viewer = null, cam = null, panes = [], pack = null, labels = null, geos = [], token = 0, alive = false, cache = {};
    function colors(side) {
      var key = side + ':' + option;
      if (!cache[key]) cache[key] = (side ? o.right : o.left)(pack, labels, current, option);
      return cache[key];
    }
    function describe() {
      var tags = o.tags(current, option);
      o.tagEls[0].innerHTML = tags[0]; o.tagEls[1].innerHTML = tags[1];
      setCaption(o.caption, (o.claim ? '<span class="claim">' + o.claim + '</span>' : '') + '<span class="now">' + o.note(current, option) + '</span>');
    }
    function show(animate) {
      describe();
      if (!viewer || !pack) return;
      var fade = animate && !reduceMotion ? { duration: 0.4 } : null;
      viewer.setColors(panes[0], colors(0), fade); viewer.setColors(panes[1], colors(1), fade);
    }
    function clip() {
      if (pair) return;
      handle.style.left = (t * 100) + '%'; handle.setAttribute('aria-valuenow', Math.round(t * 100));
      if (!viewer || panes.length < 2) return;
      panes[0].clip = { x: 0, y: 0, w: t, h: 1 }; panes[1].clip = { x: t, y: 0, w: 1 - t, h: 1 };
      viewer.invalidate();
    }
    var touched = false, swept = false, sweeping = false, onScreen = false;
    function sweep() {
      if (pair || swept || touched || reduceMotion || !onScreen || !pack) return;
      swept = true; sweeping = true;
      var began = null, keys = [[0, 0.5], [0.3, 0.84], [0.72, 0.16], [1, 0.5]];
      (function step(now) {
        if (touched || !viewer) { sweeping = false; return; }
        if (now === undefined) { requestAnimationFrame(step); return; }
        if (began === null) began = now;
        var u = Math.min(1, (now - began) / 4600), i = 0;
        while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
        var f = (u - keys[i][0]) / (keys[i + 1][0] - keys[i][0]); f = f * f * (3 - 2 * f);
        t = keys[i][1] + (keys[i + 1][1] - keys[i][1]) * f; clip();
        if (u < 1) requestAnimationFrame(step); else sweeping = false;
      })();
    }
    function touch(e) {
      if (sweeping && !(handle && handle.contains(e.target))) { t = 0.5; clip(); }
      touched = true;
    }
    stage.addEventListener('pointerdown', touch, true);
    stage.addEventListener('keydown', touch, true);
    new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; if (onScreen) setTimeout(sweep, 700); }, { threshold: 0.6 }).observe(stage);
    function markOption() { $$('button', o.options).forEach(function (b) { var on = b.getAttribute('data-v') === option; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
    function setOptions() {
      var opts = o.optionsOf(current);
      function has(key) { return opts.some(function (p) { return p.key === key; }); }
      if (!has(option)) option = has(o.start) ? o.start : opts[0].key;
      while (o.options.firstChild) o.options.removeChild(o.options.firstChild);
      opts.forEach(function (p) {
        if (p.apart) o.options.appendChild(el('span', { class: 'rule', 'aria-hidden': 'true' }));
        o.options.appendChild(el('button', { type: 'button', 'data-v': p.key }, o.quote ? '\u201c' + headName(p.name) + '\u201d' : headName(p.name)));
      });
      markOption();
    }
    o.options.addEventListener('click', function (e) {
      var b = e.target;
      while (b && b !== o.options && !(b.getAttribute && b.getAttribute('data-v'))) b = b.parentNode;
      if (!b || b === o.options || b.getAttribute('data-v') === option) return;
      option = b.getAttribute('data-v'); markOption(); show(true);
    });
    var chipEls = [];
    if (o.chips && list.length > 1) {
      chipEls = list.map(function (sc, i) {
        var b = el('button', { class: 'chip', type: 'button', role: 'tab', id: o.name + '-tab-' + i, 'aria-controls': stage.id }, dot(catalog[sc.id].kind) + sc.chip);
        b.addEventListener('click', function () { if (sc !== current) select(sc); });
        o.chips.appendChild(b);
        return b;
      });
    }
    var markChips = chipEls.length ? tablist(chipEls) : null;
    function markScene() {
      var at = list.indexOf(current);
      chipEls.forEach(function (b, i) { b.classList.toggle('on', i === at); });
      if (markChips) { markChips(at); stage.setAttribute('aria-labelledby', o.name + '-tab-' + at); }
    }
    function open(sc) {
      var entry = catalog[sc.id], extra = catalog[sc.layers], mine = ++token;
      Promise.all([C.load(entry.id, entry.file), C.load(extra.id, extra.file), coverUp(load, 'Loading scene')]).then(function (r) {
        if (!alive || mine !== token) return;
        geos.forEach(function (g) { viewer.destroyGeometry(g); });
        pack = r[0]; labels = r[1]; cache = {};
        geos = [viewer.createGeometry(pack), viewer.createGeometry(pack)];
        viewer.setGeometry(panes[0], geos[0]); viewer.setGeometry(panes[1], geos[1]);
        var own = pack.meta.view || {}, d = current.view || (pair ? { yaw: own.yaw, pitch: own.pitch } : own);
        cam.set({ target: [0, 0, 0], yaw: d.yaw != null ? d.yaw : 0.9, pitch: d.pitch != null ? d.pitch : 0.72, dist: pack.meta.radius * 2 });
        cam.dist = viewer.fitPoints(panes[0], geos[0], d.margin || (pair ? 1.2 : 1.08), false) / (d.zoom || 1);
        cam.home = cam.snapshot();
        cam.minDist = pack.meta.radius * 0.1; cam.maxDist = pack.meta.radius * 6;
        show(false); clip(); load.classList.add('gone'); prepareNext();
        setTimeout(sweep, 700);
      }).catch(function (err) { if (mine === token) fail(load, err, 'The scene could not be loaded.'); });
    }
    function select(sc) { current = sc; setOptions(); markScene(); describe(); if (viewer) open(sc); }
    if (!pair) {
      var dragging = false;
      handle.addEventListener('pointerdown', function (e) { dragging = true; handle.setPointerCapture(e.pointerId); e.preventDefault(); });
      handle.addEventListener('pointermove', function (e) { if (!dragging) return; var r = stage.getBoundingClientRect(); t = Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width)); clip(); });
      handle.addEventListener('pointerup', function () { dragging = false; });
      handle.addEventListener('pointercancel', function () { dragging = false; });
      handle.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') t = Math.max(0.03, t - 0.03); else if (e.key === 'ArrowRight') t = Math.min(0.97, t + 0.03); else return; e.preventDefault(); clip(); });
    }
    setOptions(); markScene(); describe(); clip();
    lazy(stage, function () {
      try { viewer = new C.Viewer($('.gl', stage), { pixelRatio: 1.5 }); } catch (err) { viewer = null; fail(load, err); return {}; }
      cam = new C.Camera({ yaw: 0.9, pitch: 0.72 });
      if (pair) {
        var stacked = stage.clientWidth < 720;
        stage.classList.toggle('stacked', stacked);
        panes = [viewer.addPane({ camera: cam, rect: stacked ? { x: 0, y: 0, w: 1, h: 0.5 } : { x: 0, y: 0, w: 0.5, h: 1 } }),
          viewer.addPane({ camera: cam, rect: stacked ? { x: 0, y: 0.5, w: 1, h: 0.5 } : { x: 0.5, y: 0, w: 0.5, h: 1 } })];
      } else panes = [viewer.addPane({ camera: cam }), viewer.addPane({ camera: cam })];
      viewer.linkCameras = true;
      viewer.enableKeyboard(o.label + ' ' + KEYS_VIEW);
      alive = true; open(current);
      return { destroy: function () { alive = false; token++; viewer.dispose(); viewer = null; pack = null; labels = null; panes = []; geos = []; cache = {}; busy(load); } };
    });
  }

  var OURS = 'Chord (ours)';

  function scoreTag(kind, name, value, best) {
    var n = value.toFixed(1);
    if (best) n = '<b>' + n + '</b>';
    return dot(kind) + headName(name) + twoForms(['IoU ' + n, n]);
  }

  function answerColors(pack, labels, key, marked) {
    var truth = key === 'truth';
    var n = pack.meta.count, lab = labels.get(truth ? 'gt' : 'm' + key), err = marked && !truth ? labels.get('e' + key) : null, col = labels.get('objColor'), pal = C.PALETTE;
    var out = paint.wash(paint.rgba(pack, 'rgb')), wrong = C.page.duel.wrong;
    for (var i = 0; i < n; i++) {
      var c = err && err[i] ? wrong : lab[i] ? pal[col[lab[i] - 1] % pal.length] : null;
      if (c) { out[4 * i] = c[0]; out[4 * i + 1] = c[1]; out[4 * i + 2] = c[2]; }
    }
    return out;
  }

  function initDuel() {
    var D = C.page.duel, names = {}, given = {};
    D.given.forEach(function (g) { names[g.key] = g.name; given[g.key] = true; });
    D.models.forEach(function (m) { names[m.key] = m.name; });
    var choices = D.given.concat(D.models.map(function (m, i) { return i ? m : { key: m.key, name: m.name, apart: true }; }));
    versus({ name: 'duel', stage: $('#duel-stage'), caption: $('#duel-caption'), tagEls: [$('#duel-tag-l'), $('#duel-tag-r')], chips: $('#duel-chips'), options: $('#duel-models'),
      scenes: D.scenes, optionsOf: function () { return choices; }, start: D.start || D.models[0].key, claim: D.claim,
      left: function (pack, labels, sc, key) { return key === 'input' ? paint.rgba(pack, 'rgb') : answerColors(pack, labels, key, D.marked); },
      right: function (pack, labels) { return answerColors(pack, labels, 'Chord', D.marked); },
      tags: function (sc, key) { return [given[key] ? dot('pc') + names[key] : scoreTag('pc', names[key], sc.iou[key], false), scoreTag('pc', OURS, sc.iou.Chord, true)]; },
      note: function (sc, key) {
        var text = given[key] ? D.noteGiven : D.note.replace('{name}', headName(names[key])).replace('{a}', sc.iou[key].toFixed(1));
        return text.replace('{source}', sc.source).replace('{k}', sc.objects).replace('{b}', sc.iou.Chord.toFixed(1));
      },
      label: 'One scene, the masks of Chord beside the input, the ground truth or the masks of a baseline, 3D view.' });
  }

  function queryColors(pack, labels, key, bit) {
    var c = C.page.queries.found, n = pack.meta.count, pred = labels.get(key), lum = paint.lum(pack), splat = !!paint.alpha(pack);
    var out = paint.wash(paint.rgba(pack, 'rgb'));
    for (var i = 0; i < n; i++) {
      if (!((pred[i] >> bit) & 1)) continue;
      var k = splat ? 0.62 + 0.38 * lum[i] / 255 : 1;
      out[4 * i] = c[0] * k; out[4 * i + 1] = c[1] * k; out[4 * i + 2] = c[2] * k;
    }
    return out;
  }

  function initQueries() {
    var Q = C.page.queries;
    function query(sc, key) { return sc.queries.filter(function (q) { return q.key === key; })[0] || sc.queries[0]; }
    versus({ name: 'ov', pair: true, stage: $('#ov-stage'), caption: $('#ov-caption'), tagEls: [$('#ov-tag-l'), $('#ov-tag-r')], chips: $('#ov-chips'), options: $('#ov-queries'),
      scenes: Q.scenes, optionsOf: function (sc) { return sc.queries; }, quote: true, claim: Q.claim,
      left: function (pack, labels, sc, key) { return queryColors(pack, labels, 'qChorus', query(sc, key).bit); },
      right: function (pack, labels, sc, key) { return queryColors(pack, labels, 'qChord', query(sc, key).bit); },
      tags: function (sc, key) { var q = query(sc, key); return [scoreTag('gs', 'Chorus', q.iou[0], false), scoreTag('gs', OURS, q.iou[1], true)]; },
      note: function (sc, key) { var q = query(sc, key); return Q.note.replace('{source}', sc.source).replace('{q}', q.name).replace('{a}', q.iou[0].toFixed(1)).replace('{b}', q.iou[1].toFixed(1)); },
      label: 'One scene, where Chorus and Chord find a queried class, 3D view.' });
  }

  function initCompare() {
    var T = C.page.compare, gs = catalog[T.gs], pc = catalog[T.pc], views = {};
    ['auto', 'lang', 'vis', 'rgb'].forEach(function (k) {
      views[k] = { draw: [k, k], tags: [sideTag('gs', k !== 'rgb'), sideTag('pc', k !== 'rgb')],
        note: T.notes[k].replace('{gs}', gs ? fmt(gs.sourceRows) : '').replace('{pc}', pc ? fmt(pc.sourceRows) : '') };
    });
    splitFigure({ stage: $('#split-stage'), caption: $('#split-caption'), layers: $('#split-layers'), tags: [$('#split-tag-l'), $('#split-tag-r')],
      packs: [T.gs, T.pc], views: views, start: 'rgb', view: T.view,
      label: 'One room, predicted from Gaussian splats and from a point cloud, 3D view.' });
  }

  function initFeatures() {
    var F = C.page.features, scene = catalog[F.id], views = {};
    Object.keys(F.views).forEach(function (k) {
      views[k] = { draw: ['rgb', k], tags: [sideTag(scene ? scene.kind : 'gs', false), dot(k) + twoForms(F.views[k].tag)], note: F.views[k].note.replace('{n}', scene ? fmt(scene.sourceRows) : '') };
    });
    splitFigure({ stage: $('#feat-stage'), caption: $('#feat-caption'), layers: $('#feat-layers'), tags: [$('#feat-tag-l'), $('#feat-tag-r')],
      packs: [F.id, F.id], views: views, start: 'lang', label: 'One scene, its input and its predicted features, 3D view.' });
  }

  function initSources() {
    var S = C.page.sources, gallery = $('#data-gallery'), box = $('#tables-data');
    if (!S || !gallery || !box) return;
    var held = global.CHORD_MEDIA || {};
    gallery.innerHTML = S.gallery.map(function (g) {
      var path = 'assets/img/sources/' + g.img + '.jpg';
      return '<div class="item"><img src="' + (held[path] || path) + '" width="420" height="298" loading="lazy" alt="' + g.name + ': ' + g.kind.toLowerCase() + '"><b>' + g.name + '</b><span>' + g.kind + '</span></div>';
    }).join('');
    $('#data-caption').innerHTML = S.caption;
    var cols = S.table.cols, html = '<h3 id="tbl-data">' + S.table.title + '</h3><p class="sub" id="tbl-data-sub">' + S.table.sub + '</p>' +
      '<div class="scroll" role="group" aria-labelledby="tbl-data"><table class="marks" aria-labelledby="tbl-data" aria-describedby="tbl-data-sub"><thead>' +
      '<tr class="over"><td></td>' + S.table.spans.map(function (s) { return s.name ? '<th scope="colgroup" colspan="' + s.n + '">' + s.name + '</th>' : '<td colspan="' + s.n + '"></td>'; }).join('') + '</tr>' +
      '<tr><th scope="col">' + S.table.corner + '</th>' + cols.map(function (c) { return '<th scope="col"' + (c.num !== undefined ? ' class="num"' : '') + '>' + c.name + '</th>'; }).join('') + '</tr></thead>';
    function count(v) { return '<td class="num">' + (v === null ? '<span aria-hidden="true">\u2014</span><span class="vh">none</span>' : fmt(v)) + '</td>'; }
    S.table.groups.forEach(function (g) {
      html += '<tbody><tr class="group"><th scope="rowgroup" colspan="' + (cols.length + 1) + '">' + g.name + '</th></tr>';
      g.rows.forEach(function (r) {
        html += '<tr><th scope="row">' + r[0] + '</th>' + cols.map(function (c) {
          if (c.num !== undefined) return count(r[2][c.num]);
          var on = r[1].indexOf(c.key) >= 0;
          return '<td>' + (on ? '<i class="mark ' + c.cls + '"></i><span class="vh">yes</span>' : '<i class="mark off"></i><span class="vh">no</span>') + '</td>';
        }).join('') + '</tr>';
      });
      html += '</tbody>';
    });
    html += '<tbody><tr class="total"><th scope="row">' + S.table.total[0] + '</th>' + cols.map(function (c) { return c.num !== undefined ? count(S.table.total[1][c.num]) : '<td></td>'; }).join('') + '</tr></tbody>';
    box.appendChild(el('div', { class: 'tbl' }, html + '</table></div><p class="note">' + S.table.note + '</p>'));
  }

  function headName(name) {
    return name.replace(/-/g, '\u2011').replace(/ \((\d+) /, ' ($1\u00a0').replace(/([a-z])([A-Z0-9])/g, '$1<wbr>$2');
  }
  function initTables() {
    C.tables.forEach(function (t, n) {
      var box = $(t.box);
      if (!box) return;
      var ours = t.ours || [], id = 'tbl-' + n, open = false;
      var title = '<h3 id="' + id + '">' + t.title + '</h3>', head = t.head ? $(t.head) : null;
      if (head) head.appendChild(el('div', { class: 'tbl' }, title + (t.lead ? '<p class="sub">' + t.lead + '</p>' : '')));
      var html = (head ? '' : title) + '<p class="sub" id="' + id + '-sub">' + t.sub + '</p>' +
        '<div class="scroll" role="group" aria-labelledby="' + id + '"><table aria-labelledby="' + id + '" aria-describedby="' + id + '-sub"><thead><tr><th scope="col">' + t.corner + '</th>' +
        t.cols.map(function (c, i) { return '<th scope="col"' + (ours.indexOf(i) >= 0 ? ' class="ours"' : '') + '>' + headName(c) + '</th>'; }).join('') + '</tr></thead>';
      t.rows.forEach(function (r) {
        if (r.group) { html += (open ? '</tbody>' : '') + '<tbody><tr class="group"><th scope="rowgroup" colspan="' + (t.cols.length + 1) + '">' + r.group + '</th></tr>'; open = true; return; }
        if (!open) { html += '<tbody>'; open = true; }
        var best = Math.max.apply(null, r.values);
        html += '<tr><th scope="row">' + r.label + (r.sub ? '<span>' + r.sub + '</span>' : '') + '</th>' + r.values.map(function (v, i) {
          var cls = (v === best ? 'best' : '') + (ours.indexOf(i) >= 0 ? ' ours' : '');
          return '<td' + (cls.trim() ? ' class="' + cls.trim() + '"' : '') + '>' + v.toFixed(2) + '</td>';
        }).join('') + '</tr>';
      });
      box.appendChild(el('div', { class: 'tbl' }, html + '</tbody></table></div><p class="note">' + t.note + '</p>'));
    });
    function reach() { $$('.tables .scroll').forEach(function (sc) { if (sc.scrollWidth > sc.clientWidth + 1) sc.tabIndex = 0; else sc.removeAttribute('tabindex'); }); }
    reach(); global.addEventListener('resize', reach);
  }

  function start() {
    [initReel, initWalk, initPlay, initDuel, initFeatures, initQueries, initCompare, initSources, initTables].forEach(function (f) { try { f(); } catch (err) { console.error(err); } });
    $$('.chips, .seg').forEach(function (box) { try { glide(box); } catch (err) { console.error(err); } });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
