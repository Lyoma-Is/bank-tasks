/**
 * Общие настройки печати: ориентация (вертикальная — книжная, одна колонка;
 * горизонтальная — альбомная, две колонки) и размер шрифта (мелкий 8 pt / средний / крупный / свой размер).
 * Использование: PrintOptions.ask(function (opts) { PrintOptions.begin(opts); ... window.print(); ... PrintOptions.end(); });
 * Печатаемые задания должны лежать внутри контейнера .print-tasks.
 */
(function (global) {
  var SIZES = {
    s: { t: 8,    c: 7.5, l: 9,    a: 8,    h: 12 },
    m: { t: 10.5, c: 10,  l: 11.5, a: 10.5, h: 14 },
    l: { t: 12.5, c: 12,  l: 13.5, a: 12,   h: 16 }
  };
  var KEY = 'print_options_v1';

  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && (o.orient === 'portrait' || o.orient === 'landscape') && (SIZES[o.size] || o.size === 'c')) { o.custom = clampPt(o.custom == null ? 10.5 : o.custom); return o; }
    } catch (e) {}
    return { orient: 'portrait', size: 'm', custom: 10.5 };
  }
  function clampPt(v) {
    var n = parseFloat(String(v).replace(',', '.'));
    if (!isFinite(n)) n = 10.5;
    return Math.min(30, Math.max(5, Math.round(n * 2) / 2));
  }
  /** Размеры для пользовательского значения: основной текст = N pt, остальное пропорционально */
  function sizeFor(o) {
    if (o.size === 'c') {
      var t = clampPt(o.custom);
      return { t: t, c: Math.max(5, Math.round(t * 95) / 100), l: Math.round(t * 110) / 100, a: t, h: Math.round(t * 135) / 100 };
    }
    return SIZES[o.size] || SIZES.m;
  }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }

  function ensureDialogStyles() {
    if (document.getElementById('printOptionsCss')) return;
    var st = document.createElement('style');
    st.id = 'printOptionsCss';
    st.textContent =
      '.po-back{position:fixed;inset:0;background:rgba(17,24,39,.45);z-index:900;display:flex;align-items:center;justify-content:center;padding:16px}' +
      '.po-box{background:#fff;border-radius:12px;padding:20px 22px;width:100%;max-width:440px;font-family:inherit}' +
      '.po-box h3{margin:0 0 14px;font-size:1.1rem;text-align:center}' +
      '.po-group{margin-bottom:14px}' +
      '.po-label{font-size:12px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.03em;margin-bottom:6px}' +
      '.po-opts{display:flex;gap:8px;flex-wrap:wrap}' +
      '.po-opt{flex:1;min-width:120px;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;background:#f9fafb;cursor:pointer;font:inherit;text-align:left;color:#111827}' +
      '.po-opt b{display:block;font-size:14px}' +
      '.po-opt span{font-size:12px;color:#6b7280}' +
      '.po-opt:hover{border-color:#2563eb}' +
      '.po-opt.on{border-color:#2563eb;background:#eff6ff;outline:2px solid rgba(37,99,235,.25)}' +
      '.po-size .po-opt{text-align:center;min-width:70px;padding:10px 6px}' +
      '.po-custom{display:none;align-items:center;gap:8px;margin-top:8px;font-size:14px;color:#374151}' +
      '.po-custom.show{display:flex}' +
      '.po-custom input{width:80px;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:15px;font:inherit}' +
      '.po-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}' +
      '.po-go{background:#2563eb;color:#fff;border:none;padding:10px 20px;border-radius:8px;font-weight:700;font-size:15px;cursor:pointer}' +
      '.po-go:hover{background:#1d4ed8}' +
      '.po-cancel{background:#f3f4f6;color:#374151;border:1px solid #d1d5db;padding:10px 16px;border-radius:8px;font-weight:600;font-size:14px;cursor:pointer}' +
      '@media print{.po-back{display:none!important}}';
    document.head.appendChild(st);
  }

  function ask(cb) {
    ensureDialogStyles();
    var cur = load();
    var back = document.createElement('div');
    back.className = 'po-back';
    back.innerHTML =
      '<div class="po-box" role="dialog" aria-label="Печать">' +
        '<h3>Печать</h3>' +
        '<div class="po-group"><div class="po-label">Ориентация</div><div class="po-opts" data-g="orient">' +
          '<button type="button" class="po-opt" data-v="portrait"><b>Вертикальная</b><span>Книжный формат, одна колонка</span></button>' +
          '<button type="button" class="po-opt" data-v="landscape"><b>Горизонтальная</b><span>Альбомный формат, две колонки</span></button>' +
        '</div></div>' +
        '<div class="po-group"><div class="po-label">Размер шрифта</div><div class="po-opts po-size" data-g="size">' +
          '<button type="button" class="po-opt" data-v="s"><b>Мелкий</b></button>' +
          '<button type="button" class="po-opt" data-v="m"><b>Средний</b></button>' +
          '<button type="button" class="po-opt" data-v="l"><b>Крупный</b></button>' +
          '<button type="button" class="po-opt" data-v="c"><b>Свой</b></button>' +
        '</div>' +
        '<div class="po-custom"><span>Размер текста:</span><input type="number" min="5" max="30" step="0.5" inputmode="decimal" data-custom><span>pt</span></div></div>' +
        '<div class="po-actions"><button type="button" class="po-cancel">Отмена</button><button type="button" class="po-go">Печать</button></div>' +
      '</div>';
    document.body.appendChild(back);

    function paint() {
      back.querySelectorAll('.po-opts').forEach(function (g) {
        var key = g.getAttribute('data-g');
        g.querySelectorAll('.po-opt').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-v') === cur[key]);
        });
      });
      var cw = back.querySelector('.po-custom');
      cw.classList.toggle('show', cur.size === 'c');
      var ci = back.querySelector('[data-custom]');
      if (document.activeElement !== ci) ci.value = cur.custom;
    }
    back.querySelectorAll('.po-opts').forEach(function (g) {
      g.addEventListener('click', function (e) {
        var b = e.target.closest('.po-opt'); if (!b) return;
        cur[g.getAttribute('data-g')] = b.getAttribute('data-v');
        paint();
      });
    });
    back.querySelector('[data-custom]').addEventListener('input', function (e) {
      var n = parseFloat(String(e.target.value).replace(',', '.'));
      if (isFinite(n)) cur.custom = n;
    });
    function close() { if (back.parentNode) back.parentNode.removeChild(back); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    back.querySelector('.po-cancel').onclick = close;
    back.querySelector('.po-go').onclick = function () {
      var o = { orient: cur.orient, size: cur.size, custom: clampPt(cur.custom) };
      save(o); close(); cb(o);
    };
    paint();
  }

  function begin(opts) {
    end();
    var o = opts || load();
    if (o.size === 'c') o = { orient: o.orient, size: 'c', custom: o.custom };
    var z = sizeFor(o);
    var land = o.orient === 'landscape';
    var st = document.createElement('style');
    st.id = 'printOptionsPageCss';
    st.textContent =
      '@page{size:A4 ' + (land ? 'landscape' : 'portrait') + ';margin:12mm}' +
      '@media print{' +
        '.print-tasks .task-text{font-size:' + z.t + 'pt!important;line-height:1.4!important}' +
        '.print-tasks .task-text td,.print-tasks .task-text th{font-size:' + z.c + 'pt!important;padding:2px 6px!important}' +
        '.print-tasks .task-text pre,.print-tasks .task-text code{font-size:' + z.c + 'pt!important}' +
        '.print-tasks .print-task-label{font-size:' + z.l + 'pt!important;margin:0 0 4pt!important}' +
        '.print-answers-table{font-size:' + z.a + 'pt!important}' +
        '.print-answers-title,.print-title,#pageTitle{font-size:' + z.h + 'pt!important}' +
        '.print-tasks > *{break-inside:avoid;page-break-inside:avoid}' +
        (land ? '.print-tasks{column-count:2;column-gap:12mm;column-fill:balance}' : '') +
      '}';
    document.head.appendChild(st);
  }
  function end() {
    var st = document.getElementById('printOptionsPageCss');
    if (st && st.parentNode) st.parentNode.removeChild(st);
  }

  global.PrintOptions = { ask: ask, begin: begin, end: end, load: load };
})(window);
