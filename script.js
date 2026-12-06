// clanielfx — small helpers: video embeds, lightbox, videography tabs.
// Videos: add data-vimeo="123456789" (or data-youtube="VIDEO_ID") to any .video element.
// data-inline plays it in place (used for the demoreel); otherwise it opens in the lightbox.

(function () {
  // A video file served directly (e.g. from R2): add data-file="https://media.claniel.com/reel.mp4"
  // to a .video element and it plays in the clanielfx player (with data-youtube as automatic backup).
  function directSrc(el) {
    return el.getAttribute('data-file') || null;
  }

  // Streaming playlists (.m3u8): Safari plays them natively; other browsers load hls.js on demand.
  var hlsLoading = null;
  function loadHlsLib() {
    if (!hlsLoading) hlsLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      // Pinned version + integrity hash: the browser refuses the file if it was ever altered.
      s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js';
      s.integrity = 'sha384-p9vgU/7IYJWd3I4STrtqxqR/2cAQlhIX7D/HrTnIMEjjcUox165b7se7sxmm3zDg';
      s.crossOrigin = 'anonymous';
      s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
    return hlsLoading;
  }
  function playHls(video, src, onReady) {
    var native = function () { video.src = src; if (onReady) video.addEventListener('loadedmetadata', onReady, { once: true }); };
    if (!window.MediaSource && video.canPlayType('application/vnd.apple.mpegurl')) { native(); return; } // iPhone
    loadHlsLib().then(function () {
      if (!window.Hls || !window.Hls.isSupported()) { native(); return; }
      var h = new window.Hls({ startLevel: -1 });
      h.loadSource(src); h.attachMedia(video);
      h.on(window.Hls.Events.MANIFEST_PARSED, function () {
        h.currentLevel = h.levels.length - 1; // always the highest quality
        if (onReady) onReady();
      });
      video._hls = h;
    }).catch(native);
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

  function openBox(node) {
    stage.innerHTML = '';
    stage.appendChild(node);
    box.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeBox() {
    box.classList.remove('open');
    stage.innerHTML = '';
    document.body.style.overflow = '';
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

  // Breakdown playbars: one video per breakdown; each stage button is a cut (data-start / data-end, in seconds)
  document.querySelectorAll('[data-breakdown]').forEach(function (bd) {
    var body = bd.querySelector('.viewer-body');
    var label = bd.querySelector('[data-stage-label]');
    var title = bd.querySelector('[data-stage-title]');
    var note = bd.querySelector('[data-stage-note]');
    var btns = bd.querySelectorAll('.stage');
    var src = bd.getAttribute('data-src');
    if (!src) return;
    var v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    var poster = bd.getAttribute('data-poster'); if (poster) v.poster = poster;
    body.innerHTML = ''; body.appendChild(v);
    // Cuts are frame numbers: data-start = first frame, data-end = first frame of the NEXT cut.
    var fps = parseFloat(bd.getAttribute('data-fps')) || 24, f = 1 / fps;
    var cut = { a: 0, b: Infinity }, ready = false;
    // seek to the middle of the first frame so the decoder never lands on the previous cut's last frame
    function toStart() { v.currentTime = cut.a + f * 0.5; }
    if ('requestVideoFrameCallback' in HTMLVideoElement.prototype) {
      // frame-exact: checked on every presented frame; jump back as soon as the cut's LAST frame is on screen
      var onFrame = function (now, meta) {
        if (meta.mediaTime >= cut.b - f * 1.5 && !v.seeking) toStart();
        v.requestVideoFrameCallback(onFrame);
      };
      v.requestVideoFrameCallback(onFrame);
    } else {
      // older browsers: timeupdate only fires ~4x a second, so loop a little early to never show the next cut
      v.addEventListener('timeupdate', function () { if (v.currentTime >= cut.b - 0.3) toStart(); });
    }
    v.addEventListener('ended', function () { toStart(); v.play().catch(function () {}); });
    function go() { if (!ready) return; toStart(); v.play().catch(function () {}); }
    function show(btn, i) {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      var name = btn.getAttribute('data-label') || btn.textContent.trim().replace(/^\d+\s*/, '');
      var tag = String(i + 1).padStart(2, '0') + ' · ' + name;
      label.textContent = tag; title.textContent = tag;
      note.textContent = btn.getAttribute('data-note') || '';
      cut = { a: (parseFloat(btn.getAttribute('data-start')) || 0) / fps, b: (parseFloat(btn.getAttribute('data-end')) || Infinity) / fps };
      go();
    }
    btns.forEach(function (b, i) { b.addEventListener('click', function () { show(b, i); }); });
    // data-thumbs: grab a real frame from each cut and use it as that stage button's thumbnail
    function grabThumbs() {
      if (!bd.hasAttribute('data-thumbs')) return;
      var g = document.createElement('video');
      g.muted = true; g.playsInline = true; g.crossOrigin = 'anonymous'; g.preload = 'auto';
      var c = document.createElement('canvas'); c.width = 320; c.height = 180;
      var ctx = c.getContext('2d'); var i = 0;
      function next() {
        if (i >= btns.length) { if (g._hls) g._hls.destroy(); g.removeAttribute('src'); return; }
        var b = btns[i];
        var t = ((parseFloat(b.getAttribute('data-start')) || 0) + 10) / fps;
        g.addEventListener('seeked', function once() {
          g.removeEventListener('seeked', once);
          try { ctx.drawImage(g, 0, 0, c.width, c.height); b.style.backgroundImage = 'url(' + c.toDataURL('image/jpeg', 0.7) + ')'; } catch (e) {}
          i++; next();
        });
        g.currentTime = t;
      }
      var begin = function () { next(); };
      if (/\.m3u8(\?|$)/i.test(src)) playHls(g, src, function () { g.addEventListener('loadeddata', begin, { once: true }); if (g.readyState >= 2) begin(); });
      else { g.src = src; g.addEventListener('loadeddata', begin, { once: true }); }
    }
    function start() {
      ready = true;
      setTimeout(grabThumbs, 600);
      var cur = bd.querySelector('.stage[aria-pressed="true"]') || btns[0];
      show(cur, Array.prototype.indexOf.call(btns, cur));
    }
    // only start loading when the breakdown scrolls near the screen
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        if (/\.m3u8(\?|$)/i.test(src)) playHls(v, src, start);
        else { v.src = src; v.addEventListener('loadedmetadata', start, { once: true }); }
      }
    }, { rootMargin: '300px' });
    io.observe(bd);
  });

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
