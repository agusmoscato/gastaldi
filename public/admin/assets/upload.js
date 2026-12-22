/*
 * Panel Gastaldi: subida de fotos.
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
    this.ui.text('Procesando la foto…');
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

  // No dejar guardar ni salir mientras sube una foto (se registra antes que el resto: fase de captura).
  document.addEventListener('submit', function (e) {
    if (busy && e.target.querySelector('[data-imgfield]')) { e.preventDefault(); e.stopImmediatePropagation(); window.alert('Esperá a que termine de subir la foto.'); }
  }, true);
  window.addEventListener('beforeunload', function (e) { if (busy) { e.preventDefault(); e.returnValue = ''; } });
})();
