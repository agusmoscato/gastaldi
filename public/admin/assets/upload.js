/*
 * Panel Gastaldi: subida de fotos y videos (campo de foto, galería y video).
 *  1. En el navegador: se decodifica la foto (aplica la orientación), se achica a 3000 px como máximo y se vuelve a
 *     codificar en JPEG: así sale liviana y SIN metadatos (ubicación GPS incluida) antes de viajar.
 *     Si el navegador no sabe abrirla (p. ej. HEIC en Chrome), se sube tal cual y el servidor la convierte al publicar.
 *  2. Se sube en partes de 2 MB con barra de progreso. Cada parte se reintenta sola; si se corta la conexión aparece
 *     «Reintentar» y se sigue desde la última parte que llegó (también después de recargar la página).
 */
(function () {
  'use strict';
  var MAX_SIDE = 3000, WAITS = [1000, 3000, 8000], LS = 'gast-up:';

  function q(el, s) { return el.querySelector(s); }
  function mb(n) { return (n / 1048576).toFixed(1).replace('.', ',') + ' MB'; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function UserError(msg, retry) { this.message = msg; this.retry = !!retry; }

  /* ---------- 1. Preparar la foto ---------- */
  function prepare(file) {
    return new Promise(function (resolve) {
      var raw = { blob: file, name: file.name, prepared: false };
      var url = URL.createObjectURL(file), img = new Image();
      img.decoding = 'async';
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) { URL.revokeObjectURL(url); return resolve(raw); }
        var k = Math.min(1, MAX_SIDE / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var png = file.type === 'image/png';
        var c = document.createElement('canvas'); c.width = cw; c.height = ch;
        var ctx = c.getContext('2d');
        if (!ctx) { URL.revokeObjectURL(url); return resolve(raw); }
        if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); }
        ctx.imageSmoothingQuality = 'high';
        try { ctx.drawImage(img, 0, 0, cw, ch); } catch (e) { URL.revokeObjectURL(url); return resolve(raw); }
        URL.revokeObjectURL(url);
        c.toBlob(function (b) {
          if (!b || b.size < 200) return resolve(raw);   // sin memoria para el lienzo (fotos enormes en celulares viejos): va tal cual
          resolve({ blob: b, name: file.name.replace(/\.[^.]+$/, '') + (png ? '.png' : '.jpg'), prepared: true, w: cw, h: ch });
        }, png ? 'image/png' : 'image/jpeg', 0.9);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(raw); };
      img.src = url;
    });
  }

  /* Huella del archivo preparado (tamaño + 3 muestras de 256 KB), para retomar después de recargar sin mezclar archivos. */
  function fingerprint(blob) {
    var S = 262144, parts = [blob.slice(0, S), blob.slice(Math.max(0, (blob.size >> 1) - (S >> 1)), (blob.size >> 1) + (S >> 1)), blob.slice(Math.max(0, blob.size - S))];
    if (!window.crypto || !crypto.subtle) return Promise.resolve(String(blob.size));
    return new Blob(parts).arrayBuffer().then(function (buf) { return crypto.subtle.digest('SHA-256', buf); }).then(function (d) {
      return blob.size + ':' + Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    }).catch(function () { return String(blob.size); });
  }
  function saved(fp) { try { return JSON.parse(localStorage.getItem(LS + fp) || 'null'); } catch (e) { return null; } }
  function save(fp, v) { try { if (v) localStorage.setItem(LS + fp, JSON.stringify(v)); else localStorage.removeItem(LS + fp); } catch (e) {} }

  /* ---------- 2. Subir en partes ---------- */
  function Uploader(base, csrf, ui) { this.base = base; this.csrf = csrf; this.ui = ui; this.x = null; this.stopped = false; }
  Uploader.prototype.req = function (method, a, query, body, onprog) {
    var self = this;
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest(); self.x = x;
      x.open(method, self.base + '&a=' + a + (query || ''));
      x.timeout = 90000;
      if (method === 'POST') x.setRequestHeader('X-CSRF-Token', self.csrf);
      var json = body && !(body instanceof Blob);
      if (json) x.setRequestHeader('Content-Type', 'application/json');
      if (onprog && x.upload) x.upload.onprogress = function (e) { if (e.lengthComputable) onprog(e.loaded); };
      x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText) || {}; } catch (e) {} res({ status: x.status, json: j }); };
      x.onerror = x.ontimeout = function () { rej(new UserError('net', true)); };
      x.onabort = function () { rej(new UserError('abort')); };
      x.send(json ? JSON.stringify(body) : (body || null));
    });
  };
  /** Pide algo con reintentos automáticos ante cortes o errores del servidor. */
  Uploader.prototype.retrying = async function (fn) {
    for (var t = 0; ; t++) {
      try {
        var r = await fn();
        if (r.status >= 500 || r.status === 0 || (r.status === 400 && /incompleta/.test(r.json.error || ''))) throw new UserError('server', true);
        return r;
      } catch (e) {
        if (!e.retry || this.stopped || t >= WAITS.length) throw e;
        this.ui.text('Se cortó la conexión. Reintentando en ' + WAITS[t] / 1000 + ' s…');
        await sleep(WAITS[t]);
      }
    }
  };
  Uploader.prototype.fail = function (r) {
    if (r.status === 401 || r.status === 403) throw new UserError((r.json.error || 'Tu sesión venció.') + ' Recargá la página, volvé a elegir la foto y la subida sigue desde donde quedó.', false);
    throw new UserError(r.json.error || 'No pudimos subir el archivo.', false);
  };
  Uploader.prototype.start = async function (job) {
    var self = this; this.stopped = false;
    if (!job.id) {
      var prev = saved(job.fp);
      if (prev && prev.id) {   // la misma foto ya estaba subiendo antes de recargar: seguimos desde donde quedó
        var s = await this.req('GET', 'status', '&id=' + prev.id).catch(function () { return { status: 0, json: {} }; });
        if (s.status === 200 && s.json.ok && s.json.total === Math.ceil(job.blob.size / s.json.chunk)) { job.id = prev.id; job.chunk = s.json.chunk; job.total = s.json.total; }
        else save(job.fp, null);
      }
    }
    if (!job.id) {
      var r = await this.retrying(function () { return self.req('POST', 'init', '', { name: job.name, size: job.blob.size, kind: job.kind }); });
      if (!r.json.ok) this.fail(r);
      job.id = r.json.id; job.chunk = r.json.chunk; job.total = r.json.total;
      save(job.fp, { id: job.id, at: Date.now() });
    }
    var st = await this.retrying(function () { return self.req('GET', 'status', '&id=' + job.id); });
    if (!st.json.ok) { save(job.fp, null); job.id = null; this.fail(st); }
    var have = {}; st.json.received.forEach(function (i) { have[i] = true; });
    var done = st.json.received.length;
    var bytesOf = function (i) { return i === job.total - 1 ? job.blob.size - i * job.chunk : job.chunk; };
    var sent = 0; for (var k in have) sent += bytesOf(+k);
    if (done) this.ui.text('Retomamos la subida: ya habían llegado ' + mb(sent) + '.');
    for (var i = 0; i < job.total; i++) {
      if (have[i]) continue;
      if (this.stopped) throw new UserError('abort');
      var part = job.blob.slice(i * job.chunk, i * job.chunk + bytesOf(i));
      var base = sent;
      var c = await this.retrying(function () { return self.req('POST', 'chunk', '&id=' + job.id + '&i=' + i, part, function (n) { self.ui.progress(base + n, job.blob.size); }); });
      if (!c.json.ok) this.fail(c);
      sent += part.size; this.ui.progress(sent, job.blob.size);
      this.ui.text('Subiendo… ' + mb(sent) + ' de ' + mb(job.blob.size));
    }
    this.ui.text(job.kind === 'video' ? 'Guardando el video…' : 'Procesando la foto…');
    var f = await this.retrying(function () { return self.req('POST', 'finish', '&id=' + job.id); });
    if (f.status === 409) { return this.start(job); }   // faltaba alguna parte: se vuelve a pedir el estado y se completa
    save(job.fp, null);
    if (!f.json.ok) { job.id = null; this.fail(f); }
    return f.json.media;
  };
  Uploader.prototype.cancel = function (job) {
    this.stopped = true; if (this.x) this.x.abort();
    if (job && job.id) { var x = new XMLHttpRequest(); x.open('POST', this.base + '&a=cancel&id=' + job.id); x.setRequestHeader('X-CSRF-Token', this.csrf); x.send(); save(job.fp, null); }
  };

  /* ---------- Campo de foto ---------- */
  var busy = 0;
  document.querySelectorAll('[data-imgfield]').forEach(function (field) {
    var stage = q(field, '[data-stage]'), box = q(field, '[data-focus-box]'), img = q(field, '[data-img]'), dot = q(field, '[data-dot]'), crops = q(field, '[data-crops]');
    var note = q(field, '[data-note]'), media = q(field, '[data-media]'), fx = q(field, '[data-fx]'), fy = q(field, '[data-fy]');
    var up = q(field, '[data-up]'), bar = q(field, '[data-bar]'), txt = q(field, '[data-up-text]'), retry = q(field, '[data-up-retry]'), cancel = q(field, '[data-up-cancel]'), remove = q(field, '[data-img-remove]');
    var fallback = field.getAttribute('data-fallback') || '', fallbackNote = note.textContent;
    var ui = { text: function (t) { txt.textContent = t; }, progress: function (n, total) { bar.value = Math.min(100, Math.round(n / total * 100)); } };
    var upl = new Uploader(field.getAttribute('data-upload'), field.getAttribute('data-csrf'), ui), job = null;

    function setFocus(x, y, store) {
      x = Math.max(0, Math.min(100, Math.round(x))); y = Math.max(0, Math.min(100, Math.round(y)));
      if (store) { fx.value = x; fy.value = y; }
      dot.style.left = x + '%'; dot.style.top = y + '%';
      crops.querySelectorAll('img').forEach(function (i) { i.style.objectPosition = x + '% ' + y + '%'; });
      box.setAttribute('aria-valuetext', 'horizontal ' + x + '%, vertical ' + y + '%');
    }
    function own(on) { dot.hidden = !on; crops.hidden = !on; remove.hidden = !on; box.classList.toggle('pick', on); }
    if (media.value) setFocus(fx.value === '' ? 50 : +fx.value, fy.value === '' ? 50 : +fy.value, false);
    own(!!media.value);
    function point(e) { var r = img.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100]; }
    box.addEventListener('click', function (e) { if (!media.value) return; var p = point(e); setFocus(p[0], p[1], true); });
    box.addEventListener('keydown', function (e) {
      if (!media.value) return;
      var d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key]; if (!d) return;
      e.preventDefault(); setFocus((fx.value === '' ? 50 : +fx.value) + d[0], (fy.value === '' ? 50 : +fy.value) + d[1], true);
    });

    function finishUi(ok) { busy = Math.max(0, busy - 1); cancel.hidden = !!ok; if (ok) setTimeout(function () { up.hidden = true; }, 2500); }
    async function go() {
      retry.hidden = true; cancel.hidden = false; up.hidden = false; up.classList.remove('is-err');
      busy++;
      try {
        var m = await upl.start(job);
        media.value = m.id; fx.value = ''; fy.value = '';
        img.src = m.thumb; crops.querySelectorAll('img').forEach(function (i) { i.src = m.thumb; });
        stage.hidden = false; own(true); setFocus(50, 50, false);
        note.textContent = m.status === 'needs_convert' ? 'Subimos la foto en formato HEIC: este navegador no la puede mostrar, pero se convierte a JPG al publicar. Si podés, elegila de nuevo desde el iPhone o guardala como JPG para elegir el punto de foco.' : 'Lista. Tocá la foto para elegir qué parte no se puede cortar y después guardá.';
        bar.value = 100; ui.text('Foto subida. Falta tocar «Guardar».');
        job = null; finishUi(true);
      } catch (e) {
        finishUi(false);
        if (e.message === 'abort') { up.hidden = true; return; }
        up.classList.add('is-err');
        if (e.retry) { ui.text('Se cortó la conexión. Lo que ya subió no se pierde: tocá «Reintentar» y sigue desde donde quedó.'); retry.hidden = false; }
        else { ui.text(e.message || 'No pudimos subir la foto.'); job = null; }
      }
    }
    retry.addEventListener('click', go);
    window.addEventListener('online', function () { if (job && !retry.hidden) go(); });   // volvió la señal: seguimos solos
    cancel.addEventListener('click', function () { upl.cancel(job); job = null; up.hidden = true; });
    remove.addEventListener('click', function () {
      media.value = ''; fx.value = ''; fy.value = ''; own(false);
      if (fallback) img.src = fallback; else stage.hidden = true;
      note.textContent = 'Quitaste la foto propia. Tocá «Guardar» para confirmar. ' + fallbackNote;
    });

    field.querySelectorAll('[data-file]').forEach(function (input) {
      input.addEventListener('change', async function () {
        var file = input.files && input.files[0]; input.value = '';
        if (!file) return;
        if (/^video\//.test(file.type)) { up.hidden = false; up.classList.add('is-err'); retry.hidden = true; cancel.hidden = true; ui.text('Acá va una foto. Los videos se cargan en la sección de videos.'); return; }
        if (job) upl.cancel(job);
        up.hidden = false; up.classList.remove('is-err'); bar.value = 0; retry.hidden = true; cancel.hidden = false;
        ui.text('Preparando la foto…');
        var p = await prepare(file);
        var kb = mb(p.blob.size);
        job = { blob: p.blob, name: p.name, kind: 'image', fp: await fingerprint(p.blob) };
        ui.text(p.prepared ? 'Subiendo ' + kb + (p.blob.size < file.size ? ' (la achicamos de ' + mb(file.size) + ')' : '') + '…' : 'Subiendo ' + kb + '…');
        go();
      });
    });
  });

  /* ---------- Barra de subida compartida (galería y video) ---------- */
  function upBox(root) {
    var up = q(root, '[data-up]'), bar = q(root, '[data-bar]'), txt = q(root, '[data-up-text]'), retry = q(root, '[data-up-retry]'), cancel = q(root, '[data-up-cancel]');
    var ui = { text: function (t) { txt.textContent = t; }, progress: function (n, total) { bar.value = Math.min(100, Math.round(n / total * 100)); } };
    return {
      ui: ui, retry: retry, cancel: cancel,
      show: function () { up.hidden = false; up.classList.remove('is-err'); bar.value = 0; retry.hidden = true; cancel.hidden = false; },
      error: function (t, canRetry) { up.hidden = false; up.classList.add('is-err'); ui.text(t); retry.hidden = !canRetry; cancel.hidden = !canRetry; },
      done: function (t) { bar.value = 100; ui.text(t); cancel.hidden = true; setTimeout(function () { up.hidden = true; }, 2500); },
      hide: function () { up.hidden = true; }
    };
  }
  /** Sube un trabajo con la barra; maneja cortes (Reintentar / al volver la señal) y cancelación. Resuelve con el media o null. */
  function runJob(upl, box, job, okText) {
    return new Promise(function (resolve) {
      async function go() {
        box.retry.hidden = true; box.cancel.hidden = false; busy++;
        try { var m = await upl.start(job); busy = Math.max(0, busy - 1); box.done(okText); cleanup(); resolve(m); }
        catch (e) {
          busy = Math.max(0, busy - 1);
          if (e.message === 'abort') { box.hide(); cleanup(); return resolve(null); }
          if (e.retry) box.error('Se cortó la conexión. Lo que ya subió no se pierde: tocá «Reintentar» y sigue desde donde quedó.', true);
          else { box.error(e.message || 'No pudimos subir el archivo.', false); cleanup(); resolve(null); }
        }
      }
      function onRetry() { go(); }
      function onOnline() { if (!box.retry.hidden) go(); }
      function onCancel() { upl.cancel(job); box.hide(); cleanup(); resolve(null); }
      function cleanup() { box.retry.removeEventListener('click', onRetry); window.removeEventListener('online', onOnline); box.cancel.removeEventListener('click', onCancel); }
      box.retry.addEventListener('click', onRetry); window.addEventListener('online', onOnline); box.cancel.addEventListener('click', onCancel);
      go();
    });
  }

  /* ---------- Galería: varias fotos, ordenar arrastrando o con flechas, alt obligatorio ---------- */
  document.querySelectorAll('[data-galfield]').forEach(function (field) {
    var ol = q(field, '[data-gal-items]'), tpl = q(field, '[data-gal-tpl]'), name = field.getAttribute('data-name'), max = +field.getAttribute('data-max') || 30;
    var mode = q(field, '[data-gal-mode]'), site = q(field, '[data-gal-site]'), empty = q(field, '[data-gal-empty]'), box = upBox(field), dragging = null;
    var upl = new Uploader(field.getAttribute('data-upload'), field.getAttribute('data-csrf'), box.ui);
    function items() { return [].slice.call(ol.children); }
    function reindex() {
      var it = items();
      it.forEach(function (li, i) {
        li.querySelector('.item-n').textContent = i + 1;
        li.querySelectorAll('[name]').forEach(function (el) { el.name = el.name.replace(/^(.*?)\[(?:\d+|__i__)\]/, function (m0, a) { return a === name ? name + '[' + i + ']' : m0; }); });
        li.querySelectorAll('[id]').forEach(function (el) { el.id = el.id.replace(/-(\d+|__i__)-/, '-' + i + '-'); });
        li.querySelectorAll('label[for]').forEach(function (l) { l.htmlFor = l.htmlFor.replace(/-(\d+|__i__)-/, '-' + i + '-'); });
        li.querySelector('[data-gal-up]').disabled = i === 0; li.querySelector('[data-gal-down]').disabled = i === it.length - 1;
      });
      empty.hidden = it.length > 0 || !!(site && !site.hidden);
    }
    function add(m) {
      var wrap = document.createElement('ol'); wrap.innerHTML = tpl.innerHTML.replace(/__i__/g, String(items().length));
      var li = wrap.firstElementChild; ol.appendChild(li);
      q(li, '[data-gal-media]').value = m.id; q(li, '[data-gal-img]').src = m.thumb;
      if (site) site.hidden = true; mode.value = 'own';
      reindex(); return li;
    }
    ol.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var li = b.closest('li');
      if (b.hasAttribute('data-gal-remove')) { if (window.confirm('¿Quitar esta foto de la galería?')) { li.remove(); reindex(); } }
      else if (b.hasAttribute('data-gal-up') && li.previousElementSibling) { ol.insertBefore(li, li.previousElementSibling); reindex(); (b.disabled ? q(li, '[data-gal-down]') : b).focus(); }
      else if (b.hasAttribute('data-gal-down') && li.nextElementSibling) { ol.insertBefore(li.nextElementSibling, li); reindex(); (b.disabled ? q(li, '[data-gal-up]') : b).focus(); }
    });
    ol.addEventListener('dragstart', function (e) { if (e.target.closest('input')) return; dragging = e.target.closest('li'); if (!dragging) return; dragging.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', ''); } catch (x) {} });
    ol.addEventListener('dragover', function (e) {
      if (!dragging) return; e.preventDefault();
      var over = e.target.closest('li'); if (!over || over === dragging) return;
      var r = over.getBoundingClientRect(), after = r.width > r.height * 1.5 ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
      ol.insertBefore(dragging, after ? over.nextElementSibling : over);
    });
    ol.addEventListener('dragend', function () { if (dragging) { dragging.classList.remove('dragging'); dragging = null; reindex(); } });
    field.querySelectorAll('[data-gal-file]').forEach(function (input) {
      input.addEventListener('change', async function () {
        var files = [].slice.call(input.files || []); input.value = '';
        if (!files.length) return;
        var room = max - items().length;
        if (room <= 0) { box.error('Ya hay ' + max + ' fotos, que es el máximo. Quitá alguna para agregar otra.', false); return; }
        if (files.length > room) { files = files.slice(0, room); window.alert('Solo entran ' + room + ' fotos más: subimos las primeras ' + room + '.'); }
        var last = null;
        for (var i = 0; i < files.length; i++) {
          var f = files[i];
          if (/^video\//.test(f.type)) { box.error('«' + f.name + '» es un video: acá van fotos.', false); continue; }
          box.show(); box.ui.text('Preparando la foto ' + (i + 1) + ' de ' + files.length + '…');
          var p = await prepare(f);
          var job = { blob: p.blob, name: p.name, kind: 'image', fp: await fingerprint(p.blob) };
          box.ui.text('Subiendo la foto ' + (i + 1) + ' de ' + files.length + ' (' + mb(p.blob.size) + ')…');
          var m = await runJob(upl, box, job, files.length > 1 ? 'Fotos subidas. Escribí qué se ve en cada una y tocá «Guardar».' : 'Foto subida. Escribí qué se ve y tocá «Guardar».');
          if (!m) break;
          last = add(m);
        }
        if (last) { var a = last.querySelector('input[type=text]'); if (a) a.focus(); }
      });
    });
    reindex();
  });

  /* ---------- Video: escritorio y celular, con el cuadro del póster ---------- */
  function secs(v) { return (Math.round(v * 10) / 10).toFixed(1).replace('.', ','); }
  document.querySelectorAll('[data-vidfield]').forEach(function (field) {
    var limit = +field.getAttribute('data-secs') || 12;
    field.querySelectorAll('[data-vslot]').forEach(function (slot) {
      var video = q(slot, '[data-vid]'), note = q(slot, '[data-vnote]'), poster = q(slot, '[data-vposter]'), sec = q(slot, '[data-vsec]'), media = q(slot, '[data-vmedia]');
      var remove = q(slot, '[data-vremove]'), pickLabel = q(slot, 'label.btn'), box = upBox(slot), siteSrc = video.getAttribute('src'), sitePoster = video.getAttribute('poster');
      var upl = new Uploader(field.getAttribute('data-upload'), field.getAttribute('data-csrf'), box.ui);
      /* Recorte para celulares (solo escritorio): se toca sobre el cuadro dónde está lo importante. */
      var vf = q(slot, '[data-vfocus]'), fbox = vf && q(vf, '[data-vfocus-box]'), canvas = vf && q(vf, '[data-vfocus-canvas]'), win = vf && q(vf, '[data-vfocus-win]'), fval = vf && q(vf, '[data-vfocus-val]');
      function winFrac() { var w = video.videoWidth || 16, h = video.videoHeight || 9; return Math.min(1, (h * 9 / 16) / w); }
      function setFoco(x, store) {
        if (!vf) return;
        x = Math.max(0, Math.min(100, Math.round(x))); var wf = winFrac();
        win.style.width = (wf * 100) + '%'; win.style.left = ((1 - wf) * x) + '%';
        if (store) fval.value = x;
        fbox.setAttribute('aria-valuenow', x); fbox.setAttribute('aria-valuetext', fval.value === '' ? 'al centro' : x + '% desde la izquierda');
      }
      function drawFrame() {
        if (!vf || !video.videoWidth) return;
        canvas.width = 320; canvas.height = Math.round(320 * video.videoHeight / video.videoWidth);
        try { canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height); } catch (e) {}
        setFoco(fval.value === '' ? 50 : +fval.value, false);
      }
      if (vf) {
        ['loadeddata', 'seeked', 'pause'].forEach(function (ev) { video.addEventListener(ev, drawFrame); });
        fbox.addEventListener('click', function (e) {
          var r = fbox.getBoundingClientRect(), p = (e.clientX - r.left) / r.width, wf = winFrac();
          var left = Math.max(0, Math.min(1 - wf, p - wf / 2)); setFoco(wf >= 1 ? 50 : left / (1 - wf) * 100, true);
        });
        fbox.addEventListener('keydown', function (e) {
          var d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (!d) return;
          e.preventDefault(); setFoco((fval.value === '' ? 50 : +fval.value) + d, true);
        });
        q(vf, '[data-vfocus-reset]').addEventListener('click', function () { fval.value = ''; setFoco(50, false); });
        setFoco(fval.value === '' ? 50 : +fval.value, false);
      }
      video.addEventListener('error', function () { if (media.value) note.textContent = 'Este navegador no puede mostrar el video (pasa con algunos del iPhone). Igual se procesa al publicar: escribí abajo en qué segundo querés el póster.'; }, true);
      video.addEventListener('loadedmetadata', function () {
        if (!media.value) return;
        var d = video.duration || 0;
        note.textContent = (d > limit + 0.5 ? 'Dura ' + secs(d) + ' s: en la web se usan los primeros ' + limit + '. ' : '') + 'Pausalo en el cuadro que quieras como póster y tocá «Usar este cuadro».';
        var s = parseFloat((sec.value || '').replace(',', '.')); if (!isNaN(s)) { try { video.currentTime = Math.min(s, d); } catch (e) {} }
      });
      q(slot, '[data-vframe]').addEventListener('click', function () {
        var t = video.currentTime || 0;
        if (t >= limit) { window.alert('En la web se usan los primeros ' + limit + ' segundos: elegí un cuadro dentro de ese tramo.'); return; }
        sec.value = secs(t); note.textContent = 'Póster: el cuadro del segundo ' + secs(t) + '. Falta tocar «Guardar».';
      });
      sec.addEventListener('change', function () { var s = parseFloat(sec.value.replace(',', '.')); if (!isNaN(s) && video.readyState) { try { video.currentTime = s; } catch (e) {} } });
      remove.addEventListener('click', function () {
        media.value = ''; sec.value = ''; poster.hidden = true; remove.hidden = true; pickLabel.textContent = 'Subir video';
        if (vf) { vf.hidden = true; fval.value = ''; }
        if (siteSrc) { video.src = siteSrc; if (sitePoster) video.poster = sitePoster; note.textContent = 'Quitaste el video propio: se usa el que muestra hoy la web (o el de la otra versión). Tocá «Guardar» para confirmar.'; }
        else { video.removeAttribute('src'); video.hidden = true; note.textContent = 'Sin video: se usa el otro (o la foto de respaldo). Tocá «Guardar» para confirmar.'; }
      });
      q(slot, '[data-vfile]').addEventListener('change', async function (ev) {
        var input = ev.target, f = input.files && input.files[0]; input.value = '';
        if (!f) return;
        if (/^image\//.test(f.type)) { box.error('Eso es una foto: acá va un video (MP4 o MOV).', false); return; }
        box.show(); box.ui.text('Preparando el video…');
        var job = { blob: f, name: f.name, kind: 'video', fp: await fingerprint(f) };
        box.ui.text('Subiendo ' + mb(f.size) + '… Puede tardar unos minutos: no cierres esta página.');
        var m = await runJob(upl, box, job, 'Video subido. Elegí el cuadro del póster y tocá «Guardar».');
        if (!m) return;
        media.value = m.id; sec.value = ''; video.removeAttribute('poster'); video.hidden = false; video.src = m.url;
        poster.hidden = false; remove.hidden = false; pickLabel.textContent = 'Cambiar video';
        if (vf) { vf.hidden = false; fval.value = ''; setFoco(50, false); }
        note.textContent = 'Video propio. Pausalo en el cuadro que quieras como póster y tocá «Usar este cuadro».';
      });
    });
  });

  // No dejar guardar ni salir mientras sube un archivo (se registra antes que el resto: fase de captura).
  document.addEventListener('submit', function (e) {
    if (busy && e.target.querySelector('[data-imgfield],[data-galfield],[data-vidfield]')) { e.preventDefault(); e.stopImmediatePropagation(); window.alert('Esperá a que termine de subir el archivo.'); }
  }, true);
  window.addEventListener('beforeunload', function (e) { if (busy) { e.preventDefault(); e.returnValue = ''; } });
})();
