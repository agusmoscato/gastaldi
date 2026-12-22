/* Panel Gastaldi: comportamientos mínimos. Sin librerías. */
(function () {
  // Ver / ocultar contraseña
  document.querySelectorAll('[data-toggle-pw]').forEach(function (b) {
    b.addEventListener('click', function () {
      var i = document.getElementById(b.getAttribute('data-toggle-pw'));
      var show = i.type === 'password';
      i.type = show ? 'text' : 'password';
      b.textContent = show ? 'Ocultar' : 'Ver';
      b.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
  });
  // Confirmación antes de acciones destructivas
  document.querySelectorAll('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) { if (!window.confirm(f.getAttribute('data-confirm'))) e.preventDefault(); });
  });
  // Evita doble envío
  document.querySelectorAll('form').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      if (e.defaultPrevented) return;
      var s = f.querySelector('button[type=submit]');
      if (s) setTimeout(function () { s.disabled = true; s.classList.add('busy'); }, 0);
    });
  });
  // Menú "Más" del celular (hoja inferior)
  var btn = document.querySelector('.more-btn'), sheet = document.getElementById('more-sheet');
  if (btn && sheet) {
    var open = function (v) {
      sheet.hidden = !v; btn.setAttribute('aria-expanded', v ? 'true' : 'false');
      document.body.classList.toggle('no-scroll', v);
      if (v) { var a = sheet.querySelector('a,button'); if (a) a.focus(); } else btn.focus();
    };
    btn.addEventListener('click', function () { open(sheet.hidden); });
    sheet.addEventListener('click', function (e) { if (e.target === sheet || e.target.closest('.sheet-close')) open(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !sheet.hidden) open(false);
      if (e.key === 'Tab' && !sheet.hidden) {
        var f = sheet.querySelectorAll('a,button'); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }
})();

/* ---------- Editor de contenido ---------- */
(function () {
  // Contadores de caracteres
  function counter(el) {
    var inp = document.getElementById(el.getAttribute('data-counter-for')); if (!inp) return;
    var max = +inp.getAttribute('data-max') || 0;
    var upd = function () { var n = inp.value.length; el.textContent = n + ' / ' + max; el.classList.toggle('over', n > max); el.classList.toggle('near', n <= max && n > max * 0.9); };
    inp.addEventListener('input', upd); upd();
  }
  document.querySelectorAll('[data-counter-for]').forEach(counter);

  // Listas (agregar, quitar, ordenar)
  document.querySelectorAll('[data-list]').forEach(function (list) {
    var ol = list.querySelector('.list-items'), tpl = list.querySelector('template'), name = list.getAttribute('data-list');
    var max = +list.getAttribute('data-max') || 100, min = +list.getAttribute('data-min') || 0;
    function reindex() {
      var items = ol.querySelectorAll(':scope > .item');
      items.forEach(function (li, i) {
        li.querySelector('.item-n').textContent = (i + 1);
        li.querySelectorAll('[name]').forEach(function (el) {
          var n = el.getAttribute('name');
          if (n.indexOf(name + '[') === 0) el.setAttribute('name', n.replace(/^(.*?\[)(?:\d+|__i__)(\])/, function (m, a, b) { return name + '[' + i + ']'; }));
          if (el.type === 'radio') el.value = String(i);
        });
        li.querySelectorAll('[id]').forEach(function (el) { el.id = el.id.replace(/-(\d+|__i__)-/, '-' + i + '-'); });
        li.querySelectorAll('label[for]').forEach(function (l) { l.htmlFor = l.htmlFor.replace(/-(\d+|__i__)-/, '-' + i + '-'); });
        li.querySelector('[data-up]').disabled = i === 0; li.querySelector('[data-down]').disabled = i === items.length - 1;
        li.querySelector('[data-remove]').disabled = items.length <= min;
      });
      var add = list.querySelector('[data-add]'); add.disabled = items.length >= max;
      var radios = ol.querySelectorAll('input[type=radio]');
      if (radios.length && !ol.querySelector('input[type=radio]:checked')) radios[0].checked = true;
    }
    list.querySelector('[data-add]').addEventListener('click', function () {
      var n = ol.querySelectorAll(':scope > .item').length; if (n >= max) return;
      var html = tpl.innerHTML.replace(/__i__/g, String(n));
      var wrap = document.createElement('ol'); wrap.innerHTML = html; var li = wrap.firstElementChild; ol.appendChild(li);
      li.querySelectorAll('[data-counter-for]').forEach(counter); reindex();
      var f = li.querySelector('input:not([type=hidden]):not([type=radio]),textarea'); if (f) f.focus();
    });
    ol.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var li = b.closest('.item'); if (!li) return;
      if (b.hasAttribute('data-remove')) {
        var filled = [].some.call(li.querySelectorAll('input[type=text],input[type=url],input[type=email],textarea'), function (i) { return i.value.trim() !== ''; });
        if (!filled || window.confirm('¿Quitar este elemento?')) { li.remove(); reindex(); }
      }
      else if (b.hasAttribute('data-up') && li.previousElementSibling) { ol.insertBefore(li, li.previousElementSibling); reindex(); b.focus(); }
      else if (b.hasAttribute('data-down') && li.nextElementSibling) { ol.insertBefore(li.nextElementSibling, li); reindex(); b.focus(); }
    });
    reindex();
  });

  // Grilla de horarios
  document.querySelectorAll('[data-schedule]').forEach(function (sc) {
    function fmt(h) { return h ? h.replace(/^0/, '') : ''; }
    function state(row) {
      var t = []; row.querySelectorAll('.tramo').forEach(function (tr) { var i = tr.querySelectorAll('input'); if (i[0].value && i[1].value) t.push(fmt(i[0].value) + ' a ' + fmt(i[1].value)); });
      row.querySelector('.sched-state').textContent = t.length ? t.join(' y ') + ' hs' : 'Cerrado';
    }
    function showSecond(row, on) { var tr = row.querySelector('[data-tramo="2"]'); tr.hidden = !on; row.querySelector('[data-second]').hidden = on; if (!on) tr.querySelectorAll('input').forEach(function (i) { i.value = ''; }); }
    function clear(row) { row.querySelectorAll('input').forEach(function (i) { i.value = ''; }); showSecond(row, false); state(row); }
    sc.querySelectorAll('.sched-row').forEach(function (row) {
      state(row); row.addEventListener('input', function () { state(row); });
      row.querySelector('[data-second]').addEventListener('click', function () { showSecond(row, true); row.querySelector('[data-tramo="2"] input').focus(); });
      row.querySelector('[data-clear-day]').addEventListener('click', function () { clear(row); });
    });
    sc.querySelector('[data-clear-all]').addEventListener('click', function () { if (window.confirm('¿Dejar todos los días como cerrados?')) sc.querySelectorAll('.sched-row').forEach(clear); });
    sc.querySelector('[data-copy-weekdays]').addEventListener('click', function () {
      var src = sc.querySelector('[data-day="lunes"]'), vals = [].map.call(src.querySelectorAll('input'), function (i) { return i.value; }), two = !src.querySelector('[data-tramo="2"]').hidden;
      if (!vals.some(Boolean)) { window.alert('Primero cargá el horario del lunes.'); return; }
      ['martes', 'miercoles', 'jueves', 'viernes'].forEach(function (d) { var r = sc.querySelector('[data-day="' + d + '"]'); r.querySelectorAll('input').forEach(function (i, k) { i.value = vals[k]; }); showSecond(r, two); state(r); });
    });
  });

  // Ordenar (rubros / productos): flechas y arrastrar
  document.querySelectorAll('[data-sortable]').forEach(function (ol) {
    var form = ol.closest('form'), state = form.querySelector('[data-order-state]'), dirty = false, dragging = null;
    function items() { return [].slice.call(ol.children); }
    function upd() { var it = items(); it.forEach(function (li, i) { li.querySelector('[data-sort-up]').disabled = i === 0; li.querySelector('[data-sort-down]').disabled = i === it.length - 1; }); }
    function mark() { dirty = true; if (state) state.textContent = 'Cambiaste el orden: falta tocar «Guardar orden».'; upd(); }
    ol.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var li = b.closest('li');
      if (b.hasAttribute('data-sort-up') && li.previousElementSibling) { ol.insertBefore(li, li.previousElementSibling); mark(); b.disabled ? li.querySelector('[data-sort-down]').focus() : b.focus(); }
      else if (b.hasAttribute('data-sort-down') && li.nextElementSibling) { ol.insertBefore(li.nextElementSibling, li); mark(); b.disabled ? li.querySelector('[data-sort-up]').focus() : b.focus(); }
    });
    ol.addEventListener('dragstart', function (e) { dragging = e.target.closest('li'); if (!dragging) return; dragging.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', ''); } catch (x) {} });
    ol.addEventListener('dragover', function (e) {
      if (!dragging) return; e.preventDefault();
      var over = e.target.closest('li'); if (!over || over === dragging) return;
      var r = over.getBoundingClientRect(); ol.insertBefore(dragging, e.clientY > r.top + r.height / 2 ? over.nextElementSibling : over);
    });
    ol.addEventListener('dragend', function () { if (dragging) { dragging.classList.remove('dragging'); dragging = null; mark(); } });
    form.addEventListener('submit', function (e) {
      var s = e.submitter;
      if (dirty && s && s.name === 'toggle' && !window.confirm('Tenés un orden sin guardar que se va a perder. ¿Seguir igual?')) { e.preventDefault(); return; }
      dirty = false;
    }, true);
    window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
    upd();
  });

  // Texto con formato (historia de Nosotros): negrita, listas y links. El servidor vuelve a limpiar todo al guardar.
  document.querySelectorAll('[data-rte]').forEach(function (rte) {
    var src = rte.parentNode.querySelector('[data-rte-src]'), area = rte.querySelector('[data-rte-area]');
    rte.hidden = false; src.hidden = true;
    var tpl = document.createElement('template'); tpl.innerHTML = src.value || '<p><br></p>';   // ya viene limpio del servidor
    area.appendChild(tpl.content);
    var sync = function () { src.value = area.innerHTML; };
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
    area.addEventListener('input', sync);
    area.addEventListener('paste', function (e) {   // se pega solo el texto (sin colores ni letras de otro lado)
      var t = (e.clipboardData || window.clipboardData).getData('text/plain'); if (!t) return;
      e.preventDefault(); document.execCommand('insertText', false, t);
    });
    rte.querySelector('.rte-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cmd]'); if (!b) return;
      var cmd = b.getAttribute('data-cmd'); area.focus();
      if (cmd === 'link') {
        var sel = window.getSelection(); if (!sel || sel.isCollapsed) { window.alert('Primero marcá el texto que va a ser link.'); return; }
        var u = window.prompt('Dirección del link (https://…, mailto:… o tel:…):', 'https://'); if (!u) return;
        u = u.trim(); if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(u)) u = 'mailto:' + u;
        if (!/^(https:\/\/\S+|mailto:\S+|tel:\+?[0-9 ()-]+|\/\S*)$/i.test(u)) { window.alert('El link tiene que empezar con https://, mailto: o tel:'); return; }
        document.execCommand('createLink', false, u);
      } else document.execCommand(cmd, false, null);
      sync();
    });
    area.closest('form').addEventListener('submit', sync, true);
  });

  // Vista previa de Google (SEO)
  document.querySelectorAll('form[data-seo]').forEach(function (form) {
    form.querySelectorAll('fieldset.group').forEach(function (fs) {
      var t = fs.querySelector('input[name$="[title]"]'), d = fs.querySelector('textarea[name$="[description]"]'); if (!t || !d) return;
      var box = document.createElement('div'); box.className = 'serp'; box.setAttribute('aria-label', 'Así lo muestra Google');
      box.innerHTML = '<div class="serp-url">egastaldi.com.ar</div><div class="serp-title"></div><div class="serp-desc"></div>'; fs.appendChild(box);
      var upd = function () { box.querySelector('.serp-title').textContent = t.value.slice(0, 62) + (t.value.length > 62 ? '…' : ''); box.querySelector('.serp-desc').textContent = d.value.slice(0, 160) + (d.value.length > 160 ? '…' : ''); };
      t.addEventListener('input', upd); d.addEventListener('input', upd); upd();
    });
  });
})();
