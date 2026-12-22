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
