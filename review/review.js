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

  // optional extras from the link: d = delivery date, due = notes deadline (YYYY-MM-DD), hd = 1080p Drive file
  function day(k) {
    var v = q.get(k) || '', m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return '';
    var dt = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(dt) ? '' : dt.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  var sent = day('d'), due = day('due');
  if (sent || due) {
    var meta = $('rv-meta'), bits = [];
    if (ver) bits.push(ver);
    if (sent) bits.push('Delivered ' + sent);
    meta.textContent = bits.join(' · ');
    if (due) {
      var b = document.createElement('b'); b.textContent = (bits.length ? ' · ' : '') + 'Notes by ' + due;
      meta.appendChild(b);
    }
    meta.hidden = false;
  }
  var hdId = q.get('hd') || '', okHd = /^[\w-]{20,80}$/.test(hdId);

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
  // Drive API key, public by design: Google only accepts it from claniel.com and only for the Drive API,
  // so it can only read files that are already shared "anyone with the link".
  var DRIVE_KEY = 'AIzaSyCK07EDolZKZ1_4-HKfXvj1-EsSI09CzzY';
  var dl = $('rv-dl');
  var frame = $('rv-frame');
  var drv = null;         // the clanielfx player for the Drive file (null if it fell back to Drive's own player)
  var now = null;         // current playback time (seconds)
  function mount(src, refPolicy) {
    var f = document.createElement('iframe');
    f.src = src;
    f.allow = 'autoplay; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    f.referrerPolicy = refPolicy;
    f.title = project;
    frame.innerHTML = ''; frame.className = 'rv-frame'; frame.appendChild(f);
    return f;
  }

  // ---- clanielfx controls
  function controls(d) {
    frame.classList.add('cfx-player', 'rv-yt');
    frame.tabIndex = 0;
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
    var pp = frame.querySelector('.rv-pp'), mu = frame.querySelector('.rv-mute');
    var seekEl = frame.querySelector('.cfx-seek'), prog = frame.querySelector('.cfx-prog'), timeEl = frame.querySelector('.cfx-time');
    var scrubbing = false, hideT, muted = false;
    d.draw = function () {
      var t = now || 0, dur = d.dur();
      prog.style.width = (dur ? t / dur * 100 : 0) + '%';
      if (!scrubbing && dur) seekEl.value = Math.round(t / dur * 1000);
      timeEl.textContent = tc(t) + ' / ' + tc(dur);
      var p = d.playing();
      pp.innerHTML = p ? ICON.pause : ICON.play; pp.setAttribute('aria-label', p ? 'Pause' : 'Play');
      frame.classList.toggle('rv-paused', !p);
      if (d.started()) frame.classList.add('rv-started');
      frame.classList.toggle('loading', d.loading());
      if (now !== null) $('rv-now').hidden = false;
    };
    d.showMuted = function (m) { muted = m; mu.innerHTML = m ? ICON.mute : ICON.vol; mu.setAttribute('aria-label', m ? 'Unmute' : 'Mute'); };
    function wake() {
      frame.classList.remove('idle'); clearTimeout(hideT);
      hideT = setTimeout(function () { if (d.playing()) frame.classList.add('idle'); }, 2500);
    }
    d.go = function (s) { var dur = d.dur(); now = Math.max(0, dur ? Math.min(dur, s) : s); d.seekTo(now); d.draw(); };
    frame.querySelector('.rv-click').addEventListener('click', d.toggle);
    frame.querySelector('.rv-big').addEventListener('click', d.toggle);
    pp.addEventListener('click', d.toggle);
    mu.addEventListener('click', function () { d.setMuted(!muted); d.showMuted(!muted); });
    frame.querySelector('.rv-fs').addEventListener('click', function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (frame.requestFullscreen) frame.requestFullscreen();
      else if (d.video && d.video.webkitEnterFullscreen) d.video.webkitEnterFullscreen();   // iPhone
    });
    seekEl.addEventListener('input', function () { scrubbing = true; var dur = d.dur(); if (dur) d.go(seekEl.value / 1000 * dur); });
    seekEl.addEventListener('change', function () { scrubbing = false; });
    frame.addEventListener('mousemove', wake);
    frame.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === ' ' || k === 'k') { e.preventDefault(); d.toggle(); }
      else if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); d.go((now || 0) + (k === 'ArrowRight' ? 5 : -5)); }
      else if (k === 'm') mu.click();
      else if (k === 'f') frame.querySelector('.rv-fs').click();
      wake();
    });
    d.draw();
    return d;
  }

  // Default playback: Google Drive's own player (up to 1080p; the Download button gives the 4K original).
  function mountDrive() {
    drv = null; now = null; $('rv-now').hidden = true;
    mount('https://drive.google.com/file/d/' + id + '/preview', 'no-referrer');
    if (typeof notes !== 'undefined') render();
  }
  // Compare mode: the original files (up to 4K) streamed straight from Drive through the Drive API, in the
  // clanielfx player, so two versions can be played in sync. The key is public by design: Google only accepts
  // it from claniel.com pages and only for the Drive API, so it can only read files shared "anyone with the link".
  function mountFile(onFail) {
    var v = document.createElement('video');
    v.playsInline = true; v.preload = 'auto';
    v.src = 'https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&key=' + DRIVE_KEY;
    frame.innerHTML = ''; frame.className = 'rv-frame'; frame.appendChild(v);
    var waiting = false, vstarted = false;
    drv = controls({
      video: v,
      toggle: function () { if (v.paused || v.ended) { vstarted = true; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else v.pause(); },
      playing: function () { return !v.paused && !v.ended; },
      dur: function () { return isFinite(v.duration) ? v.duration : 0; },
      seekTo: function (s) { v.currentTime = s; },
      setMuted: function (m) { v.muted = m; },
      loading: function () { return waiting || v.readyState < 2; },
      started: function () { return true; }
    });
    ['play', 'pause', 'ended', 'loadedmetadata', 'durationchange'].forEach(function (ev) { v.addEventListener(ev, function () { drv && drv.draw(); }); });
    v.addEventListener('timeupdate', function () { now = v.currentTime; drv && drv.draw(); });
    v.addEventListener('waiting', function () { waiting = true; drv && drv.draw(); });
    ['playing', 'canplay', 'seeked'].forEach(function (ev) { v.addEventListener(ev, function () { waiting = false; drv && drv.draw(); }); });
    v.addEventListener('error', function () { if (!now) onFail(); });
    if (typeof notes !== 'undefined') render();
    return v;
  }
  if (okId) mountDrive();

  // ---- previous versions + compare (Drive files only). Link part: &prev=v3~<fileId>,v2~<fileId>
  var prev = (q.get('prev') || '').split(',').map(function (x) {
    var p = x.split('~'); return { ver: (p[0] || '').slice(0, 20), id: p[1] || '' };
  }).filter(function (p) { return p.ver && /^[\w-]{20,80}$/.test(p.id); }).slice(0, 12);
  if (okId && prev.length) (function () {
    var A = null, B = null, mode = 'wipe', pick = null;
    var vers = $('rv-vers'), list = $('rv-vlist'), cmpBar = $('rv-cmp'), tip = $('rv-cmp-tip');
    vers.hidden = false;
    var labA = document.createElement('span'); labA.className = 'rv-lab a'; labA.textContent = 'A · ' + (ver || 'this version');
    var labB = document.createElement('span'); labB.className = 'rv-lab b';
    var wipe = document.createElement('div'); wipe.className = 'rv-wipe'; wipe.setAttribute('aria-hidden', 'true');
    var cur = document.createElement('button'); cur.type = 'button'; cur.className = 'mono rv-cur'; cur.disabled = true;
    cur.textContent = (ver || 'current') + ' · this version'; list.appendChild(cur);
    var btns = prev.map(function (p) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'mono';
      b.textContent = 'compare with ' + p.ver; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { start(p); });
      list.appendChild(b); return b;
    });
    // Sync loop (like RV): B follows A. Small drift is absorbed by nudging B's speed; big jumps re-seek B;
    // if B is still buffering while A plays, A waits on that frame until B catches up.
    var held = false, loop = 0;
    function tick() {
      if (!pick || !A || !B || !isFinite(B.duration)) return;
      var t = Math.min(A.currentTime, B.duration - 0.05), diff = t - B.currentTime;
      if (A.paused && !held) {
        if (!B.paused) B.pause();
        if (Math.abs(diff) > 0.02 && !B.seeking) B.currentTime = t;
        B.playbackRate = A.playbackRate;
        return;
      }
      if (B.seeking || B.readyState < 3) {
        if (!A.paused) { held = true; A.pause(); }
        if (!B.seeking && Math.abs(diff) > 0.5) B.currentTime = t;
        return;
      }
      if (held) { held = false; A.play().catch(function () {}); return; }
      if (B.paused) B.play().catch(function () {});
      if (Math.abs(diff) > 0.5) { B.currentTime = t + 0.05; B.playbackRate = A.playbackRate; }
      else if (Math.abs(diff) > 0.03) B.playbackRate = A.playbackRate * (1 + Math.max(-0.1, Math.min(0.1, diff * 0.6)));
      else B.playbackRate = A.playbackRate;
    }
    function setMode(m) {
      mode = m;
      frame.classList.remove('cmp-wipe', 'cmp-side', 'cmp-flip', 'show-a');
      frame.classList.add('cmp-' + m);
      cmpBar.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.mode === m ? 'true' : 'false'); });
      tip.textContent = m === 'wipe' ? 'Drag the blue line to wipe between versions. Both play in sync.'
        : m === 'side' ? 'Both versions play side by side, in sync.'
        : 'Press X (or the button) to flip between A and B at the same frame.';
    }
    function start(p) {
      if (!A) {                                    // leave Drive's player for the synced 4K players
        A = mountFile(function () {
          stop();
          tip.hidden = false; tip.textContent = 'Compare couldn’t load from Google Drive right now (Drive limits streaming when a file is played a lot). Please try again a bit later.';
        });
        A.classList.add('rv-a'); B = null;
        frame.appendChild(labA); frame.appendChild(labB); frame.appendChild(wipe);
        ['play', 'pause', 'seeking', 'seeked', 'ratechange'].forEach(function (ev) { A.addEventListener(ev, tick); });
      }
      pick = p;
      if (!B) {
        B = document.createElement('video'); B.className = 'rv-b'; B.muted = true; B.playsInline = true; B.preload = 'auto';
        A.insertAdjacentElement('afterend', B);
        ['loadedmetadata', 'canplay', 'seeked'].forEach(function (ev) { B.addEventListener(ev, tick); });
        B.addEventListener('error', function () {
          if (!pick || !B.getAttribute('src')) return;
          var v = pick.ver; stop();
          tip.hidden = false; tip.textContent = v + ' couldn’t load from Google Drive right now (Drive limits streaming when a file is played a lot). Please try comparing again a bit later.';
        });
      }
      B.src = 'https://www.googleapis.com/drive/v3/files/' + p.id + '?alt=media&key=' + DRIVE_KEY;
      labB.textContent = 'B · ' + p.ver;
      btns.forEach(function (b, i) { b.setAttribute('aria-pressed', prev[i] === p ? 'true' : 'false'); });
      frame.classList.add('cmp'); cmpBar.hidden = false; tip.hidden = false;
      clearInterval(loop); loop = setInterval(tick, 100);
      setMode(mode);
    }
    function stop() {                              // back to Drive's player
      clearInterval(loop); pick = null; held = false;
      if (B) { B.pause(); B.removeAttribute('src'); B.load(); }
      if (A) { A.pause(); A.removeAttribute('src'); A.load(); }
      A = null; B = null;
      cmpBar.hidden = true; tip.hidden = true;
      btns.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
      mountDrive();
    }
    cmpBar.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { if (b.dataset.mode === 'flip' && mode === 'flip') flip(); else setMode(b.dataset.mode); });
    });
    $('rv-exit').addEventListener('click', stop);
    function flip() { if (pick && mode === 'flip') frame.classList.toggle('show-a'); }
    frame.addEventListener('keydown', function (e) { if (e.key === 'x' || e.key === 'X') flip(); });
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'x' || e.key === 'X') && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement !== frame) flip();
    });
    // wipe handle
    function wipeTo(x) {
      var r = frame.getBoundingClientRect();
      var pct = Math.max(0, Math.min(100, (x - r.left) / r.width * 100));
      frame.style.setProperty('--wipe', pct.toFixed(2) + '%');
    }
    wipe.addEventListener('pointerdown', function (e) {
      e.preventDefault(); wipe.setPointerCapture(e.pointerId);
      var move = function (ev) { wipeTo(ev.clientX); };
      var up = function () { wipe.removeEventListener('pointermove', move); wipe.removeEventListener('pointerup', up); wipe.removeEventListener('pointercancel', up); };
      wipe.addEventListener('pointermove', move); wipe.addEventListener('pointerup', up); wipe.addEventListener('pointercancel', up);
    });
  })();

  if (okId) dl.href = 'https://drive.google.com/uc?export=download&id=' + id;
  else dl.hidden = true;
  if (okHd) { $('rv-dl-hd').href = 'https://drive.google.com/uc?export=download&id=' + hdId; $('rv-dl-hd').hidden = false; }
  // file sizes on the download buttons, so a 25 GB master never surprises anyone
  function size(fid, el) {
    fetch('https://www.googleapis.com/drive/v3/files/' + fid + '?fields=size&key=' + DRIVE_KEY)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var b = j && +j.size; if (!b) return;
        el.textContent = ' · ' + (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB');
      }, function () {});
  }
  if (okId) size(id, $('rv-size'));
  if (okHd) size(hdId, $('rv-size-hd'));
  function seek(s) { if (drv) drv.go(s); }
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
      var t = document.createElement(drv ? 'button' : 'span'); t.className = 'mono accent rv-tc'; t.textContent = n.t;
      if (drv) { t.type = 'button'; t.title = 'Jump to ' + n.t; t.addEventListener('click', function () { seek(secs(n.t)); }); }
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
  // Notes go straight to Trong's inbox through his own Google Apps Script (sent from claniel@claniel.com
  // to claniel@claniel.com); the client doesn't need any email app or sign-in.
  var MAIL_URL = 'https://script.google.com/macros/s/AKfycbyzD7X6VFJN-ChcXmP2szYuGiuzLM2le6VkNj5TrKZ8ixskN9YLF6TP2gNUyDUoEyA2/exec';
  var sentKey = 'cfx-review:sent:' + (okId ? id : 'none');
  $('rv-mail').addEventListener('click', function () {
    var b = $('rv-mail'), who = $('rv-who').value.trim();
    if (!who) { $('rv-who').focus(); $('rv-who').placeholder = 'Add your name first'; return; }
    b.disabled = true; b.textContent = 'Sending…';
    var link = location.origin + location.pathname + location.hash;
    fetch(MAIL_URL, {
      method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ project: project, ver: ver, who: who, notes: text(), link: link, hp: $('rv-hp').value })
    }).then(function () {
      b.textContent = 'Sent to Trong ✓';
      try { localStorage.setItem(sentKey, String(Date.now())); } catch (e) {}
      $('rv-sent').hidden = false;
      setTimeout(function () { b.textContent = 'Send notes to Trong →'; b.disabled = !notes.length; }, 4000);
    }, function () {
      b.textContent = 'Couldn’t send. Try again'; b.disabled = false;
    });
  });
  // one-click sign-off: emails Trong through the same Apps Script as the notes
  var okKey = 'cfx-review:ok:' + (okId ? id : 'none');
  function showOk(when) { var d = $('rv-ok-done'); d.textContent = 'Approved ✓ ' + when + '. Thank you!'; d.hidden = false; }
  try { var prevOk = localStorage.getItem(okKey); if (prevOk) showOk(prevOk); } catch (e) {}
  $('rv-ok').addEventListener('click', function () {
    var b = $('rv-ok'), who = $('rv-who').value.trim();
    if (!who) { $('rv-who').focus(); $('rv-who').placeholder = 'Add your name first'; return; }
    b.disabled = true; b.textContent = 'Sending…';
    var when = new Date().toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    var body = '✅ APPROVED by ' + who + ' (' + when + ')\n\n' + project + (ver ? ' ' + ver : '') + ' is signed off.' +
      (notes.length ? '\n\nNotes left on this version:\n' + notes.map(function (n) { return n.t + '  ' + n.n; }).join('\n') : '') + '\n';
    fetch(MAIL_URL, {
      method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ project: 'APPROVED: ' + project, ver: ver, who: who, notes: body,
        link: location.origin + location.pathname + location.hash, hp: $('rv-hp').value })
    }).then(function () {
      b.textContent = '✓ Approved'; try { localStorage.setItem(okKey, when); } catch (e) {} showOk(when);
    }, function () { b.textContent = 'Couldn’t send. Try again'; b.disabled = false; });
  });
  $('rv-copy').addEventListener('click', function () {
    var b = $('rv-copy');
    (navigator.clipboard ? navigator.clipboard.writeText(text()) : Promise.reject())
      .then(function () { b.textContent = 'Copied ✓'; }, function () { b.textContent = 'Copy failed'; })
      .then(function () { setTimeout(function () { b.textContent = 'Copy notes'; }, 1800); });
  });
  render();
})();
