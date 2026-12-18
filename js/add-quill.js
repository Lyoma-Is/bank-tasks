
/* ===== Вставка изображения: файл или буфер обмена ===== */
(function(){
  function blobToDataUrl(blob){
    return new Promise(function(res, rej){
      var r=new FileReader(); r.onload=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; r.readAsDataURL(blob);
    });
  }
  function ensureCss(){
    if(document.getElementById('imgInsCss')) return;
    var st=document.createElement('style'); st.id='imgInsCss';
    st.textContent=
      '.imgins-back{position:fixed;inset:0;background:rgba(17,24,39,.45);z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px}'+
      '.imgins-box{background:#fff;border-radius:12px;padding:20px 22px;width:100%;max-width:400px;font-family:inherit}'+
      '.imgins-box h3{margin:0 0 14px;font-size:1.1rem;text-align:center}'+
      '.imgins-btn{display:block;width:100%;text-align:left;padding:12px 14px;margin-bottom:10px;border:1px solid #d1d5db;border-radius:10px;background:#f9fafb;cursor:pointer;font:inherit;color:#111827}'+
      '.imgins-btn:hover{border-color:#2563eb;background:#eff6ff}'+
      '.imgins-btn b{display:block;font-size:15px}.imgins-btn span{font-size:12px;color:#6b7280}'+
      '.imgins-msg{font-size:13px;color:#6b7280;margin:4px 0 10px;text-align:center;min-height:18px}'+
      '.imgins-msg.err{color:#b91c1c}'+
      '.imgins-cancel{display:block;margin:0 auto;background:none;border:none;color:#6b7280;cursor:pointer;font:inherit}';
    document.head.appendChild(st);
  }
  function insertImage(q, url){
    var sel=q.getSelection(true); var idx=sel?sel.index:q.getLength();
    q.insertEmbed(idx,'image',url,'user');
    q.setSelection(idx+1,0,'silent');
  }
  function pickImageBlob(clipboardItems){
    for(var i=0;i<clipboardItems.length;i++){
      var types=clipboardItems[i].types||[];
      for(var j=0;j<types.length;j++){
        if(String(types[j]).indexOf('image/')===0) return clipboardItems[i].getType(types[j]);
      }
    }
    return null;
  }
  function openDialog(q){
    ensureCss();
    var back=document.createElement('div'); back.className='imgins-back';
    back.innerHTML=
      '<div class="imgins-box" role="dialog" aria-label="Вставить изображение">'+
        '<h3>Вставить изображение</h3>'+
        '<button type="button" class="imgins-btn" data-file><b>Выбрать файл</b><span>Картинка с компьютера</span></button>'+
        '<button type="button" class="imgins-btn" data-clip><b>Из буфера обмена</b><span>Скриншот или скопированная картинка (можно и просто нажать Ctrl+V)</span></button>'+
        '<div class="imgins-msg" data-msg></div>'+
        '<button type="button" class="imgins-cancel" data-cancel>Отмена</button>'+
      '</div>';
    document.body.appendChild(back);
    var msg=back.querySelector('[data-msg]');
    function say(t,err){ msg.textContent=t||''; msg.className='imgins-msg'+(err?' err':''); }
    function close(){ document.removeEventListener('paste',onPaste,true); document.removeEventListener('keydown',onKey); if(back.parentNode) back.parentNode.removeChild(back); }
    function onKey(e){ if(e.key==='Escape') close(); }
    function done(blob){
      blobToDataUrl(blob).then(function(u){ close(); insertImage(q,u); }).catch(function(){ say('Не удалось прочитать изображение',true); });
    }
    function onPaste(e){
      var files=(e.clipboardData&&e.clipboardData.files)||[];
      for(var i=0;i<files.length;i++){ if(/^image\//.test(files[i].type)){ e.preventDefault(); e.stopPropagation(); done(files[i]); return; } }
      say('В буфере обмена нет изображения',true);
    }
    document.addEventListener('paste',onPaste,true);
    document.addEventListener('keydown',onKey);
    back.addEventListener('click',function(e){ if(e.target===back) close(); });
    back.querySelector('[data-cancel]').onclick=close;
    back.querySelector('[data-file]').onclick=function(){
      var inp=document.createElement('input'); inp.type='file'; inp.accept='image/*';
      inp.onchange=function(){ if(inp.files&&inp.files[0]) done(inp.files[0]); };
      inp.click();
    };
    back.querySelector('[data-clip]').onclick=function(){
      if(!navigator.clipboard||!navigator.clipboard.read){ say('Браузер не даёт доступ к буферу — нажмите Ctrl+V',true); return; }
      navigator.clipboard.read().then(function(items){
        var p=pickImageBlob(items);
        if(!p){ say('В буфере обмена нет изображения',true); return; }
        p.then(done);
      }).catch(function(){ say('Нет доступа к буферу — нажмите Ctrl+V',true); });
    };
  }
  window.__setupImageInsert=function(q){
    try{
      var tb=q.getModule('toolbar');
      if(tb&&tb.addHandler) tb.addHandler('image',function(){ openDialog(q); });
    }catch(e){ console.warn('image handler',e); }
    // Ctrl+V со скриншотом прямо в редакторе
    q.root.addEventListener('paste',function(e){
      var cd=e.clipboardData; if(!cd||!cd.files||!cd.files.length) return;
      var f=null; for(var i=0;i<cd.files.length;i++){ if(/^image\//.test(cd.files[i].type)){ f=cd.files[i]; break; } }
      if(!f) return;
      if((cd.getData('text/plain')||'').trim()) return; // текст с картинками из Word — как раньше
      e.preventDefault(); e.stopPropagation();
      blobToDataUrl(f).then(function(u){ insertImage(q,u); });
    },true);
  };
})();

(function(){
  let quill = null;
  let quillSolution = null;
  let modalMode = 'insert';
  let editingId = null;
  let taskFiles = []; // {name, type, size, dataUrl}
  let lastFocusedTableCell = null; // сохраняем ячейку при клике по тулбару (size/align)
  const MAX_FILE_BYTES = 2 * 1024 * 1024;

  function formatFileSize(n){
    if(n < 1024) return n + ' Б';
    if(n < 1024*1024) return (n/1024).toFixed(1) + ' КБ';
    return (n/1024/1024).toFixed(1) + ' МБ';
  }

  function renderFilesList(){
    const ul = document.getElementById('filesList');
    if(!ul) return;
    ul.innerHTML = '';
    taskFiles.forEach((f, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<span title="'+f.name.replace(/"/g,'&quot;')+'">'+f.name+' <small style="color:#9ca3af">('+formatFileSize(f.size)+')</small></span>';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'file-remove';
      btn.textContent = 'Удалить';
      btn.onclick = () => { taskFiles.splice(i, 1); renderFilesList(); };
      li.appendChild(btn);
      ul.appendChild(li);
    });
  }

  function readFileAsDataUrl(file){
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsDataURL(file);
    });
  }


  function getQueryEdit(){
    try{
      const u = new URL(location.href);
      return u.searchParams.get('edit') || null;
    }catch(e){ return null; }
  }


  function registerFontSizes(){
    if(typeof Quill === 'undefined' || Quill.__sizesReady) return;
    try{
      const Size = Quill.import('attributors/style/size');
      Size.whitelist = ['14px','15px','16px','17px','18px','19px','20px','21px','22px','23px','24px','25px','26px','27px','28px','29px','30px','31px','32px','33px','34px','35px','36px','37px','38px','39px','40px'];
      Quill.register(Size, true);
      Quill.__sizesReady = true;
    }catch(e){ console.warn('size register', e); }
  }

  /**
   * Изменение размера картинок в Quill (клик → рамка + углы, drag / поле ширины).
   * Сохраняет style.width (height:auto), чтобы размер попадал в HTML задания и решения.
   */
  function enableImageResize(quillInstance){
    if(!quillInstance || !quillInstance.root) return;
    const editor = quillInstance.root;
    const container = editor.closest('.ql-container') || editor.parentElement;
    if(!container) return;
    if(container._imgResizeBound) return;
    container._imgResizeBound = true;
    if(getComputedStyle(container).position === 'static'){
      container.style.position = 'relative';
    }

    let selectedImg = null;
    let box = null;
    let dragging = false;
    let startX = 0, startW = 0, startH = 0, aspect = 1, corner = 'se';

    function removeOverlay(){
      if(box && box.parentNode) box.parentNode.removeChild(box);
      box = null;
      if(selectedImg) selectedImg.classList.remove('ql-img-selected');
      selectedImg = null;
      dragging = false;
    }

    function placeOverlay(){
      if(!selectedImg || !selectedImg.parentNode){ removeOverlay(); return; }
      const cRect = container.getBoundingClientRect();
      const iRect = selectedImg.getBoundingClientRect();
      if(!box){
        box = document.createElement('div');
        box.className = 'ql-img-resize-box';
        ['nw','ne','sw','se'].forEach(function(c){
          const h = document.createElement('div');
          h.className = 'ql-img-resize-handle ' + c;
          h.dataset.corner = c;
          h.addEventListener('mousedown', onHandleDown);
          h.addEventListener('touchstart', onHandleDown, {passive:false});
          box.appendChild(h);
        });
        const tb = document.createElement('div');
        tb.className = 'ql-img-resize-toolbar';
        tb.innerHTML =
          '<span>Ширина</span>' +
          '<input type="number" min="40" max="2000" step="10" class="ql-img-w">' +
          '<span>px</span>' +
          '<button type="button" class="ql-img-apply">OK</button>' +
          '<button type="button" class="ql-img-100">100%</button>' +
          '<button type="button" class="danger ql-img-del">✕</button>';
        tb.querySelector('.ql-img-apply').addEventListener('click', function(e){
          e.preventDefault(); e.stopPropagation();
          const inp = tb.querySelector('.ql-img-w');
          let w = parseInt(inp.value, 10);
          if(!Number.isFinite(w) || w < 40) w = 40;
          if(w > 2000) w = 2000;
          applyWidth(w);
        });
        tb.querySelector('.ql-img-100').addEventListener('click', function(e){
          e.preventDefault(); e.stopPropagation();
          selectedImg.style.width = '';
          selectedImg.style.height = '';
          selectedImg.removeAttribute('width');
          selectedImg.removeAttribute('height');
          placeOverlay();
        });
        tb.querySelector('.ql-img-del').addEventListener('click', function(e){
          e.preventDefault(); e.stopPropagation();
          const img = selectedImg;
          removeOverlay();
          if(img && img.parentNode) img.parentNode.removeChild(img);
        });
        tb.addEventListener('mousedown', function(e){ e.stopPropagation(); });
        tb.addEventListener('click', function(e){ e.stopPropagation(); });
        box.appendChild(tb);
        container.appendChild(box);
      }
      const top = iRect.top - cRect.top + container.scrollTop;
      const left = iRect.left - cRect.left + container.scrollLeft;
      box.style.top = top + 'px';
      box.style.left = left + 'px';
      box.style.width = iRect.width + 'px';
      box.style.height = iRect.height + 'px';
      const inp = box.querySelector('.ql-img-w');
      if(inp && document.activeElement !== inp){
        inp.value = Math.round(iRect.width);
      }
    }

    function applyWidth(w){
      if(!selectedImg) return;
      selectedImg.style.width = Math.round(w) + 'px';
      selectedImg.style.height = 'auto';
      selectedImg.removeAttribute('width');
      selectedImg.removeAttribute('height');
      placeOverlay();
    }

    function onHandleDown(e){
      e.preventDefault();
      e.stopPropagation();
      if(!selectedImg) return;
      const t = e.touches ? e.touches[0] : e;
      dragging = true;
      corner = e.currentTarget.dataset.corner || 'se';
      startX = t.clientX;
      startW = selectedImg.getBoundingClientRect().width;
      startH = selectedImg.getBoundingClientRect().height;
      aspect = startH > 0 ? startW / startH : 1;
      document.addEventListener('mousemove', onDragMove);
      document.addEventListener('mouseup', onDragEnd);
      document.addEventListener('touchmove', onDragMove, {passive:false});
      document.addEventListener('touchend', onDragEnd);
    }

    function onDragMove(e){
      if(!dragging || !selectedImg) return;
      e.preventDefault();
      const t = e.touches ? e.touches[0] : e;
      let dx = t.clientX - startX;
      if(corner === 'nw' || corner === 'sw') dx = -dx;
      let newW = Math.max(40, Math.min(2000, startW + dx));
      applyWidth(newW);
    }

    function onDragEnd(){
      dragging = false;
      document.removeEventListener('mousemove', onDragMove);
      document.removeEventListener('mouseup', onDragEnd);
      document.removeEventListener('touchmove', onDragMove);
      document.removeEventListener('touchend', onDragEnd);
    }

    function selectImg(img){
      if(selectedImg === img){ placeOverlay(); return; }
      removeOverlay();
      selectedImg = img;
      selectedImg.classList.add('ql-img-selected');
      // если ширины ещё нет — зафиксировать текущую отображаемую
      if(!selectedImg.style.width){
        const w = Math.round(selectedImg.getBoundingClientRect().width);
        if(w > 0) selectedImg.style.width = w + 'px';
        selectedImg.style.height = 'auto';
      }
      placeOverlay();
    }

    editor.addEventListener('click', function(e){
      const img = e.target && e.target.closest ? e.target.closest('img') : null;
      if(img && editor.contains(img)){
        e.preventDefault();
        e.stopPropagation();
        selectImg(img);
      } else if(!e.target.closest || !e.target.closest('.ql-img-resize-box')){
        removeOverlay();
      }
    });

    // клик вне контейнера
    document.addEventListener('mousedown', function(e){
      if(!selectedImg) return;
      if(container.contains(e.target) || (box && box.contains(e.target))) return;
      removeOverlay();
    });

    // пересчёт позиции при скролле/ресайзе
    container.addEventListener('scroll', function(){ if(selectedImg) placeOverlay(); });
    window.addEventListener('resize', function(){ if(selectedImg) placeOverlay(); });

    // после вставки картинки — выделить
    quillInstance.on('text-change', function(delta){
      try{
        if(!delta || !delta.ops) return;
        const hasImg = delta.ops.some(function(op){
          return op.insert && typeof op.insert === 'object' && op.insert.image;
        });
        if(!hasImg) return;
        setTimeout(function(){
          const imgs = editor.querySelectorAll('img');
          if(imgs.length) selectImg(imgs[imgs.length - 1]);
        }, 30);
      }catch(err){}
    });
  }

  function ensureTableBlot(){
    if(typeof Quill === 'undefined' || Quill.__tableBlotReady) return;
    try{
      const BlockEmbed = Quill.import('blots/block/embed');
      class TableBlot extends BlockEmbed {
        static create(value){
          const node = super.create();
          node.setAttribute('contenteditable','false');
          node.innerHTML = typeof value === 'string' ? value : (value && value.html) || '';
          TableBlot.decorate(node);
          return node;
        }
        static decorate(node){
          if(!node) return;
          let del = node.querySelector(':scope > .ql-table-del');
          if(!del){
            del = document.createElement('button');
            del.type = 'button';
            del.className = 'ql-table-del';
            del.title = 'Удалить таблицу';
            del.textContent = '✕';
            node.insertBefore(del, node.firstChild);
          }
          del.onmousedown = e => e.preventDefault();
          del.onclick = e => {
            e.preventDefault(); e.stopPropagation();
            if(!confirm('Удалить эту таблицу?')) return;
            const blot = Quill.find(node);
            if(blot) blot.remove(); else node.remove();
          };
          node.querySelectorAll('td, th').forEach(cell => {
            cell.setAttribute('contenteditable','true');
            // не затираем сохранённое выравнивание/размер
            if(!cell.style.textAlign) cell.style.textAlign = 'center';
            if(!cell.style.verticalAlign) cell.style.verticalAlign = 'middle';
            cell.onmousedown = e => e.stopPropagation();
            cell.onfocus = function(){ lastFocusedTableCell = cell; };
            cell.onclick = e => { e.stopPropagation(); lastFocusedTableCell = cell; cell.focus(); };

            // Enter — новая строка внутри ячейки; Backspace/Delete — только содержимое ячейки
            cell.onkeydown = function(e) {
              e.stopPropagation();
              if (e.key === 'Enter') {
                // многострочный текст в ячейке (не выходим из таблицы)
                e.preventDefault();
                e.stopImmediatePropagation();
                try {
                  if (document.execCommand) {
                    document.execCommand('insertLineBreak');
                  } else {
                    const sel = window.getSelection();
                    if (sel && sel.rangeCount) {
                      const range = sel.getRangeAt(0);
                      range.deleteContents();
                      const br = document.createElement('br');
                      range.insertNode(br);
                      range.setStartAfter(br);
                      range.collapse(true);
                      sel.removeAllRanges();
                      sel.addRange(range);
                    }
                  }
                } catch (err) {
                  cell.appendChild(document.createElement('br'));
                }
                return;
              }
              if (e.key === 'Backspace' || e.key === 'Delete') {
                // не даём событию уйти в Quill (иначе удалится embed-таблица)
                e.stopImmediatePropagation();
                const sel = window.getSelection();
                const hasSel = sel && !sel.isCollapsed && cell.contains(sel.anchorNode);
                if (hasSel) {
                  // стандартное удаление выделения
                  return;
                }
                // пустая ячейка — не удалять таблицу
                const text = (cell.textContent || '').replace(/\u00a0/g, ' ').trim();
                if (!text || text === '') {
                  e.preventDefault();
                  cell.innerHTML = '<br>';
                }
              }
            };

            // Вставка: текст или HTML-таблица → соответствующие ячейки
            // Shift+вставка — весь текст (с переносами) в одну ячейку
            cell.onpaste = function(e) {
              e.stopPropagation();
              e.preventDefault();
              const cd = e.clipboardData || window.clipboardData;
              let matrix = null;
              const rawText = cd.getData('text') || cd.getData('text/plain') || '';

              // Shift+Paste → многострочный текст в текущую ячейку
              if (e.shiftKey && rawText) {
                const lines = String(rawText).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
                const html = lines.map(function(line) {
                  return line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                }).join('<br>');
                try {
                  if (document.execCommand) document.execCommand('insertHTML', false, html || '<br>');
                  else cell.innerHTML = html || '<br>';
                } catch (err) {
                  cell.innerHTML = html || '<br>';
                }
                return;
              }

              // 1) HTML-таблица (копирование из таблицы)
              const html = cd.getData('text/html') || '';
              if (html && /<table/i.test(html)) {
                try {
                  const doc = new DOMParser().parseFromString(html, 'text/html');
                  const srcTable = doc.querySelector('table');
                  if (srcTable) {
                    matrix = [...srcTable.querySelectorAll('tr')].map(tr =>
                      [...tr.querySelectorAll('td, th')].map(td => {
                        // сохраняем переносы внутри ячейки источника
                        const clone = td.cloneNode(true);
                        clone.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
                        return (clone.textContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
                      })
                    );
                  }
                } catch (err) {}
              }

              // 2) обычный текст
              if (!matrix) {
                const text = rawText;
                if (!text) return;
                const lines = String(text).replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n');
                // не отбрасываем пустые строки внутри блока — сохраняем структуру
                while (lines.length && !lines[0].trim()) lines.shift();
                while (lines.length && !lines[lines.length-1].trim()) lines.pop();
                matrix = lines.map(line => {
                  // табы — столбцы; иначе одна ячейка на строку (не режем по пробелам/запятым —
                  // чтобы «много слов в строке» оставались в одной ячейке)
                  if (/\t/.test(line)) return line.split('\t').map(s => s.trim());
                  return [line.trim()];
                });
              }

              if (!matrix || !matrix.length) return;

              const onlyOne = matrix.length === 1 && matrix[0].length <= 1;
              if (onlyOne) {
                const plain = (matrix[0] && matrix[0][0] != null) ? matrix[0][0] : '';
                if (document.execCommand) document.execCommand('insertText', false, plain);
                else cell.textContent = plain;
                return;
              }

              // одна колонка и несколько строк без табов → в одну ячейку с <br>
              // (если нужно разнести по строкам таблицы — копируйте с табами / из Excel)
              const singleCol = matrix.every(row => !row || row.length <= 1);
              const hasTabsOrTable = /\t/.test(rawText) || (html && /<table/i.test(html));
              if (singleCol && !hasTabsOrTable && matrix.length > 1) {
                const htmlLines = matrix.map(function(row) {
                  const s = (row && row[0] != null) ? String(row[0]) : '';
                  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                }).join('<br>');
                try {
                  if (document.execCommand) document.execCommand('insertHTML', false, htmlLines);
                  else cell.innerHTML = htmlLines;
                } catch (err2) {
                  cell.innerHTML = htmlLines;
                }
                return;
              }

              const table = cell.closest('table');
              if (!table) return;
              const rows = [...table.querySelectorAll('tr')];
              let startR = 0, startC = 0;
              rows.forEach((tr, ri) => {
                [...tr.querySelectorAll('td, th')].forEach((td, ci) => {
                  if (td === cell) { startR = ri; startC = ci; }
                });
              });
              for (let r = 0; r < matrix.length; r++) {
                const tr = rows[startR + r];
                if (!tr) break;
                const cells = [...tr.querySelectorAll('td, th')];
                const rowVals = matrix[r] || [];
                for (let c = 0; c < rowVals.length; c++) {
                  const td = cells[startC + c];
                  if (!td) break;
                  const val = rowVals[c] != null ? String(rowVals[c]) : '';
                  if (val.indexOf('\n') >= 0) {
                    td.innerHTML = val.split('\n').map(function(line) {
                      return line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    }).join('<br>');
                  } else {
                    td.textContent = val;
                  }
                }
              }
            };
          });
        }
        static value(node){
          const clone = node.cloneNode(true);
          clone.querySelectorAll('.ql-table-del').forEach(b => b.remove());
          return clone.innerHTML;
        }
      }
      TableBlot.blotName = 'tableEmbed';
      TableBlot.tagName = 'DIV';
      TableBlot.className = 'ql-table-wrap';
      Quill.register(TableBlot, true);
      Quill.register({'formats/tableEmbed': TableBlot}, true);
      Quill.__tableBlotReady = true;
    }catch(e){ console.error(e); }
  }

  function getModalBorder(){
    const w = document.getElementById('tblBorderWidth');
    const s = document.getElementById('tblBorderStyle');
    const c = document.getElementById('tblBorderColor');
    const width = w ? parseInt(w.value, 10) : 1;
    const style = s ? s.value : 'solid';
    const color = c ? c.value : '#000000';
    if (!width || width <= 0) return 'none';
    return width + 'px ' + style + ' ' + color;
  }

  function applyTableBorders(tableEl, borderCss){
    if (!tableEl) return;
    const b = borderCss != null ? borderCss : getModalBorder();
    tableEl.style.borderCollapse = 'collapse';
    tableEl.querySelectorAll('td, th').forEach(cell => {
      cell.style.border = b;
    });
  }

  function buildTableHtml(rows, cols, colors, borderCss){
    rows = Math.max(1, Math.min(20, rows|0));
    cols = Math.max(1, Math.min(12, cols|0));
    colors = colors || {};
    const border = borderCss != null ? borderCss : getModalBorder();
    let html = '<table style="border-collapse:collapse"><tbody>';
    for(let r=0;r<rows;r++){
      html += '<tr>';
      for(let c=0;c<cols;c++){
        let bg = '';
        if(colors.col && c===0) bg = colors.col;
        if(colors.row && r===0) bg = colors.row;
        if(colors.diag && r===c) bg = colors.diag;
        const style = 'text-align:center;vertical-align:middle;border:'+border+';'+(bg?'background-color:'+bg+';':'');
        const paint = bg ? ' data-tbl-paint="1"' : '';
        html += '<td style="'+style+'" contenteditable="true"'+paint+'><br></td>';
      }
      html += '</tr>';
    }
    return html + '</tbody></table>';
  }

  function applyTableColors(tableEl, colors){
    if(!tableEl||!colors) return;
    [...tableEl.querySelectorAll('tr')].forEach((tr,ri)=>{
      [...tr.querySelectorAll('th,td')].forEach((cell,ci)=>{
        if(cell.dataset.tblPaint){ cell.style.backgroundColor=''; delete cell.dataset.tblPaint; }
        let bg='';
        if(colors.col && ci===0) bg=colors.col;
        if(colors.row && ri===0) bg=colors.row;
        if(colors.diag && ri===ci) bg=colors.diag;
        if(bg){ cell.style.backgroundColor=bg; cell.dataset.tblPaint='1'; }
      });
    });
  }

  function insertTableAt(q, index, tableHtml){
    ensureTableBlot();
    const len = q.getLength();
    index = Math.max(0, Math.min(index, Math.max(0, len-1)));
    try{
      const Delta = Quill.import('delta');
      q.updateContents(new Delta().retain(index).insert('\n').insert({tableEmbed:tableHtml}).insert('\n'), 'user');
      q.setSelection(index+3, 0, 'silent');
      return true;
    }catch(e1){
      try{ q.insertEmbed(index,'tableEmbed',tableHtml,'user'); q.insertText(index+1,'\n','user'); return true; }
      catch(e2){
        try{
          q.clipboard.dangerouslyPasteHTML(index,'<div class="ql-table-wrap">'+tableHtml+'</div><p><br></p>');
          setTimeout(()=>{
            q.root.querySelectorAll('.ql-table-wrap').forEach(w=>{
              w.setAttribute('contenteditable','false');
              try{ const B=Quill.import('formats/tableEmbed'); if(B&&B.decorate) B.decorate(w); }catch(e){}
            });
          },0);
          return true;
        }catch(e3){ return false; }
      }
    }
  }

  // Сохранённое выделение в ячейке (фокус уходит на тулбар)
  let savedTableCellRange = null;

  function saveTableCellSelection(){
    const cell = findFocusedTableCell();
    const sel = window.getSelection();
    if(cell && sel && sel.rangeCount && cell.contains(sel.anchorNode)){
      try {
        savedTableCellRange = {
          cell: cell,
          range: sel.getRangeAt(0).cloneRange()
        };
        lastFocusedTableCell = cell;
        return;
      } catch(e){}
    }
    if(cell && cell.isConnected){
      savedTableCellRange = { cell: cell, range: null };
    } else {
      savedTableCellRange = null;
    }
  }

  function restoreTableCellSelection(){
    if(!savedTableCellRange || !savedTableCellRange.cell || !savedTableCellRange.cell.isConnected) return null;
    const cell = savedTableCellRange.cell;
    try { cell.focus(); } catch(e){}
    const sel = window.getSelection();
    if(savedTableCellRange.range && sel){
      try {
        sel.removeAllRanges();
        sel.addRange(savedTableCellRange.range);
      } catch(e){}
    }
    lastFocusedTableCell = cell;
    return cell;
  }

  /** Размер шрифта: выделенный фрагмент в ячейке или вся ячейка */
  function applyFontSizeInCell(cell, value){
    if(!cell) return;
    const size = value ? String(value) : '';
    const sel = window.getSelection();
    const hasRange = sel && sel.rangeCount && !sel.isCollapsed &&
      cell.contains(sel.anchorNode) && cell.contains(sel.focusNode);

    if(hasRange){
      try{
        const range = sel.getRangeAt(0);
        // извлечь содержимое и обернуть в span с font-size
        const frag = range.extractContents();
        const span = document.createElement('span');
        if(size) span.style.fontSize = size;
        else span.style.fontSize = '';
        span.appendChild(frag);
        // если сброс размера — убрать вложенные font-size
        if(!size){
          span.querySelectorAll('[style*="font-size"]').forEach(function(el){
            el.style.fontSize = '';
            if(!el.getAttribute('style') || !el.getAttribute('style').trim()) el.removeAttribute('style');
          });
        }
        range.insertNode(span);
        // выделить вставленный span
        sel.removeAllRanges();
        const r2 = document.createRange();
        r2.selectNodeContents(span);
        sel.addRange(r2);
        return;
      }catch(err){
        // fallback — размер всей ячейки
      }
    }
    if(size) cell.style.fontSize = size;
    else cell.style.fontSize = '';
  }

  /**
   * Полужирный / курсив / подчёркивание / зачёркивание в ячейке таблицы.
   * command: 'bold' | 'italic' | 'underline' | 'strikeThrough'
   */
  function applyInlineFormatInCell(cell, command){
    if(!cell || !command) return;
    try { cell.focus(); } catch(e){}
    const sel = window.getSelection();
    // если нет выделения внутри ячейки — выделяем всё содержимое
    const inCell = sel && sel.rangeCount && cell.contains(sel.anchorNode);
    if(!inCell || (sel && sel.isCollapsed)){
      try {
        const r = document.createRange();
        r.selectNodeContents(cell);
        if(sel){
          sel.removeAllRanges();
          sel.addRange(r);
        }
      } catch(e){}
    }
    try {
      document.execCommand(command, false, null);
    } catch(err){
      // fallback: обернуть выделение в тег
      try {
        const s = window.getSelection();
        if(!s || !s.rangeCount) return;
        const range = s.getRangeAt(0);
        if(!cell.contains(range.commonAncestorContainer)) return;
        let tag = 'strong';
        if(command === 'italic') tag = 'em';
        else if(command === 'underline') tag = 'u';
        else if(command === 'strikeThrough') tag = 's';
        const frag = range.extractContents();
        const el = document.createElement(tag);
        el.appendChild(frag);
        range.insertNode(el);
      } catch(e2){}
    }
    // обновить сохранённое выделение
    try {
      const s2 = window.getSelection();
      if(s2 && s2.rangeCount && cell.contains(s2.anchorNode)){
        savedTableCellRange = { cell: cell, range: s2.getRangeAt(0).cloneRange() };
      }
    } catch(e){}
  }

  function findFocusedTableCell(){
    const sel = window.getSelection();
    if(sel && sel.anchorNode){
      const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
      if(el){
        const cell = el.closest && el.closest('td, th');
        if(cell && cell.closest('.ql-table-wrap, .ql-editor table')) {
          lastFocusedTableCell = cell;
          return cell;
        }
      }
    }
    // курсор/выделение в обычном тексте (вне таблицы) — ячейку не подставляем
    if(quill && quill.root && sel && sel.anchorNode && quill.root.contains(sel.anchorNode)) return null;
    const active = document.activeElement;
    if(active && (active.tagName === 'TD' || active.tagName === 'TH')) {
      lastFocusedTableCell = active;
      return active;
    }
    // после клика по тулбару фокус уходит — используем последнюю ячейку
    if(lastFocusedTableCell && lastFocusedTableCell.isConnected &&
       lastFocusedTableCell.closest('.ql-table-wrap, .ql-editor table')){
      return lastFocusedTableCell;
    }
    return null;
  }
  function findFocusedTableWrap(){
    if(!quill) return null;
    const sel = quill.getSelection(true);
    let wrap=null;
    if(sel){
      const leaf=quill.getLeaf(sel.index);
      let node=leaf&&leaf[0]&&leaf[0].domNode;
      while(node&&node!==quill.root){
        if(node.classList&&node.classList.contains('ql-table-wrap')){ wrap=node; break; }
        node=node.parentNode;
      }
    }
    if(!wrap){
      const f=quill.root.querySelector('.ql-table-wrap td:focus, .ql-table-wrap th:focus');
      if(f) wrap=f.closest('.ql-table-wrap');
    }
    if(!wrap){
      const all=quill.root.querySelectorAll('.ql-table-wrap');
      wrap=all.length?all[all.length-1]:null;
    }
    return wrap;
  }

  function setTableAlign(wrap, align){
    if(!wrap) return;
    const a=(!align||align===false||align==='left')?'left':String(align);
    wrap.setAttribute('data-align', a);
    if(a==='center'){ wrap.style.marginLeft='auto'; wrap.style.marginRight='auto'; }
    else if(a==='right'){ wrap.style.marginLeft='auto'; wrap.style.marginRight='0'; }
    else { wrap.style.marginLeft='0'; wrap.style.marginRight='auto'; }
  }

  // ===== Выделение всей таблицы: размер / выравнивание для всех ячеек =====
  let selectedTableWrap = null;
  let toolbarTableCell = null; // ячейка, которая была активна в момент клика по кнопке тулбара
  (function injectTableSelStyle(){
    if(document.getElementById('tblSelStyle')) return;
    const st = document.createElement('style');
    st.id = 'tblSelStyle';
    st.textContent =
      '.ql-table-wrap.tbl-selected{outline:2px solid #2563eb;outline-offset:2px;background:rgba(37,99,235,.06)}' +
      '.ql-toolbar .ql-table-select.ql-active{background:#dbeafe;border-radius:4px}' +
      '.ql-toolbar .ql-size .ql-picker-label.tbl-mixed::before{content:"разный" !important}';
    document.head.appendChild(st);
  })();
  function updateTableSelButton(){
    document.querySelectorAll('.ql-table-select').forEach(function(b){
      b.classList.toggle('ql-active', !!selectedTableWrap);
    });
    updateTableSizeInfo();
  }
  function clearTableSelection(){
    if(selectedTableWrap) selectedTableWrap.classList.remove('tbl-selected');
    selectedTableWrap = null;
    updateTableSelButton();
  }
  function getSelectedTable(){
    if(selectedTableWrap && selectedTableWrap.isConnected) return selectedTableWrap;
    selectedTableWrap = null;
    return null;
  }
  function tableCellsOf(wrap){
    return wrap ? [...wrap.querySelectorAll('td, th')] : [];
  }
  function clearInnerFontSize(cell){
    cell.querySelectorAll('[style*="font-size"]').forEach(function(el){
      el.style.fontSize = '';
      if(!(el.getAttribute('style') || '').trim()) el.removeAttribute('style');
    });
    cell.querySelectorAll('font[size]').forEach(function(f){ f.removeAttribute('size'); });
  }
  function applyFontSizeToTable(wrap, size){
    tableCellsOf(wrap).forEach(function(cell){
      clearInnerFontSize(cell);
      cell.style.fontSize = size || '';
    });
    updateTableSizeInfo();
  }
  // ----- Список размеров показывает размер шрифта таблицы (как для обычного текста) -----
  function currentTableForInfo(){
    const sel = getSelectedTable();
    if(sel) return sel;
    const s = window.getSelection();
    if(s && s.anchorNode){
      const el = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement;
      const cell = el && el.closest ? el.closest('td, th') : null;
      if(cell) return cell.closest('.ql-table-wrap');
    }
    return null;
  }
  function updateTableSizeInfo(){
    // после собственного обновления тулбара Quill
    setTimeout(function(){
      const ed = document.getElementById('editor');
      const tb = ed && ed.parentElement ? ed.parentElement.querySelector('.ql-toolbar') : null;
      const label = tb ? tb.querySelector('.ql-size .ql-picker-label') : null;
      if(!label) return;
      const wrap = currentTableForInfo();
      if(!wrap){ label.classList.remove('tbl-mixed'); return; }
      const set = new Set();
      tableCellsOf(wrap).forEach(function(cell){
        set.add(Math.round(parseFloat(getComputedStyle(cell).fontSize) || 0));
        cell.querySelectorAll('[style*="font-size"]').forEach(function(el){
          set.add(Math.round(parseFloat(getComputedStyle(el).fontSize) || 0));
        });
      });
      const sizes = [...set].filter(Boolean);
      if(sizes.length === 1){
        label.classList.remove('tbl-mixed');
        label.setAttribute('data-value', Math.max(14, Math.min(40, sizes[0])) + 'px');
      } else if(sizes.length > 1){
        label.classList.add('tbl-mixed');
      }
    }, 0);
  }

  const tableModal=document.getElementById('tableModal');
  function openTableModal(mode){
    modalMode=mode||'insert';
    document.getElementById('modalTitle').textContent=modalMode==='paint'?'Заливка таблицы':'Вставить таблицу';
    document.getElementById('modalOk').textContent=modalMode==='paint'?'Применить':'Вставить';
    document.getElementById('sizeFields').style.display=modalMode==='paint'?'none':'flex';
    document.getElementById('alignBlock').style.display=modalMode==='paint'?'none':'block';
    const bb = document.getElementById('borderBlock');
    if (bb) bb.style.display = 'block';
    tableModal.classList.add('open');
  }
  function closeTableModal(){ tableModal.classList.remove('open'); }
  function getModalColors(){
    return {
      row: document.getElementById('tblColorRowOn').checked?document.getElementById('tblColorRow').value:'',
      col: document.getElementById('tblColorColOn').checked?document.getElementById('tblColorCol').value:'',
      diag: document.getElementById('tblColorDiagOn').checked?document.getElementById('tblColorDiag').value:''
    };
  }
  document.getElementById('modalCancel').onclick=closeTableModal;
  tableModal.addEventListener('click',e=>{ if(e.target===tableModal) closeTableModal(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&tableModal.classList.contains('open')) closeTableModal(); });

  document.getElementById('modalOk').onclick=()=>{
    const colors=getModalColors();
    const borderCss=getModalBorder();
    if(modalMode==='paint'){
      const wrap=findFocusedTableWrap();
      if(!wrap){ alert('Сначала кликните по ячейке таблицы'); return; }
      const table=wrap.querySelector('table');
      applyTableBorders(table, borderCss);
      if(table) applyTableColors(table, colors);
      closeTableModal(); return;
    }
    const rows=Math.min(20,Math.max(1,parseInt(document.getElementById('modalRows').value,10)||3));
    const cols=Math.min(12,Math.max(1,parseInt(document.getElementById('modalCols').value,10)||3));
    const align=document.querySelector('input[name=tableAlign]:checked').value;
    const tableHtml=buildTableHtml(rows,cols,colors,borderCss);
    const before=quill.getSelection(true);
    const idx=before?before.index:Math.max(0,quill.getLength()-1);
    try{quill.focus();}catch(e){}
    if(insertTableAt(quill, idx, tableHtml)){
      setTimeout(()=>{
        const wraps=quill.root.querySelectorAll('.ql-table-wrap');
        const last=wraps[wraps.length-1];
        if(last) setTableAlign(last, align);
      },30);
    }
    closeTableModal();
  };

  if(typeof Quill === 'undefined'){
    console.error('Quill не загружен');
    const ed=document.getElementById('editor');
    if(ed) ed.innerHTML='<p style="color:#b91c1c;padding:12px">Ошибка: редактор Quill не загрузился. Проверьте интернет / CDN.</p>';
  } else {
    try { ensureTableBlot(); } catch(e){ console.error('TableBlot', e); }
    try { registerFontSizes(); } catch(e){ console.error('sizes', e); }
    try {
      quill=new Quill('#editor',{
        theme:'snow',
        placeholder:'Введите текст задания…',
        modules:{
          toolbar:{
            container:[
              [{header:[1,2,3,false]}],
              [{size: ['14px','15px','16px','17px','18px','19px','20px','21px','22px','23px','24px','25px','26px','27px','28px','29px','30px','31px','32px','33px','34px','35px','36px','37px','38px','39px','40px']}],
              ['bold','italic','underline','strike'],
              [{script:'sub'},{script:'super'}],
              [{list:'ordered'},{list:'bullet'}],
              [{indent:'-1'},{indent:'+1'}],
              [{align:[]}],
              ['valign-top','valign-middle','valign-bottom'],
              ['blockquote','code-block'],
              [{color:[]},{background:[]}],
              ['link','image','table','table-paint','table-delete'],
              ['table-select'],
              ['clean']
            ],
            handlers:{
              size:function(value){
                const selTable = getSelectedTable();
                if(selTable){
                  applyFontSizeToTable(selTable, value || '');
                  return;
                }
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(cell){
                  applyFontSizeInCell(cell, value || '');
                  try { cell.focus(); } catch(e){}
                  return;
                }
                this.quill.format('size', value || false);
              },
              align:function(value){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(cell){
                  // горизонталь: слева / центр / справа
                  const a = (!value || value === false || value === 'false') ? 'left' : String(value);
                  cell.style.textAlign = a;
                  try { cell.focus(); } catch(e){}
                  return;
                }
                this.quill.format('align', value || false);
              },
              'valign-top':function(){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(!cell){ alert('Кликните по ячейке таблицы'); return; }
                cell.style.verticalAlign = 'top';
                try { cell.focus(); } catch(e){}
              },
              'valign-middle':function(){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(!cell){ alert('Кликните по ячейке таблицы'); return; }
                cell.style.verticalAlign = 'middle';
                try { cell.focus(); } catch(e){}
              },
              'valign-bottom':function(){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(!cell){ alert('Кликните по ячейке таблицы'); return; }
                cell.style.verticalAlign = 'bottom';
                try { cell.focus(); } catch(e){}
              },
              bold:function(){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(cell){
                  applyInlineFormatInCell(cell, 'bold');
                  return;
                }
                this.quill.format('bold', !this.quill.getFormat().bold);
              },
              italic:function(){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(cell){
                  applyInlineFormatInCell(cell, 'italic');
                  return;
                }
                this.quill.format('italic', !this.quill.getFormat().italic);
              },
              underline:function(){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(cell){
                  applyInlineFormatInCell(cell, 'underline');
                  return;
                }
                this.quill.format('underline', !this.quill.getFormat().underline);
              },
              strike:function(){
                const cell = restoreTableCellSelection() || findFocusedTableCell();
                if(cell){
                  applyInlineFormatInCell(cell, 'strikeThrough');
                  return;
                }
                this.quill.format('strike', !this.quill.getFormat().strike);
              },
              table:function(){ openTableModal('insert'); },
              'table-select':function(){
                if(getSelectedTable()){ clearTableSelection(); toolbarTableCell = null; return; }
                const cell = toolbarTableCell || findFocusedTableCell();
                toolbarTableCell = null;
                const wrap = cell && cell.closest ? cell.closest('.ql-table-wrap') : null;
                if(!wrap){ alert('Сначала кликните по ячейке нужной таблицы'); return; }
                selectedTableWrap = wrap;
                wrap.classList.add('tbl-selected');
                updateTableSelButton();
              },

              'table-paint':function(){
                if(!findFocusedTableWrap()){ alert('Сначала кликните по ячейке таблицы'); return; }
                openTableModal('paint');
              },
              'table-delete':function(){
                const wrap=findFocusedTableWrap();
                if(!wrap){ alert('Таблица не выбрана'); return; }
                if(!confirm('Удалить таблицу?')) return;
                const blot=Quill.find(wrap);
                if(blot) blot.remove(); else wrap.remove();
              }
            }
          }
        }
      });
    } catch(e) {
      console.error('Quill init failed, fallback', e);
      // Упрощённый редактор без таблиц
      quill=new Quill('#editor',{
        theme:'snow',
        placeholder:'Введите текст задания…',
        modules:{ toolbar: [
          [{header:[1,2,3,false]}],
          ['bold','italic','underline'],
          [{list:'ordered'},{list:'bullet'}],
          [{align:[]}],
          [{color:[]},{background:[]}],
          ['link','image'],
          ['clean']
        ]}
      });
    }

    if (quill && quill.root) {
      // любой клик внутри редактора снимает выделение всей таблицы
      quill.root.addEventListener('mousedown', clearTableSelection, true);
      quill.root.addEventListener('keydown', function(e) {
        if (e.key !== 'Backspace' && e.key !== 'Delete') return;
        const t = e.target;
        if (t && t.closest && t.closest('.ql-table-wrap td, .ql-table-wrap th, td, th')) {
          e.stopPropagation();
        }
      }, true);
      // клик вне таблицы — сбрасываем «активную» ячейку (кроме тулбара)
      quill.root.addEventListener('mousedown', function(e){
        const t = e.target;
        if(t && t.closest && t.closest('td, th')) return;
        // не сбрасываем сразу при клике по тулбару — тулбар вне root
        lastFocusedTableCell = null;
      });
      try { enableImageResize(quill); } catch(e){ console.warn('img resize', e); }
      try { window.__setupImageInsert && window.__setupImageInsert(quill); } catch(e){}
    }

    let bar=null;
    const edEl=document.querySelector('#editor');
    if(edEl && edEl.parentElement){
      bar=edEl.parentElement.querySelector('.ql-toolbar');
    }
    if(!bar) bar=document.querySelector('.ql-toolbar');
    if(bar){
      [
        ['.ql-table','▦','Вставить таблицу'],
        ['.ql-table-paint','🎨','Заливка'],
        ['.ql-table-delete','🗑','Удалить таблицу'],
        ['.ql-table-select','⬚','Выделить всю таблицу (размер и выравнивание — для всех ячеек)'],

        ['.ql-valign-top','⤒','Ячейка: текст сверху'],
        ['.ql-valign-middle','⇅','Ячейка: текст по центру (вертикаль)'],
        ['.ql-valign-bottom','⤓','Ячейка: текст снизу']
      ].forEach(function(item){
        var sel=item[0], icon=item[1], title=item[2];
        bar.querySelectorAll(sel).forEach(function(n){
          n.setAttribute('title', title);
          n.innerHTML = icon;
          n.style.fontSize = '14px';
        });
      });
      updateTableSizeInfo();
      document.addEventListener('selectionchange', updateTableSizeInfo);
      // Сохраняем выделение в ячейке до клика по тулбару (иначе bold/size не видят selection)
      bar.addEventListener('mousedown', function(e){
        const t = e.target;
        if(!t) return;
        const btn = t.closest && t.closest('button, .ql-picker, .ql-picker-label, .ql-picker-item');
        if(!btn) return;
        saveTableCellSelection();
        if(t.closest('.ql-table-select')){
          toolbarTableCell = findFocusedTableCell();
        }
        // не забираем фокус у ячейки сразу — execCommand сработает после restore
        if(t.closest('.ql-bold, .ql-italic, .ql-underline, .ql-strike, .ql-size, .ql-align, .ql-valign-top, .ql-valign-middle, .ql-valign-bottom')){
          e.preventDefault();
        }
      }, true);
    }
    // Quill для решения
    const solEl = document.getElementById('solutionEditor');
    if(solEl){
      try {
        try { registerFontSizes(); } catch(e){}
        quillSolution = new Quill('#solutionEditor', {
          theme: 'snow',
          placeholder: 'Ход решения, пояснения…',
          modules: {
            toolbar: {
              container: [
                ['bold', 'italic', 'underline'],
                [{ script: 'sub' }, { script: 'super' }],
                [{ list: 'ordered' }, { list: 'bullet' }],
                [{ size: ['14px','15px','16px','17px','18px','19px','20px','21px','22px','23px','24px','25px','26px','27px','28px','29px','30px','31px','32px','33px','34px','35px','36px','37px','38px','39px','40px'] }],
                [{ align: [] }],
                [{ color: [] }, { background: [] }],
                ['link', 'image'],
                ['clean']
              ],
              handlers: {
                size: function(value){
                  this.quill.format('size', value || false);
                }
              }
            }
          }
        });
        try { enableImageResize(quillSolution); } catch(e){ console.warn('img resize sol', e); }
        try { window.__setupImageInsert && window.__setupImageInsert(quillSolution); } catch(e){}
      } catch(e){ console.error('solution Quill', e); }
    }
  }


  // Answer table
  let ansRows=2, ansCols=2;
  function renderAnswerTable(){
    const header=document.getElementById('tableHeader');
    const body=document.getElementById('tableBody');
    header.innerHTML='';
    for(let c=0;c<ansCols;c++){ const th=document.createElement('th'); th.textContent=String.fromCharCode(65+c); header.appendChild(th); }
    const old=[];
    body.querySelectorAll('tr').forEach((tr,r)=>{ old[r]=[]; tr.querySelectorAll('input').forEach((inp,c)=>{ old[r][c]=inp.value; }); });
    body.innerHTML='';
    for(let r=0;r<ansRows;r++){
      const tr=document.createElement('tr');
      for(let c=0;c<ansCols;c++){
        const td=document.createElement('td'); const inp=document.createElement('input'); inp.type='text';
        if(old[r]&&old[r][c]!==undefined) inp.value=old[r][c];
        td.appendChild(inp); tr.appendChild(td);
      }
      body.appendChild(tr);
    }
  }
  function getAnswerTableData(){
    const data=[];
    document.getElementById('tableBody').querySelectorAll('tr').forEach(tr=>{
      const row=[]; tr.querySelectorAll('input').forEach(inp=>row.push(inp.value.trim())); data.push(row);
    });
    return data;
  }
  document.getElementById('btnAddRow').onclick=()=>{ ansRows++; renderAnswerTable(); };
  document.getElementById('btnAddCol').onclick=()=>{ ansCols++; renderAnswerTable(); };
  document.getElementById('btnRemoveRow').onclick=()=>{ if(ansRows>1){ ansRows--; renderAnswerTable(); } };
  document.getElementById('btnRemoveCol').onclick=()=>{ if(ansCols>1){ ansCols--; renderAnswerTable(); } };
  document.querySelectorAll('input[name=answerType]').forEach(radio=>{
    radio.addEventListener('change',()=>{
      const isTable=document.querySelector('input[name=answerType]:checked').value==='table';
      document.getElementById('answerTextBlock').style.display=isTable?'none':'block';
      document.getElementById('answerTableBlock').style.display=isTable?'block':'none';
      if(isTable) renderAnswerTable();
    });
  });

  async function getLocalTasks(){
    try { return await dbFetchTasks(); }
    catch(e){ console.error(e); return []; }
  }

  function fillDatalist(id, values) {
    const dl = document.getElementById(id);
    if (!dl) return;
    const uniq = [...new Set(values.map(v => String(v).trim()).filter(Boolean))];
    uniq.sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
    dl.innerHTML = uniq.map(v => '<option value="' + v.replace(/"/g, '&quot;') + '"></option>').join('');
  }

  async function loadExistingFieldOptions() {
    let tasks = [];
    let typeNames = {};
    try { tasks = await getLocalTasks(); } catch (e) {}
    try {
      if (typeof dbFetchTypeNames === 'function') typeNames = await dbFetchTypeNames() || {};
    } catch (e) {}

    const numbers = [];
    const names = [];
    const subtypes = [];
    const authors = [];

    Object.keys(typeNames).forEach(k => {
      numbers.push(k);
      if (typeNames[k]) names.push(typeNames[k]);
    });
    tasks.forEach(t => {
      if (t.number != null && t.number !== '') numbers.push(t.number);
      if (t.subtype) subtypes.push(t.subtype);
      if (t.title) authors.push(t.title);
    });

    fillDatalist('listNumbers', numbers);
    fillDatalist('listTypeNames', names);
    fillDatalist('listSubtypes', subtypes);
    fillDatalist('listAuthors', authors);

    // при выборе номера подставить известное название типа
    const numEl = document.getElementById('taskNumber');
    const nameEl = document.getElementById('taskTypeName');
    if (numEl && nameEl && !numEl._typeNameBound) {
      numEl._typeNameBound = true;
      function lookupTypeName(val) {
        const key = String(val || '').trim().replace(',', '.');
        if (typeNames[key]) return typeNames[key];
        if (typeNames[val]) return typeNames[val];
        if (typeof typeKey === 'function' && typeNames[typeKey(key)]) return typeNames[typeKey(key)];
        const enc = key.replace(/[.#$\[\]]/g, '_');
        if (typeNames[enc]) return typeNames[enc];
        return '';
      }
      numEl.addEventListener('change', function () {
        const found = lookupTypeName(numEl.value);
        if (found) nameEl.value = found;
      });
      numEl.addEventListener('input', function () {
        const found = lookupTypeName(numEl.value);
        if (found) nameEl.value = found;
      });
    }
  }


  async function updateCount(){
    try {
      const n = await dbCountTasks();
      const el = document.getElementById('localCount');
      if(!el) return;
      const mode = (typeof isFirebaseReady==='function' && isFirebaseReady()) ? 'Firebase' : 'браузере (localStorage)';
      el.textContent = n>0 ? ('В '+mode+' заданий: '+n) : ('Пока нет заданий в '+mode);
    } catch(e) {
      document.getElementById('localCount').textContent = 'Не удалось подсчитать задания';
    }
  }
  function showMessage(text,type){
    const el=document.getElementById('message');
    if(!el) return;
    el.textContent=text;
    el.className='message '+type;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e) {}
    setTimeout(()=>{ el.className='message'; },5000);
  }
  function generateCode(){
    const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code='';
    for(let i=0;i<6;i++) code+=chars[Math.floor(Math.random()*chars.length)];
    return code;
  }
  document.getElementById('taskCode').value=generateCode();
  renderAnswerTable();
  const filesInput = document.getElementById('taskFiles');
  if(filesInput){
    filesInput.addEventListener('change', async function(){
      const files = Array.from(filesInput.files || []);
      filesInput.value = '';
      for(const file of files){
        if(file.size > MAX_FILE_BYTES){
          showMessage('Файл «'+file.name+'» больше 2 МБ','error');
          continue;
        }
        try{
          const dataUrl = await readFileAsDataUrl(file);
          taskFiles.push({ name: file.name, type: file.type || 'application/octet-stream', size: file.size, dataUrl });
        }catch(e){
          showMessage('Ошибка чтения «'+file.name+'»','error');
        }
      }
      renderFilesList();
    });
  }

  // Выбор цвета кода (кружки рядом с полем)
  (function(){
    const root=document.getElementById('colorSwatches');
    const hidden=document.getElementById('taskCodeColor');
    if(!root||!hidden) return;
    root.addEventListener('click',function(e){
      const btn=e.target.closest('.color-swatch');
      if(!btn) return;
      root.querySelectorAll('.color-swatch').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      hidden.value=btn.getAttribute('data-color')||'fipi';
    });
  })();


  document.getElementById('taskForm').addEventListener('submit',async function(e){
    e.preventDefault();
    let numberRaw=(document.getElementById('taskNumber').value||'').trim();
    // нормализация: запятая→точка, длинное тире→дефис
    numberRaw = numberRaw.replace(',', '.').replace(/[–—−]/g, '-').replace(/\s+/g, '');
    // 13.1, 19-21 — строки; целые — число
    let number;
    if(/^\d+\.\d+$/.test(numberRaw) || /^\d+-\d+$/.test(numberRaw)) number = numberRaw;
    else {
      number = Number(numberRaw);
      if(!Number.isFinite(number)) number = numberRaw;
    }
    const code=document.getElementById('taskCode').value.trim()||generateCode();
    const tmp=document.createElement('div'); tmp.innerHTML=quill.root.innerHTML;
    tmp.querySelectorAll('.ql-table-del').forEach(b=>b.remove());
    tmp.querySelectorAll('.tbl-selected').forEach(w=>w.classList.remove('tbl-selected'));
    tmp.querySelectorAll('img.ql-img-selected').forEach(img => img.classList.remove('ql-img-selected'));
    // Сохранить выравнивание таблицы в style (для банка и генерации)
    tmp.querySelectorAll('.ql-table-wrap').forEach(w => {
      const a = w.getAttribute('data-align') || 'left';
      w.setAttribute('data-align', a);
      if (a === 'center') { w.style.marginLeft = 'auto'; w.style.marginRight = 'auto'; }
      else if (a === 'right') { w.style.marginLeft = 'auto'; w.style.marginRight = '0'; }
      else { w.style.marginLeft = '0'; w.style.marginRight = 'auto'; }
      w.style.display = 'table';
      w.style.maxWidth = '100%';
    });
    // После сохранения таблица только для просмотра — без редактирования
    tmp.querySelectorAll('td, th').forEach(cell => {
      cell.setAttribute('contenteditable', 'false');
      cell.removeAttribute('contenteditable');
    });
    tmp.querySelectorAll('.ql-table-wrap').forEach(w => {
      w.setAttribute('contenteditable', 'false');
    });
    const cleanHtml=tmp.innerHTML;
    const textPlain=quill.getText().trim();
    const answerType=document.querySelector('input[name=answerType]:checked').value;
    if(!numberRaw){ showMessage('Укажите номер типа задания','error'); return; }
    if(typeof number==='number' && !(number>=1)){ showMessage('Укажите корректный номер типа','error'); return; }
    if(typeof number==='string' && !/^\d+(\.\d+)?$/.test(number) && !/^\d+-\d+$/.test(number)){ showMessage('Номер типа: 1, 13.1, 19-21…','error'); return; }
    if(!textPlain){ showMessage('Введите текст задания','error'); return; }
    let answer='', answerTable=null;
    if(answerType==='text') answer=document.getElementById('taskAnswer').value.trim();
    else {
      answerTable=getAnswerTableData();
      if(!answerTable.some(row=>row.some(cell=>cell))) answerTable=null;
    }
    let solutionHtml='';
    if(quillSolution){
      const sTmp=document.createElement('div');
      sTmp.innerHTML=quillSolution.root.innerHTML;
      sTmp.querySelectorAll('.ql-table-del').forEach(b=>b.remove());
      sTmp.querySelectorAll('img.ql-img-selected').forEach(img => img.classList.remove('ql-img-selected'));
      const plain=(quillSolution.getText()||'').trim();
      solutionHtml=plain?sTmp.innerHTML:'';
    }
    const difficulty=document.getElementById('taskDifficulty').value||'basic';
    const title=(document.getElementById('taskTitle')&&document.getElementById('taskTitle').value.trim())||'';
    const codeColor=(document.getElementById('taskCodeColor')&&document.getElementById('taskCodeColor').value)||'fipi';
    const typeName=(document.getElementById('taskTypeName')&&document.getElementById('taskTypeName').value.trim())||'';
    const subtype=(document.getElementById('taskSubtype')&&document.getElementById('taskSubtype').value.trim())||'';
    if(typeName && number && typeof dbSaveTypeName==='function'){
      try{ await dbSaveTypeName(number, typeName); }catch(e){ console.warn(e); }
    }
    const taskObj={id:editingId||undefined,code,number,difficulty,title,subtype,codeColor,text:cleanHtml,files:taskFiles.slice(),answer,answerTable,answerType,solution:solutionHtml,addedAt:new Date().toISOString()};
    try {
      if(editingId){
        taskObj.id = editingId;
        await dbUpsertTask(taskObj);
        showMessage('Задание сохранено','success');
        setTimeout(()=>{ const ex=(typeof getExam==='function'?getExam():(window.__BANK_EXAM__||'ege')); location.href='bank.html?exam='+ex; }, 700);
        return;
      }
      await dbUpsertTask(taskObj);
      showMessage('Задание добавлено','success');
      await updateCount();
      await loadExistingFieldOptions();
    } catch(err) {
      console.error(err);
      showMessage('Ошибка сохранения: '+(err.message||err),'error');
      return;
    }
    document.getElementById('taskNumber').value='';
    document.getElementById('taskCode').value=generateCode();
    const cc=document.getElementById('taskCodeColor'); if(cc) cc.value='fipi';
    document.querySelectorAll('.color-swatch').forEach(b=>b.classList.toggle('active', b.getAttribute('data-color')==='fipi'));
    const tn=document.getElementById('taskTypeName'); if(tn) tn.value='';
    const st=document.getElementById('taskSubtype'); if(st) st.value='';
    const t=document.getElementById('taskTitle'); if(t) t.value='';
    const d=document.getElementById('taskDifficulty'); if(d) d.value='basic';
    document.getElementById('taskAnswer').value='';
    quill.setText('');
    if(quillSolution) quillSolution.setText('');
    taskFiles=[]; renderFilesList();
    ansRows=2; ansCols=2; renderAnswerTable();
    document.querySelector('input[name=answerType][value=text]').checked=true;
    document.getElementById('answerTextBlock').style.display='block';
    document.getElementById('answerTableBlock').style.display='none';
  });
  document.getElementById('btnClear').onclick=()=>{
    document.getElementById('taskForm').reset();
    document.getElementById('taskCode').value=generateCode();
    quill.setText('');
    if(quillSolution) quillSolution.setText('');
    taskFiles=[]; renderFilesList();
    ansRows=2; ansCols=2; renderAnswerTable();
    document.getElementById('answerTextBlock').style.display='block';
    document.getElementById('answerTableBlock').style.display='none';
  };
  document.getElementById('btnClearAll').onclick=async ()=>{
    if(confirm('Удалить ВСЕ задания из базы?')){
      try {
        await dbDeleteAllUserTasks();
        await updateCount();
        showMessage('Все задания удалены','success');
      } catch(e) {
        showMessage('Ошибка: '+(e.message||e),'error');
      }
    }
  };
  updateCount();
  if(typeof initFirebase==='function') initFirebase();
  loadExistingFieldOptions();

  // --- Режим редактирования ---
  async function loadTaskForEdit(editKey){
    if(!editKey) return;
    let task = null;
    try {
      const list = await getLocalTasks();
      task = list.find(t => t.id === editKey) || list.find(t => t.code === editKey);
    } catch(e){}
    if(!task){
      try{
        const raw = sessionStorage.getItem('bank_edit_task');
        if(raw){
          const t = JSON.parse(raw);
          if(t && (t.id === editKey || t.code === editKey)) task = t;
        }
      }catch(e){}
    }
    if(!task){
      showMessage('Задание не найдено. Можно создать новое.','error');
      return;
    }
    editingId = task.id || editKey;
    document.getElementById('taskNumber').value = task.number || '';
    document.getElementById('taskCode').value = task.code || generateCode();
    const colorVal = task.codeColor || 'fipi';
    const colorEl = document.getElementById('taskCodeColor');
    if(colorEl) colorEl.value = colorVal;
    document.querySelectorAll('.color-swatch').forEach(b=>b.classList.toggle('active', b.getAttribute('data-color')===colorVal));
    const typeNameEl = document.getElementById('taskTypeName');
    if(typeNameEl){
      let tn = '';
      try {
        if(typeof dbFetchTypeNames==='function'){
          const names = await dbFetchTypeNames();
          const raw = String(task.number == null ? '' : task.number).trim().replace(',', '.');
          const enc = (typeof typeKey === 'function') ? typeKey(raw) : raw.replace(/[.#$\[\]]/g, '_');
          tn = names[raw] || names[String(task.number)] || names[enc] || '';
        }
      } catch(e){}
      typeNameEl.value = tn;
    }
    const stEl = document.getElementById('taskSubtype');
    if(stEl) stEl.value = task.subtype || '';
    const titleEl = document.getElementById('taskTitle');
    if(titleEl) titleEl.value = task.title || '';
    const diffEl = document.getElementById('taskDifficulty');
    if(diffEl) diffEl.value = task.difficulty || 'basic';
    taskFiles = Array.isArray(task.files) ? task.files.slice() : [];
    renderFilesList();
    // Quill HTML
    if(task.text){
      quill.root.innerHTML = task.text;
      // Сделать ячейки редактируемыми снова
      quill.root.querySelectorAll('.ql-table-wrap').forEach(w=>{
        w.setAttribute('contenteditable','false');
        try{
          const Blot = Quill.import('formats/tableEmbed');
          if(Blot && Blot.decorate) Blot.decorate(w);
        }catch(e){}
        w.querySelectorAll('td, th').forEach(cell=>{
          cell.setAttribute('contenteditable','true');
        });
      });
    }
    if(task.solution && quillSolution){
      quillSolution.root.innerHTML = task.solution;
    } else if(quillSolution){
      quillSolution.setText('');
    }
    const at = task.answerType || (task.answerTable ? 'table' : 'text');
    if(at === 'table'){
      document.querySelector('input[name=answerType][value=table]').checked = true;
      document.getElementById('answerTextBlock').style.display = 'none';
      document.getElementById('answerTableBlock').style.display = 'block';
      if(task.answerTable && task.answerTable.length){
        ansRows = task.answerTable.length;
        ansCols = Math.max(...task.answerTable.map(r => r.length), 1);
        renderAnswerTable();
        const body = document.getElementById('tableBody');
        body.querySelectorAll('tr').forEach((tr, ri)=>{
          tr.querySelectorAll('input').forEach((inp, ci)=>{
            if(task.answerTable[ri] && task.answerTable[ri][ci] != null) inp.value = task.answerTable[ri][ci];
          });
        });
      } else {
        renderAnswerTable();
      }
    } else {
      document.querySelector('input[name=answerType][value=text]').checked = true;
      document.getElementById('taskAnswer').value = task.answer || '';
    }
    const btn = document.querySelector('#taskForm button[type=submit]');
    if(btn) btn.textContent = 'Сохранить изменения';
    const h1 = document.querySelector('.add-form h1');
    if(h1) h1.textContent = 'Редактировать задание';
    showMessage('Редактирование задания ' + code, 'success');
  }

  const editCode = getQueryEdit();
  if(editCode) loadTaskForEdit(editCode);
})();

/* ===== Выбор цвета таблицы: готовые цвета + свой цвет ===== */
(function(){
  var FILL=['#DBEAFE','#DCFCE7','#FEF9C3','#FDE68A','#FED7AA','#FECACA','#FBCFE8','#E9D5FF','#E5E7EB','#FFFFFF'];
  var BORDER=['#000000','#374151','#6B7280','#2563EB','#DC2626','#16A34A','#D97706','#7C3AED'];
  var KEY='tbl_custom_colors';
  function loadCustom(){ try{ var a=JSON.parse(localStorage.getItem(KEY)||'[]'); return Array.isArray(a)?a.filter(function(c){return /^#[0-9a-f]{6}$/i.test(c);}):[]; }catch(e){ return []; } }
  function saveCustom(a){ try{ localStorage.setItem(KEY, JSON.stringify(a.slice(0,10))); }catch(e){} }
  function norm(c){ return String(c||'').toUpperCase(); }

  function init(){
    var inputs=document.querySelectorAll('input.pal-src');
    if(!inputs.length) return;
    var widgets=[];

    function renderAll(){ widgets.forEach(function(w){ w(); }); }

    inputs.forEach(function(inp){
      var base=(inp.getAttribute('data-palette')==='border')?BORDER:FILL;
      var wrap=document.createElement('div'); wrap.className='pal';
      inp.parentNode.insertBefore(wrap, inp.nextSibling);
      var onBox=null;
      var m=inp.id.match(/^(tblColor(?:Row|Col|Diag))$/); if(m) onBox=document.getElementById(m[1]+'On');

      function render(){
        wrap.innerHTML='';
        var custom=loadCustom().filter(function(c){ return base.map(norm).indexOf(norm(c))<0; });
        var cur=norm(inp.value);
        base.concat(custom).forEach(function(c){
          var b=document.createElement('button'); b.type='button'; b.className='pal-sw'+(norm(c)===cur?' on':'');
          b.style.background=c; b.title=c; b.setAttribute('data-c',c);
          wrap.appendChild(b);
        });
        var add=document.createElement('button'); add.type='button'; add.className='pal-sw pal-add'; add.title='Свой цвет'; add.textContent='+'; add.setAttribute('data-add','1');
        wrap.appendChild(add);
      }
      wrap.addEventListener('click', function(e){
        var b=e.target.closest('.pal-sw'); if(!b) return;
        if(b.getAttribute('data-add')){ try{ inp.showPicker ? inp.showPicker() : inp.click(); }catch(err){ inp.click(); } return; }
        inp.value=b.getAttribute('data-c'); if(onBox) onBox.checked=true; render();
      });
      // выбор своего цвета в системном окне → добавляется в палитру и запоминается
      inp.addEventListener('change', function(){
        var c=norm(inp.value);
        if(base.map(norm).indexOf(c)<0){
          var list=loadCustom().filter(function(x){ return norm(x)!==c; });
          list.unshift(c); saveCustom(list);
        }
        if(onBox) onBox.checked=true;
        renderAll();
      });
      widgets.push(render); render();
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
