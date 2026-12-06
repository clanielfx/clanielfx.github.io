// clanielfx — small helpers: video embeds, lightbox, videography tabs.
// Videos: add data-vimeo="123456789" (or data-youtube="VIDEO_ID") to any .video element.
// data-inline plays it in place (used for the demoreel); otherwise it opens in the lightbox.

(function () {
  // A video file served directly (e.g. a self-hosted reel): add data-file="media/reel.mp4"
  // to a .video element and it plays in the clanielfx player (with data-youtube as automatic backup).
  function directSrc(el) {
    return el.getAttribute('data-file') || null;
  }

  function fmt(t) {
    if (!isFinite(t)) return '0:00';
    t = Math.floor(t); var m = Math.floor(t / 60), s = t % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  var ICON = {
    play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>',
    pause: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
    vol: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>',
    mute: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    full: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
  };

  // Builds the clanielfx player inside `host` and starts playback.
  function mountPlayer(host, src, fallback) {
    host.innerHTML = '';
    host.classList.add('cfx-player');
    host.style.cursor = 'default';
    var label = host.getAttribute('data-quality') || 'SOURCE';
    host.insertAdjacentHTML('beforeend',
      '<video playsinline preload="auto"></video>' +
      '<div class="cfx-spin" aria-hidden="true"></div>' +
      '<div class="cfx-msg" hidden></div>' +
      '<div class="cfx-bar">' +
        '<button type="button" class="cfx-btn cfx-play" aria-label="Pause">' + ICON.pause + '</button>' +
        '<span class="cfx-time">0:00 / 0:00</span>' +
        '<div class="cfx-track"><div class="cfx-buf"></div><div class="cfx-prog"></div>' +
        '<input class="cfx-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek"></div>' +
        '<span class="cfx-q">' + label + '</span>' +
        '<button type="button" class="cfx-btn cfx-vol" aria-label="Mute">' + ICON.vol + '</button>' +
        '<button type="button" class="cfx-btn cfx-full" aria-label="Fullscreen">' + ICON.full + '</button>' +
      '</div>');
    var v = host.querySelector('video'), bar = host.querySelector('.cfx-bar');
    var bPlay = host.querySelector('.cfx-play'), bVol = host.querySelector('.cfx-vol'), bFull = host.querySelector('.cfx-full');
    var seek = host.querySelector('.cfx-seek'), prog = host.querySelector('.cfx-prog'), buf = host.querySelector('.cfx-buf');
    var time = host.querySelector('.cfx-time'), msg = host.querySelector('.cfx-msg');
    var scrubbing = false, hideT;

    function sync() {
      var d = v.duration || 0, p = d ? v.currentTime / d : 0;
      prog.style.width = (p * 100) + '%';
      if (!scrubbing) seek.value = Math.round(p * 1000);
      time.textContent = fmt(v.currentTime) + ' / ' + fmt(d);
      if (v.buffered.length && d) buf.style.width = (v.buffered.end(v.buffered.length - 1) / d * 100) + '%';
    }
    function toggle() { v.paused ? v.play() : v.pause(); }
    function wake() {
      host.classList.remove('idle'); clearTimeout(hideT);
      hideT = setTimeout(function () { if (!v.paused) host.classList.add('idle'); }, 2500);
    }

    v.addEventListener('timeupdate', sync);
    v.addEventListener('progress', sync);
    v.addEventListener('loadedmetadata', sync);
    v.addEventListener('waiting', function () { host.classList.add('loading'); });
    v.addEventListener('playing', function () { host.classList.remove('loading'); wake(); });
    v.addEventListener('canplay', function () { host.classList.remove('loading'); });
    v.addEventListener('play', function () { bPlay.innerHTML = ICON.pause; bPlay.setAttribute('aria-label', 'Pause'); });
    v.addEventListener('pause', function () { bPlay.innerHTML = ICON.play; bPlay.setAttribute('aria-label', 'Play'); host.classList.remove('idle'); });
    v.addEventListener('ended', function () { host.classList.remove('idle'); });
    v.addEventListener('error', function () {
      host.classList.remove('loading');
      msg.hidden = false;
      msg.innerHTML = 'Couldn\u2019t load the video.' + (fallback ? ' <button type="button" class="cfx-fb">Play on YouTube instead</button>' : '');
      var fb = msg.querySelector('.cfx-fb');
      if (fb) fb.addEventListener('click', function (e) { e.stopPropagation(); host.classList.remove('cfx-player'); host.innerHTML = ''; host.appendChild(iframe(fallback)); });
    });
    v.addEventListener('click', toggle);
    bPlay.addEventListener('click', function (e) { e.stopPropagation(); toggle(); });
    bVol.addEventListener('click', function (e) {
      e.stopPropagation(); v.muted = !v.muted;
      bVol.innerHTML = v.muted ? ICON.mute : ICON.vol; bVol.setAttribute('aria-label', v.muted ? 'Unmute' : 'Mute');
    });
    bFull.addEventListener('click', function (e) {
      e.stopPropagation();
      if (document.fullscreenElement) document.exitFullscreen();
      else if (host.requestFullscreen) host.requestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
    });
    seek.addEventListener('input', function () {
      scrubbing = true;
      if (v.duration) { v.currentTime = seek.value / 1000 * v.duration; sync(); }
    });
    seek.addEventListener('change', function () { scrubbing = false; });
    bar.addEventListener('click', function (e) { e.stopPropagation(); });
    host.addEventListener('mousemove', wake);
    host.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
      else if (k === 'ArrowRight') { e.preventDefault(); v.currentTime = Math.min(v.duration || 0, v.currentTime + 5); }
      else if (k === 'ArrowLeft') { e.preventDefault(); v.currentTime = Math.max(0, v.currentTime - 5); }
      else if (k === 'f') { bFull.click(); }
      else if (k === 'm') { bVol.click(); }
      wake();
    });

    host.classList.add('loading');
    v.src = src;
    var p = v.play();
    if (p && p.catch) p.catch(function () { /* autoplay blocked: user presses play */ });
    host.focus();
  }

  function embedUrl(el) {
    var v = el.getAttribute('data-vimeo');
    var y = el.getAttribute('data-youtube');
    // unlisted Vimeo videos also need their private key: data-vimeo-h="56a86691b8"
    var vh = el.getAttribute('data-vimeo-h');
    if (v) return 'https://player.vimeo.com/video/' + encodeURIComponent(v) + '?autoplay=1&title=0&byline=0&portrait=0' + (vh ? '&h=' + encodeURIComponent(vh) : '');
    // data-yt-start / data-yt-end (whole seconds) trim a YouTube video without re-uploading it
    var ys = parseInt(el.getAttribute('data-yt-start'), 10), ye = parseInt(el.getAttribute('data-yt-end'), 10);
    if (y) return 'https://www.youtube-nocookie.com/embed/' + y + '?autoplay=1&rel=0' + (ys > 0 ? '&start=' + ys : '') + (ye > 0 ? '&end=' + ye : '');
    // Google Drive (file shared as 'anyone with the link'): data-gdrive="FILE_ID"
    var g = el.getAttribute('data-gdrive');
    if (g && /^[\w-]+$/.test(g)) return 'https://drive.google.com/file/d/' + g + '/preview';
    return null;
  }

  function iframe(src) {
    var f = document.createElement('iframe');
    f.src = src;
    f.allow = 'autoplay; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    f.title = 'Video player';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    return f;
  }

  // Lightbox
  var box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = '<button class="close" type="button" aria-label="Close">ESC ✕</button><div class="stage"></div>';
  document.body.appendChild(box);
  var stage = box.querySelector('.stage');

  var lastFocus = null;
  function openBox(node) {
    lastFocus = document.activeElement;
    stage.innerHTML = '';
    stage.appendChild(node);
    box.classList.add('open');
    document.body.style.overflow = 'hidden';
    box.querySelector(".close").focus({ preventScroll: true });
  }
  function closeBox() {
    var wasOpen = box.classList.contains('open');
    box.classList.remove('open');
    if (!wasOpen) return;
    stage.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  box.addEventListener('click', function (e) {
    if (e.target === box || e.target.closest('.close')) closeBox();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeBox();
  });

  // Videos
  document.querySelectorAll('.video').forEach(function (el) {
    el.setAttribute('tabindex', '0');
    function play() {
      if (el.classList.contains('cfx-player')) return; // already playing
      var direct = directSrc(el);
      var src = embedUrl(el);
      if (direct) {
        if (el.hasAttribute('data-inline')) {
          el.style.backgroundImage = 'none';
          mountPlayer(el, direct, src);
        } else {
          var host = document.createElement('div');
          host.className = 'video';
          host.setAttribute('tabindex', '0');
          host.setAttribute('data-quality', el.getAttribute('data-quality') || '');
          openBox(host);
          mountPlayer(host, direct, src);
        }
        return;
      }
      if (!src) return; // placeholder with no video yet
      if (el.hasAttribute('data-inline')) {
        el.innerHTML = '';
        el.appendChild(iframe(src));
      } else {
        var wrap = document.createElement('div');
        wrap.className = 'video';
        wrap.appendChild(iframe(src));
        openBox(wrap);
      }
    }
    el.addEventListener('click', play);
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); }
    });
  });

  // Photo lightbox
  document.querySelectorAll('.gallery a[href], .job a[href], .ed-grid a[href], .lg a[href]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!/\.(jpe?g|png|webp|avif)(\?|$)/i.test(a.getAttribute('href'))) return;
      e.preventDefault();
      var img = document.createElement('img');
      img.src = a.getAttribute('href');
      img.alt = (a.querySelector('img') || {}).alt || '';
      openBox(img);
    });
  });

  // Breakdown playbars: each stage button plays its own frame-exact clip (data-clip) on loop
  document.querySelectorAll('[data-breakdown]').forEach(function (bd) {
    var body = bd.querySelector('.viewer-body');
    var label = bd.querySelector('[data-stage-label]');
    var title = bd.querySelector('[data-stage-title]');
    var note = bd.querySelector('[data-stage-note]');
    var btns = bd.querySelectorAll('.stage');
    var src = bd.getAttribute('data-src');
    if (!src) return;
    // Two stacked <video>s: the next stage loads in the hidden one and only swaps in once its first
    // frame is ready, so switching never shows black. Every stage is its own frame-exact clip, so the
    // loop can't show a frame of the next stage.
    function mk() {
      var el = document.createElement('video');
      el.muted = true; el.playsInline = true; el.preload = 'auto'; el.loop = true;
      el.setAttribute('aria-hidden', 'true');
      return el;
    }
    var front = mk(), back = mk();
    var poster = bd.getAttribute('data-poster'); if (poster) front.poster = poster;
    body.innerHTML = '';
    body.appendChild(back); body.appendChild(front);
    back.style.visibility = 'hidden';
    var ready = false, want = null, blobs = {};
    // Size: phones (or data-saver / slow connections) get the 720p clips, everything else 1080p.
    var conn = navigator.connection || {};
    var small = window.matchMedia('(max-width: 760px)').matches || conn.saveData ||
                /(^|-)(2g|3g)$/.test(conn.effectiveType || '');
    var tier = small ? '_m' : '_hd';
    function clipOf(btn) { return (btn.getAttribute('data-clip') || src).replace(/\.mp4$/, tier + '.mp4'); }
    function urlFor(c) { return blobs[c] || c; }
    // load every stage clip of this breakdown into memory (one after another) once it's on screen
    function preloadAll(first) {
      if (conn.saveData) return;  // respect data-saver: load each stage only when it's clicked
      // the first clip is already streaming in the player, so only fetch the others
      var list = Array.prototype.map.call(btns, clipOf).filter(function (c) { return c !== first; });
      (function next(i) {
        if (i >= list.length) return;
        var c = list[i];
        if (blobs[c]) return next(i + 1);
        fetch(c).then(function (r) { return r.ok ? r.blob() : null; })
          .then(function (b) { if (b) blobs[c] = URL.createObjectURL(b); next(i + 1); })
          .catch(function () { next(i + 1); });
      })(0);
    }
    function swapTo(c) {
      want = c;
      var u = urlFor(c);
      if (front.dataset.clip === c) { front.currentTime = 0; front.play().catch(function () {}); return; }
      back.pause();
      back.dataset.clip = c;
      back.src = u;
      var done = false;
      function reveal() {
        if (done || want !== c) return; done = true;
        back.style.visibility = 'visible'; front.style.visibility = 'hidden';
        front.pause();
        var t = front; front = back; back = t;
        body.appendChild(front);  // keep the live one on top
        front.removeAttribute('poster');
      }
      back.addEventListener('loadeddata', function () {
        back.currentTime = 0;
        var p = back.play();
        if ('requestVideoFrameCallback' in back) back.requestVideoFrameCallback(reveal); else reveal();
        if (p && p.catch) p.catch(reveal);
      }, { once: true });
      back.load();
    }
    function show(btn, i) {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      var name = btn.getAttribute('data-label') || btn.textContent.trim().replace(/^\d+\s*/, '');
      var tag = String(i + 1).padStart(2, '0') + ' · ' + name;
      label.textContent = tag; title.textContent = tag;
      note.textContent = btn.getAttribute('data-note') || '';
      if (ready) swapTo(clipOf(btn));
    }
    btns.forEach(function (b, i) { b.addEventListener('click', function () { show(b, i); }); });
    function start() {
      ready = true;
      var cur = bd.querySelector('.stage[aria-pressed="true"]') || btns[0];
      show(cur, Array.prototype.indexOf.call(btns, cur));
      preloadAll(clipOf(cur));
    }
    // only start loading when the breakdown scrolls near the screen
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); }
    }, { rootMargin: '400px' });
    // pause the loop while the breakdown is off screen (saves battery, smoother scrolling on phones)
    var vis = new IntersectionObserver(function (es) {
      var on = es[es.length - 1].isIntersecting;
      if (!ready) return;
      if (on) front.play().catch(function () {}); else { front.pause(); back.pause(); }
    });
    vis.observe(bd);
    io.observe(bd);
  });

  // Lazy thumbnails: .video[data-bg] only loads its picture when it's about to scroll into view
  var lazy = document.querySelectorAll('.video[data-bg]');
  if (lazy.length) {
    var lio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        el.style.backgroundImage = 'url("' + el.getAttribute('data-bg').replace(/["\\]/g, '') + '")';
        el.removeAttribute('data-bg');
        lio.unobserve(el);
      });
    }, { rootMargin: '600px' });
    lazy.forEach(function (el) { lio.observe(el); });
  }

  // Videography tabs
  var tabs = document.querySelectorAll('.tabs [data-filter]');
  tabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var f = btn.getAttribute('data-filter');
      tabs.forEach(function (b) { b.setAttribute('aria-selected', b === btn ? 'true' : 'false'); });
      document.querySelectorAll('[data-cat]').forEach(function (card) {
        card.hidden = !(f === 'all' || card.getAttribute('data-cat') === f);
      });
    });
  });
})();

