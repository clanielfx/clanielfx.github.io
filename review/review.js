// clanielfx client review. Everything about the video comes from the part of the link after '#',
// which is never sent to a server. All text from the link is written with textContent (never HTML).
(function () {
  var q = new URLSearchParams(location.hash.slice(1));
  var id = q.get('v') || '';
  var okId = /^[\w-]{20,80}$/.test(id);
  var project = (q.get('p') || 'Review').slice(0, 120);
  var ver = (q.get('ver') || '').slice(0, 20);
  var $ = function (s) { return document.getElementById(s); };

  document.title = project + (ver ? ' ' + ver : '') + ' — Client review';
  $('rv-title').textContent = project;
  $('rv-ver').textContent = ver ? ver.toUpperCase() : 'IN REVIEW';

  var ICON = {
    play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>',
    pause: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
    vol: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>',
    mute: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    full: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
  };
  function tc(s) {
    s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }
  var dl = $('rv-dl');
  var yt = q.get('y') || '';
  var okYt = /^[\w-]{11}$/.test(yt);
  var frame = $('rv-frame');
  var player = null;      // the YouTube iframe, when there is one
  var now = null;         // current playback time reported by YouTube (seconds)
  function mount(src, refPolicy) {
    var f = document.createElement('iframe');
    f.src = src;
    f.allow = 'autoplay; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    f.referrerPolicy = refPolicy;
    f.title = project;
    frame.innerHTML = ''; frame.appendChild(f);
    return f;
  }
  if (okYt) {
    // YouTube (unlisted) streams the video (up to 4K), but its interface is hidden: no YouTube controls,
    // logo, title or suggestions. The clanielfx controls below drive it through YouTube's player messages.
    frame.classList.add('cfx-player', 'rv-yt', 'loading');
    frame.tabIndex = 0;
    player = mount('https://www.youtube-nocookie.com/embed/' + yt + '?controls=0&disablekb=1&fs=0&rel=0&iv_load_policy=3' +
      '&playsinline=1&enablejsapi=1&origin=' + encodeURIComponent(location.origin), 'strict-origin');  // YouTube needs the origin; the # part is never sent
    player.tabIndex = -1;
    frame.insertAdjacentHTML('beforeend',
      '<div class="rv-click" aria-hidden="true"></div>' +
      '<div class="cfx-spin" aria-hidden="true"></div>' +
      '<button type="button" class="rv-big" aria-label="Play">' + ICON.play + '</button>' +
      '<div class="cfx-bar">' +
        '<button type="button" class="cfx-btn rv-pp" aria-label="Play">' + ICON.play + '</button>' +
        '<span class="cfx-time">0:00 / 0:00</span>' +
        '<div class="cfx-track"><div class="cfx-prog"></div>' +
        '<input class="cfx-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek"></div>' +
        '<button type="button" class="cfx-btn rv-mute" aria-label="Mute">' + ICON.vol + '</button>' +
        '<button type="button" class="cfx-btn rv-fs" aria-label="Fullscreen">' + ICON.full + '</button>' +
      '</div>');
    // our own poster until playback starts, so YouTube's start screen (title, logo, red button) never shows
    var poster = document.createElement('div'); poster.className = 'rv-poster'; frame.appendChild(poster);
    (function () {
      var hi = new Image();
      hi.onload = function () { poster.style.backgroundImage = 'url(' + (hi.naturalWidth > 120 ? hi.src : 'https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg') + ')'; };
      hi.src = 'https://i.ytimg.com/vi/' + yt + '/maxresdefault.jpg';
    })();
    var pp = frame.querySelector('.rv-pp'), big = frame.querySelector('.rv-big'), mu = frame.querySelector('.rv-mute');
    var seekEl = frame.querySelector('.cfx-seek'), prog = frame.querySelector('.cfx-prog'), timeEl = frame.querySelector('.cfx-time');
    var dur = 0, state = -1, muted = false, scrubbing = false, hideT, started = false;
    var YT = 'https://www.youtube-nocookie.com';
    function cmd(func, args) { player.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), YT); }
    function playing() { return state === 1 || state === 3; }
    function toggle() { if (playing()) cmd('pauseVideo'); else { cmd('playVideo'); started = true; } }
    function draw() {
      var t = now || 0;
      prog.style.width = (dur ? t / dur * 100 : 0) + '%';
      if (!scrubbing && dur) seekEl.value = Math.round(t / dur * 1000);
      timeEl.textContent = tc(t) + ' / ' + tc(dur);
      var p = playing();
      pp.innerHTML = p ? ICON.pause : ICON.play; pp.setAttribute('aria-label', p ? 'Pause' : 'Play');
      frame.classList.toggle('rv-paused', !p);
      frame.classList.toggle('rv-ended', state === 0);
      if (state === 1) frame.classList.add('rv-started');
      frame.classList.toggle('loading', state === 3 || (started && state === -1));
    }
    function wake() {
      frame.classList.remove('idle'); clearTimeout(hideT);
      hideT = setTimeout(function () { if (playing()) frame.classList.add('idle'); }, 2500);
    }
    player.addEventListener('load', function () {
      player.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'rv' }), YT);
      frame.classList.remove('loading');
    });
    window.addEventListener('message', function (e) {
      if (e.origin !== YT || e.source !== player.contentWindow) return;
      var d; try { d = JSON.parse(e.data); } catch (err) { return; }
      var i = d && d.info; if (!i) return;
      if (typeof i.currentTime === 'number') { now = i.currentTime; $('rv-now').hidden = false; }
      if (typeof i.duration === 'number' && i.duration > 0) dur = i.duration;
      if (typeof i.playerState === 'number') state = i.playerState;
      if (typeof i.muted === 'boolean') { muted = i.muted; mu.innerHTML = muted ? ICON.mute : ICON.vol; }
      draw();
    });
    frame.querySelector('.rv-click').addEventListener('click', toggle);
    big.addEventListener('click', toggle);
    pp.addEventListener('click', toggle);
    mu.addEventListener('click', function () { cmd(muted ? 'unMute' : 'mute'); muted = !muted; mu.innerHTML = muted ? ICON.mute : ICON.vol; });
    frame.querySelector('.rv-fs').addEventListener('click', function () {
      if (document.fullscreenElement) document.exitFullscreen(); else if (frame.requestFullscreen) frame.requestFullscreen();
    });
    seekEl.addEventListener('input', function () { scrubbing = true; if (dur) { now = seekEl.value / 1000 * dur; cmd('seekTo', [now, true]); draw(); } });
    seekEl.addEventListener('change', function () { scrubbing = false; });
    frame.addEventListener('mousemove', wake);
    frame.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
      else if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); now = Math.max(0, Math.min(dur, (now || 0) + (k === 'ArrowRight' ? 5 : -5))); cmd('seekTo', [now, true]); draw(); }
      else if (k === 'm') mu.click();
      else if (k === 'f') frame.querySelector('.rv-fs').click();
      wake();
    });
    draw();
  } else if (okId) {
    mount('https://drive.google.com/file/d/' + id + '/preview', 'no-referrer');
  }
  if (okId) dl.href = 'https://drive.google.com/uc?export=download&id=' + id;
  else dl.hidden = true;
  function seek(s) {
    if (player) player.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [s, true] }), 'https://www.youtube-nocookie.com');
  }
  function fillNow() { if (now !== null) $('rv-t').value = tc(now); }
  $('rv-now').addEventListener('click', fillNow);
  // starting a note grabs the current time automatically
  $('rv-n').addEventListener('focus', function () { if (now !== null && !$('rv-t').dataset.manual) fillNow(); });
  $('rv-t').addEventListener('input', function () { $('rv-t').dataset.manual = '1'; });

  // ---- notes (kept in this browser only, per video) ----
  var KEY = 'cfx-review:' + (okId ? id : 'none');
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }
  var notes = load();
  try { $('rv-who').value = localStorage.getItem('cfx-review:name') || ''; } catch (e) {}

  function secs(t) { var p = t.split(':').map(Number); return p.reduce(function (a, b) { return a * 60 + b; }, 0); }
  function render() {
    notes.sort(function (a, b) { return secs(a.t) - secs(b.t); });
    var ol = $('rv-list'); ol.innerHTML = '';
    notes.forEach(function (n, i) {
      var li = document.createElement('li');
      var t = document.createElement(player ? 'button' : 'span'); t.className = 'mono accent rv-tc'; t.textContent = n.t;
      if (player) { t.type = 'button'; t.title = 'Jump to ' + n.t; t.addEventListener('click', function () { seek(secs(n.t)); }); }
      var p = document.createElement('p'); p.textContent = n.n;
      var x = document.createElement('button'); x.type = 'button'; x.className = 'rv-del'; x.textContent = '✕';
      x.setAttribute('aria-label', 'Delete note at ' + n.t);
      x.addEventListener('click', function () { notes.splice(i, 1); save(notes); render(); });
      li.appendChild(t); li.appendChild(p); li.appendChild(x); ol.appendChild(li);
    });
    $('rv-count').textContent = notes.length ? '(' + notes.length + ')' : '';
    $('rv-mail').disabled = $('rv-copy').disabled = !notes.length;
  }
  $('rv-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('rv-t').value.trim(), n = $('rv-n').value.trim();
    if (!/^\d{1,2}(:[0-5]\d){1,2}$/.test(t) || !n) return;
    notes.push({ t: t, n: n.slice(0, 1000) }); save(notes); render();
    $('rv-n').value = ''; delete $('rv-t').dataset.manual; $('rv-n').blur();
  });
  $('rv-who').addEventListener('change', function () { try { localStorage.setItem('cfx-review:name', $('rv-who').value.trim()); } catch (e) {} });

  function text() {
    var who = $('rv-who').value.trim();
    return project + (ver ? ' ' + ver : '') + ' — review notes' + (who ? ' from ' + who : '') + '\n\n' +
      notes.map(function (n) { return n.t + '  ' + n.n; }).join('\n') + '\n';
  }
  $('rv-mail').addEventListener('click', function () {
    var subject = 'Review notes: ' + project + (ver ? ' ' + ver : '');
    location.href = 'mailto:claniel@claniel.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text());
  });
  $('rv-copy').addEventListener('click', function () {
    var b = $('rv-copy');
    (navigator.clipboard ? navigator.clipboard.writeText(text()) : Promise.reject())
      .then(function () { b.textContent = 'Copied ✓'; }, function () { b.textContent = 'Copy failed'; })
      .then(function () { setTimeout(function () { b.textContent = 'Copy notes'; }, 1800); });
  });
  render();
})();
