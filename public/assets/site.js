(function () {
  'use strict';
  var root = document.documentElement;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ICON = {
    pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/></svg>',
    play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.2v11.6L13.6 8z"/></svg>'
  };
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }

  var net = navigator.connection || {}, probe = document.createElement('video');
  // Large screens get the 1080p HEVC file when the browser can play it. Everything else gets 720p H.264.
  var HD = innerWidth * Math.min(devicePixelRatio || 1, 2) >= 1500 && !net.saveData &&
    probe.canPlayType('video/mp4; codecs="hvc1.1.6.L120.90"') === 'probably';

  // Looping films. One rule decides about playing, sync(): in view, not covered, tab visible, not paused by hand.
  // Everything else (a loaded file, a clicked label, a failed request) only changes state and asks sync().
  // The four career chapters share one pinned screen; scrolling a step changes the chapter.
  var films = [], chaps = [].slice.call(document.querySelectorAll('.chap')), stage = document.querySelector('.stage'), staged = stage && root.classList.contains('seq'), active = 0;
  function chapter() {
    if (!staged) return;
    var c = chaps[0].offsetHeight, at = Math.round(clamp(-stage.getBoundingClientRect().top / ((stage.offsetHeight - c) / (chaps.length - 1) || 1), 0, chaps.length - 1));
    if (at === active) return;
    active = at; chaps.forEach(function (e, i) { e.classList.toggle('on', i === at); }); films.forEach(function (f) { f(); });
  }
  addEventListener('scroll', chapter, { passive: true }); addEventListener('resize', chapter);
  // Tab key: the chapter that gets the focus comes forward. Asked again a moment later, because the browser scrolls to the focused control on its own.
  if (staged) stage.addEventListener('focusin', function (e) {
    var el = e.target, k = chaps.indexOf(el.closest('.chap')), stop = k < 0 ? null : stage.querySelectorAll('.stop')[k];
    [0, 120, 420, 800].forEach(function (ms) {
      setTimeout(function () { if (stop && document.activeElement === el && k !== active) stop.scrollIntoView({ behavior: 'instant', block: 'start' }); }, ms);
    });
  });
  document.querySelectorAll('video[data-src]').forEach(function (v) {
    var b = document.createElement('button'), held = still || !!net.saveData, queue = null, seen = false, refused = false, wanted = -1;
    var chap = v.closest('.chap'), me = chaps.indexOf(chap), next = chaps[me + 1];
    b.type = 'button'; b.className = 'ctl';
    function label() {
      b.innerHTML = v.paused ? ICON.play : ICON.pause;
      b.setAttribute('aria-label', (v.paused ? 'Play: ' : 'Pause: ') + v.getAttribute('aria-label'));
    }
    function load() {
      if (queue) return;
      queue = HD && v.dataset.hd ? [v.dataset.hd, v.dataset.src] : [v.dataset.src];
      // A phone held upright gets a film cut for its own shape, where there is one.
      if (v.dataset.m && v.clientHeight && v.clientWidth / v.clientHeight < 1.3) { queue.unshift(v.dataset.m); v.classList.add('own'); }
      v.src = queue.shift();
    }
    function sync() {
      if (seen && !held && !refused && !document.hidden && (!chap || !staged || me === active)) {
        load();
        if (v.paused) { var p = v.play(); if (p) p.catch(function (e) { if (e && e.name === 'NotAllowedError') refused = true; label(); }); }
        if (chap && next) next.querySelector('video').warm();
      } else if (!v.paused) v.pause();
    }
    // The chapter before this one calls it, so the film is ready when it scrolls in.
    v.warm = function () { if (!queue && !held) { v.preload = 'auto'; load(); } };
    // If a file will not play, try the next one, then the whole file at once.
    // The last step is for iPhones on hosts that do not answer byte-range requests.
    v.addEventListener('error', function () {
      if (!queue) return;
      if (queue.length) { v.classList.remove('own'); v.src = queue.shift(); sync(); return; }
      if (queue.whole || location.protocol === 'file:') return;
      queue.whole = true;
      fetch(v.dataset.src).then(function (r) { return r.ok ? r.blob() : Promise.reject(); })
        .then(function (d) { v.src = URL.createObjectURL(d); sync(); }).catch(function () {});
    });
    v.addEventListener('play', label); v.addEventListener('pause', label);
    b.addEventListener('click', function () { held = !v.paused; refused = false; sync(); });
    v.parentNode.appendChild(b); label();
    // Career films: the label for the operation on screen lights up and fills as the shot runs.
    var cuts = (v.dataset.cuts || '').split(',').map(Number), ops = v.parentNode.querySelector('.ops');
    if (ops && cuts.length > 1) {
      var items = ops.children, raf = 0, shown = -1, says = v.parentNode.querySelectorAll('.says p');
      // Some films have one text for each part. It follows the film, and a clicked label changes it at once.
      // While the keyboard is on the link in a text, that text stays. It follows the film again when the focus moves on.
      var sheet = v.parentNode.querySelector('.says'), said = -1;
      var kept = function () { try { return sheet.querySelector(':focus-visible'); } catch (e) { return sheet.contains(document.activeElement); } };
      var say = function (k) { said = k; if (sheet && !kept()) [].forEach.call(says, function (p, i) { p.classList.toggle('on', i === k); }); };
      if (sheet) sheet.addEventListener('focusout', function () { setTimeout(function () { if (said >= 0) say(said); }, 0); });
      var mark = function () {
        raf = 0;
        if (!v.duration || wanted >= 0) return;
        var t = v.currentTime, k = cuts.length - 1;
        while (k > 0 && t < cuts[k]) k--;
        var end = k + 1 < cuts.length ? cuts[k + 1] : v.duration;
        if (k !== shown) {
          shown = k; say(k);
          for (var i = 0; i < items.length; i++) {
            items[i].classList.toggle('on', i === k);
            if (i === k) items[i].firstChild.setAttribute('aria-current', 'true'); else items[i].firstChild.removeAttribute('aria-current');
          }
        }
        items[k].style.setProperty('--k', clamp((t - cuts[k]) / (end - cuts[k]), 0, 1).toFixed(3));
        if (!v.paused) raf = requestAnimationFrame(mark);
      };
      // The last label asked for wins, also when the file has not arrived yet.
      var seek = function () { if (wanted < 0 || !v.readyState) return; v.currentTime = cuts[wanted] + 0.02; wanted = -1; };
      // Each label is a button that jumps to its operation.
      [].forEach.call(items, function (li, i) {
        var a = document.createElement('button'); a.type = 'button'; a.textContent = li.textContent; li.textContent = ''; li.appendChild(a);
        a.addEventListener('click', function () { wanted = i; shown = -1; say(i); held = refused = false; ops.classList.add('live'); load(); seek(); sync(); });
      });
      v.addEventListener('loadedmetadata', seek);
      v.addEventListener('playing', function () { ops.classList.add('live'); if (!raf) raf = requestAnimationFrame(mark); });
      // Also without animation frames, which browsers hold back in some states.
      v.addEventListener('seeked', function () { if (!raf) mark(); });
      v.addEventListener('timeupdate', function () { if (raf) { cancelAnimationFrame(raf); raf = 0; } mark(); });
    }
    new IntersectionObserver(function (e) { seen = e[e.length - 1].intersectionRatio >= 0.29; sync(); }, { threshold: [0, 0.3, 0.6] }).observe(v);
    films.push(sync);
  });
  document.addEventListener('visibilitychange', function () { films.forEach(function (f) { f(); }); });
  chapter();

  // Copy the address, for people whose browser has no mail program behind mailto.
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    var name = b.textContent;
    b.addEventListener('click', function () {
      var done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = name; }, 2000); };
      var old = function () {
        var t = document.createElement('textarea'); t.value = b.dataset.copy; t.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); t.remove(); b.focus();
        if (ok) return done();
        // Copying is blocked: select the visible address instead.
        var see = b.parentNode.querySelector('a[href^="mailto:"]'); getSelection().selectAllChildren(see); b.textContent = 'Press copy now';
        setTimeout(function () { b.textContent = name; }, 4000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(b.dataset.copy).then(done, old); else old();
    });
  });

  // A link that would scroll through many screens jumps instead, with a cross-fade where the browser has one.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    var to = document.getElementById(a.getAttribute('href').slice(1));
    if (!to || Math.abs(to.getBoundingClientRect().top) < innerHeight * 3) return;
    e.preventDefault();
    var go = function () {
      root.classList.remove('smooth');
      if (location.hash === a.getAttribute('href')) to.scrollIntoView(); else location.hash = a.getAttribute('href');
      requestAnimationFrame(function () { root.classList.add('smooth'); });
    };
    if (document.startViewTransition && !still) document.startViewTransition(go); else go();
  });

  // Gallery arrows.
  var rail = document.querySelector('.rail');
  if (rail) {
    var btn = document.querySelectorAll('.arrows button');
    var step = function (d) { rail.scrollBy({ left: d * (rail.firstElementChild.offsetWidth + 20), behavior: still ? 'auto' : 'smooth' }); };
    var ends = function () {
      btn[0].disabled = rail.scrollLeft < 8;
      btn[1].disabled = rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 8;
    };
    btn[0].onclick = function () { step(-1); }; btn[1].onclick = function () { step(1); };
    rail.addEventListener('scroll', ends, { passive: true }); ends();
  }

  // Bars grow once, from their starting value to their final one.
  var once = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.remove('wait'); once.unobserve(e.target); } });
  }, { threshold: 0.5 });
  if (!still) document.querySelectorAll('[data-grow]').forEach(function (t) { t.classList.add('wait'); once.observe(t); });

  // The nav takes the ground of whatever is under it.
  var nav = document.querySelector('.nav'), darks = document.querySelectorAll('[data-dark]');
  function navTone() {
    var on = false;
    darks.forEach(function (d) { var r = d.getBoundingClientRect(); if (r.top <= 26 && r.bottom > 26) on = true; });
    nav.classList.toggle('on-dark', on);
  }

  // The cell film: scroll position picks a frame. Each beat holds while its text is pinned.
  var film = document.querySelector('.film'), seq = root.classList.contains('seq') && film;
  var words = document.querySelectorAll('.say span');
  var canvas, ctx, frames = [], beats = [], tall, count, low = 0, now = 0, goal = 0, drawn = -1, dirty = true;

  // The full-size frame is fetched only once the film comes to rest, so scrolling stays smooth.
  var big = false, rest = 0, begin = null, idle = 0, more = null;
  function sharpen() {
    var n = drawn, im = new Image(), mine = frames;
    im.onload = function () { if (mine === frames && n === drawn && now === goal) paint(im); };
    im.src = 'media/film-x/' + ('00' + n).slice(-3) + '.avif';
  }
  function near() { return film.getBoundingClientRect().bottom > -innerHeight; }
  function setup() {
    var t = innerWidth < innerHeight;
    if (t === tall) return;
    tall = t; count = t ? 286 : 430; frames = new Array(count); drawn = -1; drop(); clearTimeout(rest); idle = 0;
    big = !t && innerWidth * Math.min(devicePixelRatio || 1, 2) >= 2400 && !net.saveData;
    var dir = 'media/film-' + (t ? 'm' : 'd') + '/', order = [], seen = {}, mine = frames, i = 0;
    [48, 24, 12, 6, 3].concat(net.saveData ? [] : [1]).forEach(function (s) { for (var n = 0; n < count; n += s) if (!seen[n]) { seen[n] = 1; order.push(n); } });
    function next() {
      if (mine !== frames || !order.length) return;
      if (!near()) { idle++; return; }                      // the visitor moved on: stop here, tick() resumes
      var n = order.shift(), im = new Image();
      im.onload = function () {
        if (mine !== frames) return;
        mine[n] = im; next();
        if (Math.abs(n - now * (count - 1)) < 24) { dirty = true; tick(); }
      };
      im.onerror = function () {
        if (mine !== frames) return;
        if (n === 0) { order = []; root.classList.remove('seq'); seq = null; staged = false; films.forEach(function (f) { f(); }); } else next();
      };
      im.src = dir + ('00' + n).slice(-3) + '.avif';
    }
    // The frame for the current position goes first.
    function aim() { var n = Math.round(goal * (count - 1)), at = order.indexOf(n); if (at > 0) { order.splice(at, 1); order.unshift(n); } }
    more = function () { var k = idle; idle = 0; aim(); while (k--) next(); };
    begin = function () { begin = null; aim(); for (var k = 0; k < 6; k++) next(); };
  }
  // Decoding a frame while it is being drawn costs more than a 120 Hz screen allows, so ask for the neighbours beforehand.
  var asked = {}, open = 0, lately = 0;
  function drop() { asked = {}; open = 0; lately = 0; }
  function ahead(n) {
    var far = Math.abs(n - lately) > 12 ? 3 : 10, dir = n >= lately ? 1 : -1, mine = frames, list = asked, i; lately = n;
    for (i in list) if (list[i] === 2 && Math.abs(i - n) > 14) delete list[i];
    for (i = 1; i <= far; i++) (function (k) {
      if (!mine[k] || !mine[k].decode || list[k] || open > 11) return;
      list[k] = 1; open++;
      mine[k].decode().then(function () { if (list === asked) { list[k] = 2; open--; } }, function () { if (list === asked) { delete list[k]; open--; } });
    })(n + i * dir);
  }
  function size() {
    var d = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (!w || !h || (canvas.width === w && canvas.height === h)) return;
    canvas.width = w; canvas.height = h; low = (nav.offsetHeight + 10) * d; dirty = true; draw();
  }
  function draw() {
    var want = Math.round(now * (count - 1)), n = want, o;
    for (o = 0; o < count; o++) { if (frames[want - o]) { n = want - o; break; } if (frames[want + o]) { n = want + o; break; } }
    var im = frames[n];
    if (!im || (n === drawn && !dirty)) return;
    drawn = n; dirty = false; paint(im); ahead(n);
    clearTimeout(rest); if (big) rest = setTimeout(sharpen, 140);
  }
  function paint(im) {
    var W = canvas.width, H = canvas.height, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s, x, y;
    // Frames sit on pure black, so the frame may be smaller than the screen without a visible edge.
    // The cell starts below the navigation: its highest point is at 4.6 percent of an upright frame and 9.3 percent of a wide one.
    // Upright tablets are wider than the frames were made for, so there the whole cell fits.
    // The row of cells at the end runs out of the frame on both sides, so the frame has grown to the full width by then.
    if (tall) {
      var full = W / iw, fit = Math.min(full, 1.02 * H / ih), e = clamp((drawn / (count - 1) - 0.84) / 0.07, 0, 1);
      e *= e * (3 - 2 * e); s = fit + (full - fit) * e; x = (W - iw * s) / 2;
      y = Math.max(H > ih * full ? H * 0.045 : fit < full ? H * 0.03 * (1 - e) : 0, low - 0.046 * ih * s);
    }
    // In very short windows the frame shrinks a little, so the cell still ends inside the screen.
    else { s = Math.min(Math.max(H / ih, Math.min(W / iw, 1.08 * H / ih)), (H - low) / (0.837 * ih)); x = W - iw * s; y = Math.max((H - ih * s) / 2, low - 0.093 * ih * s); }
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(im, x, y, iw * s, ih * s);
  }
  // One step of scrolling, as set in the stylesheet.
  function pace(vh) { return (film.offsetHeight - vh) / (beats.length - 1) || 1; }
  var steps = [], part = -1;
  function measure() {
    var vh = canvas.clientHeight || innerHeight, k, b, t = 0, top = film.getBoundingClientRect().top;
    var line = words.length ? words[0].parentNode.getBoundingClientRect() : null;
    // The stage is pinned. Each part owns one step of scrolling: the film holds, then moves on. The text changes once, in place.
    var n = beats.length - 1, x = clamp(-top / pace(vh), 0, n), HOLD = 0.25;
    for (k = 0; k <= n; k++) {
      b = beats[k]; var d = x - k;
      if (Math.abs(d) <= HOLD) t = b.a + (b.z - b.a) * (k === 0 ? d / HOLD : k === n ? 1 + d / HOLD : (d + HOLD) / (2 * HOLD));
      else if (d > HOLD && k < n && x < k + 1 - HOLD) t = b.z + (beats[k + 1].a - b.z) * (d - HOLD) / (1 - 2 * HOLD);
    }
    var at = Math.round(x);
    if (at !== part) {
      part = at;
      for (k = 0; k <= n; k++) {
        beats[k].el.classList.toggle('on', k === at); beats[k].el.classList.toggle('past', k < at);
        steps[k].classList.toggle('on', k === at); if (k === at) steps[k].firstChild.setAttribute('aria-current', 'true'); else steps[k].firstChild.removeAttribute('aria-current');
      }
    }
    goal = clamp(t, 0, 1);
    if (line) {
      var pr = clamp((vh * 0.82 - line.top) / (vh * 0.5 + line.height * 0.5), 0, 1) * (words.length + 3);
      words.forEach(function (w, i) { set(w, w, '--on', clamp((pr - i) / 3, 0, 1).toFixed(2)); });
    }
  }
  // Touch the page only when a value really changed.
  function set(key, el, name, val) {
    var m = key.was || (key.was = {}); if (m[name] === val) return; m[name] = val;
    el.style.setProperty(name, val);
  }
  // A link such as #tesla moves the page after this script has run. Wait for that before loading the film.
  var busy = false, last = 0, settled = !location.hash || location.hash === '#top';
  if (!settled) addEventListener('load', function () { setTimeout(function () { settled = true; tick(); }, 300); });
  // Smooth scrolling is for clicks. The first jump to a linked section is immediate.
  addEventListener('load', function () { setTimeout(function () { root.classList.add('smooth'); }, 400); });
  function tick() {
    if (busy) return; busy = true;
    requestAnimationFrame(function run() {
      navTone();
      if (seq) {
        measure();
        if (begin && settled && film.getBoundingClientRect().bottom > 0) begin(); else if (idle && near()) more();
        // Ease by elapsed time, and cut straight to the frame after a jump such as an anchor link.
        var time = performance.now(), dt = Math.min(100, time - last); last = time;
        if (Math.abs(goal - now) > 0.2) now = goal;
        now += (goal - now) * (1 - Math.exp(-dt / 90));
        if (Math.abs(goal - now) < 0.0008) now = goal;
        draw();
        if (now !== goal) return requestAnimationFrame(run);
      }
      busy = false;
    });
  }
  if (seq) {
    canvas = film.querySelector('canvas'); ctx = canvas.getContext('2d', { alpha: false });
    film.querySelectorAll('.beat').forEach(function (el) {
      var h = el.dataset.hold.split(',').map(Number);
      beats.push({ el: el, copy: el.querySelector('.copy'), a: h[0], z: h[1] });
    });
    steps = film.querySelectorAll('.steps li');
    [].forEach.call(steps, function (li, k) {
      li.firstChild.addEventListener('click', function () { scrollTo({ top: film.getBoundingClientRect().top + scrollY + k * pace(canvas.clientHeight), behavior: still ? 'auto' : 'smooth' }); });
    });
    setup(); size();
    addEventListener('resize', function () { setup(); size(); tick(); });
    // The stylesheet can land after this script on a slow connection, so follow the canvas itself too.
    if ('ResizeObserver' in window) new ResizeObserver(function () { setup(); size(); tick(); }).observe(canvas);
  }
  // Space and Page keys move one part at a time inside the two pinned sections, instead of skipping parts.
  addEventListener('keydown', function (e) {
    var dir = e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1 : e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 0;
    if (!dir || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('a,button,input,textarea,.rail'))) return;
    [seq && [film, beats.length, canvas.clientHeight], staged && [stage, chaps.length, chaps[0].offsetHeight]].some(function (g) {
      if (!g) return false;
      var step = (g[0].offsetHeight - g[2]) / (g[1] - 1), from = -g[0].getBoundingClientRect().top / step, to = dir > 0 ? Math.floor(from + 0.1) + 1 : Math.ceil(from - 0.1) - 1;
      if (from < -0.1 || from > g[1] - 0.9 || to < 0 || to > g[1] - 1) return false;
      e.preventDefault(); scrollTo({ top: scrollY + (to - from) * step, behavior: 'smooth' }); return true;
    });
  });
  addEventListener('scroll', tick, { passive: true });
  tick();
})();
