// Слой данных: Firebase Realtime Database + fallback localStorage

function getExam() {
  try {
    const p = new URLSearchParams(location.search).get('exam');
    if (p === 'oge' || p === 'ege') {
      sessionStorage.setItem('bank_exam', p);
      return p;
    }
  } catch (e) {}
  try {
    const s = sessionStorage.getItem('bank_exam');
    if (s === 'oge' || s === 'ege') return s;
  } catch (e) {}
  return 'ege';
}

function examPrefix() {
  return getExam(); // oge | ege
}

function lsKey(base) {
  return base + '_' + getExam();
}

const LS = {
  get tasks() { return lsKey('bank_added_tasks'); },
  get deleted() { return lsKey('bank_deleted_codes'); },
  get typeNames() { return lsKey('bank_type_names'); },
  get numberMap() { return lsKey('bank_number_map'); },
  get deletedSeqs() { return lsKey('bank_deleted_seqs'); }
};

function makeId() {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}


function normalizeTaskNumber(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number' && !Number.isFinite(v)) return '';
  let s = String(v).trim().replace(',', '.').replace(/[–—−]/g, '-').replace(/\s+/g, '');
  if (!s || s === 'NaN') return '';
  // диапазон 19-21 или дробный 13.1 — строка
  if (/^\d+\.\d+$/.test(s) || /^\d+-\d+$/.test(s)) return s;
  // целое — число (без NaN)
  const n = Number(s);
  if (Number.isFinite(n)) return n;
  return s;
}

function rowToTask(key, row) {
  if (!row) return null;
  return {
    id: row.id || key,
    seq: row.seq != null ? Number(row.seq) : null,
    code: row.code || '',
    number: normalizeTaskNumber(row.number),
    title: row.title || '',
    codeColor: row.codeColor || 'fipi',
    subtype: row.subtype || '',
    difficulty: row.difficulty || 'medium',
    text: row.text || '',
    files: row.files || [],
    answer: row.answer || '',
    answerTable: row.answerTable || row.answer_table || null,
    answerType: row.answerType || row.answer_type || 'text',
    solution: row.solution || '',
    addedAt: row.addedAt || row.created_at || null,
    updatedAt: row.updatedAt || row.updated_at || null
  };
}