// Node wires: draw the page as a Houdini network. Every [data-node] is a node with an input dot on top
// and an output dot underneath; consecutive nodes are wired together. On wide screens two small side
// networks (pyro and FLIP) are drawn in the margins and wired into the first and third breakdowns.
(function () {
  var nodes = document.querySelectorAll('[data-node]');
  if (nodes.length < 2) return;
  var NS = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'net'); svg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(svg);
  function el(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    svg.appendChild(e); return e;
  }
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches, wid = 0;
  function wire(x1, y1, x2, y2, cls) {
    var m = Math.max(40, (y2 - y1) / 2);
    var p = el('path', { d: 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + (y1 + m) + ' ' + x2 + ' ' + (y2 - m) + ' ' + x2 + ' ' + y2, 'class': cls || '' });
    if (!still) flow(p);
  }
  // Points flowing down a wire, like particles advected along a curve: every few seconds a short
  // streak of 4 points (head bright, tail fading) runs from the output to the next node's input.
  function flow(path) {
    var id = 'w' + (wid++), len = path.getTotalLength();
    path.setAttribute('id', id);
    var dur = Math.max(1.6, len / 90), every = dur + 2.5 + Math.random() * 3, off = Math.random() * every;
    for (var k = 0; k < 4; k++) {
      var c = el('circle', { r: (2.2 - k * 0.4).toFixed(1), 'class': 'pt', opacity: 0 });
      c.style.fillOpacity = (0.9 - k * 0.2).toFixed(2);
      var t0 = (off + k * 0.05).toFixed(2) + 's', frac = (dur / every).toFixed(3);
      var mv = document.createElementNS(NS, 'animateMotion');
      mv.setAttribute('dur', every + 's'); mv.setAttribute('begin', t0); mv.setAttribute('repeatCount', 'indefinite');
      mv.setAttribute('keyPoints', '0;1;1'); mv.setAttribute('keyTimes', '0;' + frac + ';1'); mv.setAttribute('calcMode', 'linear');
      var mp = document.createElementNS(NS, 'mpath'); mp.setAttribute('href', '#' + id); mv.appendChild(mp);
      var op = document.createElementNS(NS, 'animate');
      op.setAttribute('attributeName', 'opacity'); op.setAttribute('dur', every + 's'); op.setAttribute('begin', t0);
      op.setAttribute('repeatCount', 'indefinite'); op.setAttribute('values', '0;1;1;0;0');
      op.setAttribute('keyTimes', '0;' + (frac * 0.1).toFixed(3) + ';' + (frac * 0.85).toFixed(3) + ';' + frac + ';1');
      c.appendChild(mv); c.appendChild(op);
    }
  }
  function box(r) {
    var b = r.getBoundingClientRect();
    return { l: b.left + scrollX, t: b.top + scrollY, w: b.width, h: b.height };
  }
  var SIDE = {
    left: { target: 0, names: ['sphere1', 'scatter1', 'pyrosource1', 'pyrosolver1', 'OUT_SMOKE'] },
    right: { target: 2, names: ['grid1', 'flipsource1', 'flipsolver1', 'vdbfromparticles1', 'OUT_FLIP'] }
  };
  function sideNet(side, b, gutter) {
    var NW = 84, NH = 22, GAP = 56, n = SIDE[side].names.length;
    var x = side === 'left' ? 28 : b.l + b.w + gutter - 28 - NW;
    var y0 = b.t - (n * NH + (n - 1) * GAP) - 40;
    SIDE[side].names.forEach(function (name, i) {
      var y = y0 + i * (NH + GAP), last = i === n - 1, c = last ? ' disp' : '';
      if (i) wire(x + NW / 2, y - GAP, x + NW / 2, y, 'side');
      el('rect', { x: x, y: y, width: NW, height: NH, rx: 4, 'class': 'n-box' + c });
      el('rect', { x: x + NW - 12, y: y, width: 12, height: NH, rx: 3, 'class': 'n-flag' + c });
      var lx = side === 'left' ? x + NW + 10 : x - 10;
      el('text', { x: lx, y: y + 15, 'text-anchor': side === 'left' ? 'start' : 'end', 'class': c.trim() }, name);
    });
    // OUT node -> the breakdown's top edge, entering from the side like a second input
    var ox = x + NW / 2, oy = y0 + (n - 1) * (NH + GAP) + NH;
    var ix = side === 'left' ? b.l + 28 : b.l + b.w - 28;
    wire(ox, oy, ix, b.t, 'side');
    el('circle', { cx: ix, cy: b.t, r: 4, 'class': 'dot' });
  }
  function draw() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var doc = document.documentElement;
    svg.setAttribute('width', 0); svg.setAttribute('height', 0);   // measure the page without the wire layer
    svg.setAttribute('width', doc.clientWidth); svg.setAttribute('height', doc.scrollHeight);
    var bs = [].map.call(nodes, box).filter(function (b) { return b.h > 0; });
    bs.forEach(function (b, i) {
      var cx = b.l + b.w / 2;
      if (i) { var p = bs[i - 1]; wire(p.l + p.w / 2, p.t + p.h, cx, b.t); }
      if (i) el('circle', { cx: cx, cy: b.t, r: 4, 'class': 'dot' });
      if (i < bs.length - 1) el('circle', { cx: cx, cy: b.t + b.h, r: 4, 'class': 'dot' });
    });
    var bds = document.querySelectorAll('.breakdown[data-node]');
    var gutter = bds.length ? bds[0].getBoundingClientRect().left : 0;
    if (gutter >= 250) {
      ['left', 'right'].forEach(function (s) {
        var t = bds[SIDE[s].target]; if (t) sideNet(s, box(t), gutter);
      });
    }
  }
  var raf = 0;
  function later() { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }
  draw();
  if ('ResizeObserver' in window) new ResizeObserver(later).observe(document.body);
  addEventListener('resize', later);
  addEventListener('load', later);
})();
