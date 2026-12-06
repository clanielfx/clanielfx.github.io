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
    // YouTube (unlisted): plays up to 4K. enablejsapi lets the page read the time for notes.
    player = mount('https://www.youtube-nocookie.com/embed/' + yt + '?rel=0&playsinline=1&enablejsapi=1&origin=' +
      encodeURIComponent(location.origin), 'strict-origin');   // YouTube needs the origin; the # part is never sent
    player.addEventListener('load', function () {
      player.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'rv' }), 'https://www.youtube-nocookie.com');
    });
    window.addEventListener('message', function (e) {
      if (e.origin !== 'https://www.youtube-nocookie.com' || e.source !== player.contentWindow) return;
      var d; try { d = JSON.parse(e.data); } catch (err) { return; }
      if (d && d.info && typeof d.info.currentTime === 'number') { now = d.info.currentTime; $('rv-now').hidden = false; }
    });
  } else if (okId) {
    mount('https://drive.google.com/file/d/' + id + '/preview', 'no-referrer');
  }
  if (okId) dl.href = 'https://drive.google.com/uc?export=download&id=' + id;
  else dl.hidden = true;
  function seek(s) {
    if (player) player.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [s, true] }), 'https://www.youtube-nocookie.com');
  }
  function tc(s) {
    s = Math.max(0, Math.floor(s)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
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