function taskToRow(task) {
  return {
    id: task.id || makeId(),
    seq: task.seq != null ? Number(task.seq) : null,
    code: task.code || '',
    number: normalizeTaskNumber(task.number),
    title: task.title || '',
    codeColor: task.codeColor || 'fipi',
    subtype: task.subtype || '',
    difficulty: task.difficulty || 'medium',
    text: task.text || '',
    files: task.files || [],
    answer: task.answer || '',
    answerTable: task.answerTable || null,
    answerType: task.answerType || 'text',
    solution: task.solution || '',
    addedAt: task.addedAt || task.created_at || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function safeIdKey(id) {
  // Firebase keys cannot contain . # $ [ ]
  return String(id || makeId()).replace(/[.#$\[\]]/g, '_');
}

/**
 * Ключ для type_names / number_map / deleted_seqs.
 * Firebase не допускает «.» в ключе: 13.1 → 13_1, 13.2 → 13_2.
 */
function typeKey(number) {
  return String(number == null ? '' : number)
    .trim()
    .replace(',', '.')
    .replace(/[.#$\[\]]/g, '_');
}

/** Обратно: 13_1 → 13.1 (только шаблон цифры_цифры) */
function typeKeyDecode(key) {
  const s = String(key == null ? '' : key).trim();
  const m = s.match(/^(\d+)_(\d+)$/);
  if (m) return m[1] + '.' + m[2];
  return s;
}

/**
 * Разворачивает вложенные type_names (если раньше сохранили 13.1 как 13 → 1)
 * и отдаёт map с ключами и «13.1», и «13_1».
 */
function flattenTypeNameTree(val, prefix, map) {
  if (!val || typeof val !== 'object') return;
  Object.keys(val).forEach(function (k) {
    const v = val[k];
    const path = prefix ? String(prefix) + '.' + k : k;
    if (v != null && typeof v === 'object' && !Array.isArray(v)) {
      // вложенный узел из-за точки в ключе, либо { name: "..." }
      if (typeof v.name === 'string' && Object.keys(v).length <= 2) {
        const name = v.name;
        if (name) {
          map[path] = name;
          map[typeKey(path)] = name;
          map[String(k)] = map[String(k)] || name;
        }
      } else {
        flattenTypeNameTree(v, path, map);
      }
    } else {
      const name = v == null ? '' : String(v);
      if (name) {
        map[path] = name;
        map[typeKey(path)] = name;
        // также «человеческий» вид 13.1
        const decoded = typeKeyDecode(path);
        if (decoded !== path) map[decoded] = name;
        const decodedK = typeKeyDecode(k);
        if (decodedK !== k) map[decodedK] = name;
      }
    }
  });
}

// ---------- tasks ----------
async function dbFetchTasks() {
  const db = getFirebaseDb();
  if (db) {
    const snap = await db.ref(examPrefix() + '/tasks').once('value');
    const val = snap.val() || {};
    return Object.keys(val).map(k => rowToTask(k, val[k]));
  }
  try {
    return JSON.parse(localStorage.getItem(LS.tasks) || '[]');
  } catch {
    return [];
  }
}

async function dbUpsertTask(task) {
  const db = getFirebaseDb();
  if (!task.id) task.id = makeId();
  const row = taskToRow(task);
  row.id = task.id;
  if (db) {
    const key = safeIdKey(task.id);
    await db.ref(examPrefix() + '/tasks/' + key).set(row);
    return task.id;
  }
  const list = JSON.parse(localStorage.getItem(LS.tasks) || '[]');
  const idx = list.findIndex(t => t.id === task.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...task };
  else list.push(task);
  localStorage.setItem(LS.tasks, JSON.stringify(list));
  return task.id;
}

async function dbDeleteTask(id) {
  const db = getFirebaseDb();
  if (db) {
    await db.ref(examPrefix() + '/tasks/' + safeIdKey(id)).remove();
    return true;
  }
  let list = JSON.parse(localStorage.getItem(LS.tasks) || '[]');
  list = list.filter(t => t.id !== id && t.code !== id);
  localStorage.setItem(LS.tasks, JSON.stringify(list));
  return true;
}

async function dbDeleteAllUserTasks() {
  const db = getFirebaseDb();
  if (db) {
    await db.ref(examPrefix() + '/tasks').remove();
    return true;
  }
  localStorage.removeItem(LS.tasks);
  return true;
}

async function dbRenumberTasks(oldNum, newNum) {
  const db = getFirebaseDb();
  if (db) {
    const snap = await db.ref(examPrefix() + '/tasks').once('value');
    const val = snap.val() || {};
    const updates = {};
    Object.keys(val).forEach(k => {
      if (String(val[k].number) === String(oldNum) || Number(val[k].number) === Number(oldNum)) {
        const nn = normalizeTaskNumber(newNum);
        if (nn === '' || (typeof nn === 'number' && !Number.isFinite(nn))) return;
        updates[examPrefix() + '/tasks/' + k + '/number'] = nn;
        updates[examPrefix() + '/tasks/' + k + '/updatedAt'] = new Date().toISOString();
      }
    });
    if (Object.keys(updates).length) await db.ref().update(updates);
    return true;
  }
  let list = JSON.parse(localStorage.getItem(LS.tasks) || '[]');
  list = list.map(t => (String(t.number) === String(oldNum) || Number(t.number) === Number(oldNum)) ? { ...t, number: normalizeTaskNumber(newNum) } : t);
  localStorage.setItem(LS.tasks, JSON.stringify(list));
  return true;
}

// ---------- type names ----------
async function dbFetchTypeNames() {
  const db = getFirebaseDb();
  if (db) {
    const snap = await db.ref(examPrefix() + '/type_names').once('value');
    const val = snap.val() || {};
    const map = {};
    flattenTypeNameTree(val, '', map);
    return map;
  }
  try {
    const raw = JSON.parse(localStorage.getItem(LS.typeNames) || '{}');
    const map = {};
    Object.keys(raw).forEach(function (k) {
      const name = raw[k];
      if (!name) return;
      map[k] = name;
      map[typeKey(k)] = name;
      const dec = typeKeyDecode(k);
      if (dec !== k) map[dec] = name;
    });
    return map;
  } catch {
    return {};
  }
}

async function dbSaveTypeName(number, name) {
  const db = getFirebaseDb();
  // безопасный ключ: 13.1 → 13_1
  const n = typeKey(number);
  if (!n) return false;
  if (db) {
    if (name && String(name).trim()) {
      await db.ref(examPrefix() + '/type_names/' + n).set(String(name).trim());
    } else {
      await db.ref(examPrefix() + '/type_names/' + n).remove();
      // на всякий случай убрать старый «сломанный» вложенный путь 13/1
      const raw = String(number == null ? '' : number).trim().replace(',', '.');
      if (/^\d+\.\d+$/.test(raw)) {
        try {
          await db.ref(examPrefix() + '/type_names/' + raw).remove();
        } catch (e) {}
      }
    }
    return true;
  }
  const names = JSON.parse(localStorage.getItem(LS.typeNames) || '{}');
  const human = String(number == null ? '' : number).trim().replace(',', '.');
  if (name && String(name).trim()) {
    names[n] = String(name).trim();
    if (human && human !== n) names[human] = String(name).trim();
  } else {
    delete names[n];
    if (human) delete names[human];
  }
  localStorage.setItem(LS.typeNames, JSON.stringify(names));
  return true;
}

async function dbMoveTypeName(oldNum, newNum, newName) {
  const db = getFirebaseDb();
  const o = typeKey(oldNum);
  const n = typeKey(newNum);
  if (db) {
    let name = newName;
    if (name == null || !String(name).trim()) {
      const snap = await db.ref(examPrefix() + '/type_names/' + o).once('value');
      name = snap.val() || '';
      if (name && typeof name === 'object') name = name.name || '';
      // fallback: старый вложенный путь
      if (!name) {
        const raw = String(oldNum == null ? '' : oldNum).trim().replace(',', '.');
        if (/^\d+\.\d+$/.test(raw)) {
          const snap2 = await db.ref(examPrefix() + '/type_names/' + raw).once('value');
          let v = snap2.val();
          if (v && typeof v === 'object') v = v.name || '';
          name = v || '';
        }
      }
    }
    if (o && o !== n) await db.ref(examPrefix() + '/type_names/' + o).remove();
    if (name && String(name).trim() && n) {
      await db.ref(examPrefix() + '/type_names/' + n).set(String(name).trim());
    }
    return true;
  }
  const names = JSON.parse(localStorage.getItem(LS.typeNames) || '{}');
  const humanOld = String(oldNum == null ? '' : oldNum).trim().replace(',', '.');
  const humanNew = String(newNum == null ? '' : newNum).trim().replace(',', '.');
  const oldName = names[o] || names[humanOld] || '';
  if (o && o !== n) delete names[o];
  if (humanOld && humanOld !== humanNew) delete names[humanOld];
  const finalName = (newName != null && String(newName).trim()) ? String(newName).trim() : oldName;
  if (finalName) {
    if (n) names[n] = finalName;
    if (humanNew) names[humanNew] = finalName;
  }
  localStorage.setItem(LS.typeNames, JSON.stringify(names));
  return true;
}

// ---------- number map ----------
async function dbFetchNumberMap() {
  const db = getFirebaseDb();
  if (db) {
    const snap = await db.ref(examPrefix() + '/number_map').once('value');
    const val = snap.val() || {};
    const map = {};
    Object.keys(val).forEach(k => { map[String(k)] = Number(val[k]); });
    return map;
  }
  try {
    return JSON.parse(localStorage.getItem(LS.numberMap) || '{}');
  } catch {
    return {};
  }
}

async function dbSaveNumberMapEntry(oldNum, newNum) {
  const db = getFirebaseDb();
  const keyOld = typeKey(oldNum);
  // значение может быть дробным номером — храним строкой, если не целое
  const storeNew = (function () {
    const s = String(newNum == null ? '' : newNum).trim().replace(',', '.');
    if (/^\d+\.\d+$/.test(s) || /^\d+-\d+$/.test(s)) return s;
    const n = Number(s);
    return Number.isFinite(n) ? n : s;
  })();
  if (db) {
    const snap = await db.ref(examPrefix() + '/number_map').once('value');
    const val = snap.val() || {};
    const updates = {};
    Object.keys(val).forEach(k => {
      if (String(val[k]) === String(oldNum) || Number(val[k]) === Number(oldNum)) {
        updates[examPrefix() + '/number_map/' + k] = storeNew;
      }
    });
    if (String(oldNum) !== String(newNum) && keyOld) {
      updates[examPrefix() + '/number_map/' + keyOld] = storeNew;
    }
    if (Object.keys(updates).length) await db.ref().update(updates);
    return true;
  }
  const map = JSON.parse(localStorage.getItem(LS.numberMap) || '{}');
  Object.keys(map).forEach(k => {
    if (String(map[k]) === String(oldNum) || Number(map[k]) === Number(oldNum)) map[k] = storeNew;
  });
  if (String(oldNum) !== String(newNum) && keyOld) map[keyOld] = storeNew;
  localStorage.setItem(LS.numberMap, JSON.stringify(map));
  return true;
}

async function dbCountTasks() {
  const list = await dbFetchTasks();
  return list.length;
}


// ---------- deleted sequential numbers ----------
async function dbFetchDeletedSeqs() {
  const db = getFirebaseDb();
  if (db) {
    const snap = await db.ref(examPrefix() + '/deleted_seqs').once('value');
    const val = snap.val();
    if (Array.isArray(val)) return val.map(Number).filter(n => Number.isFinite(n));
    if (val && typeof val === 'object') return Object.keys(val).map(Number).filter(n => Number.isFinite(n) && val[String(n)]);
    return [];
  }
  try {
    return JSON.parse(localStorage.getItem(LS.deletedSeqs || lsKey('bank_deleted_seqs')) || '[]');
  } catch {
    return [];
  }
}

async function dbAddDeletedSeq(seq) {
  const n = Number(seq);
  if (!Number.isFinite(n) || n < 1) return;
  const db = getFirebaseDb();
  if (db) {
    await db.ref(examPrefix() + '/deleted_seqs/' + n).set(true);
    return true;
  }
  const key = lsKey('bank_deleted_seqs');
  let list = [];
  try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch(e) {}
  if (!list.includes(n)) list.push(n);
  list.sort((a,b)=>a-b);
  localStorage.setItem(key, JSON.stringify(list));
  return true;
}


// ——— Секторы и варианты ———
async function dbFetchSectors() {
  if (!isFirebaseReady()) {
    try { return JSON.parse(localStorage.getItem(lsKey('bank_sectors')) || '[]'); } catch(e) { return []; }
  }
  try {
    const snap = await getFirebaseDb().ref(examPrefix() + '/sectors').once('value');
    const v = snap.val();
    if (!v) return [];
    if (Array.isArray(v)) return v.filter(Boolean);
    return Object.keys(v).map(k => ({ id: k, ...v[k] })).sort((a,b) => (b.created||0) - (a.created||0));
  } catch (e) {
    console.error(e);
    return [];
  }
}

async function dbSaveSector(sector) {
  if (!sector || !sector.id) throw new Error('no sector id');
  if (!isFirebaseReady()) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(lsKey('bank_sectors')) || '[]'); } catch(e) {}
    const i = list.findIndex(s => s.id === sector.id);
    if (i >= 0) list[i] = sector; else list.push(sector);
    localStorage.setItem(lsKey('bank_sectors'), JSON.stringify(list));
    return sector;
  }
  const row = { ...sector };
  await getFirebaseDb().ref(examPrefix() + '/sectors/' + sector.id).set(row);
  return row;
}

async function dbDeleteSector(id) {
  if (!id) return;
  if (!isFirebaseReady()) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(lsKey('bank_sectors')) || '[]'); } catch(e) {}
    list = list.filter(s => s.id !== id);
    localStorage.setItem(lsKey('bank_sectors'), JSON.stringify(list));
    return;
  }
  await getFirebaseDb().ref(examPrefix() + '/sectors/' + id).remove();
}


