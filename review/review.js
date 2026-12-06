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
  if (okId) {
    var f = document.createElement('iframe');
    f.src = 'https://drive.google.com/file/d/' + id + '/preview';
    f.allow = 'autoplay; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'no-referrer';
    f.title = project;
    var frame = $('rv-frame'); frame.innerHTML = ''; frame.appendChild(f);
    dl.href = 'https://drive.google.com/uc?export=download&id=' + id;
  } else {
    dl.hidden = true;
  }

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
      var t = document.createElement('span'); t.className = 'mono accent rv-tc'; t.textContent = n.t;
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
    $('rv-n').value = ''; $('rv-n').focus();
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