// ——— Подборки заданий ———
async function dbFetchCollections() {
  if (!isFirebaseReady()) {
    try { return JSON.parse(localStorage.getItem(lsKey('bank_collections')) || '[]'); } catch(e) { return []; }
  }
  try {
    const snap = await getFirebaseDb().ref(examPrefix() + '/collections').once('value');
    const v = snap.val();
    if (!v) return [];
    const list = Array.isArray(v) ? v.filter(Boolean) : Object.keys(v).map(k => ({ id: k, ...v[k] }));
    return list.map(c => ({ ...c, numbers: Array.isArray(c.numbers) ? c.numbers.filter(x => x != null && x !== '') : Object.values(c.numbers || {}) }));
  } catch (e) {
    console.error(e);
    return [];
  }
}

async function dbSaveCollection(col) {
  if (!col || !col.id) throw new Error('no collection id');
  if (!isFirebaseReady()) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(lsKey('bank_collections')) || '[]'); } catch(e) {}
    const i = list.findIndex(c => c.id === col.id);
    if (i >= 0) list[i] = col; else list.push(col);
    localStorage.setItem(lsKey('bank_collections'), JSON.stringify(list));
    return col;
  }
  await getFirebaseDb().ref(examPrefix() + '/collections/' + col.id).set({ ...col });
  return col;
}

async function dbDeleteCollection(id) {
  if (!id) return;
  if (!isFirebaseReady()) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(lsKey('bank_collections')) || '[]'); } catch(e) {}
    localStorage.setItem(lsKey('bank_collections'), JSON.stringify(list.filter(c => c.id !== id)));
    return;
  }
  await getFirebaseDb().ref(examPrefix() + '/collections/' + id).remove();
}
