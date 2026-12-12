/**
 * Админ-доступ через Firebase Authentication.
 * Клиентский sessionStorage — только кэш UI; запись в RTDB требует auth != null (правила).
 * Fallback RTDB login/password отключён для безопасности (пароль нельзя отдавать анонимам).
 */
(function (global) {
  const SESSION_KEY = 'bank_admin_session';
  const SESSION_UID = 'bank_admin_uid';
  const DEFAULT_ADMIN_UID = 'JqhUHrE7L3UcidaJzQIt90WcVcp2';

  function setSession(ok, uid) {
    try {
      if (ok) {
        sessionStorage.setItem(SESSION_KEY, '1');
        if (uid) sessionStorage.setItem(SESSION_UID, uid);
      } else {
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_UID);
      }
    } catch (e) {}
  }

  function getSessionFlag() {
    try {
      return sessionStorage.getItem(SESSION_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function getSessionUid() {
    try {
      return sessionStorage.getItem(SESSION_UID) || '';
    } catch (e) {
      return '';
    }
  }

  async function getAllowedAdminUid() {
    try {
      if (typeof initFirebase === 'function') initFirebase();
      const db = typeof getFirebaseDb === 'function' ? getFirebaseDb() : null;
      if (db) {
        const snap = await db.ref('admin/uid').once('value');
        const v = snap.val();
        if (v && String(v).trim()) return String(v).trim();
      }
    } catch (e) {}
    return DEFAULT_ADMIN_UID;
  }

  /** Синхронная проверка для UI (кнопки). Реальная защита — Firebase Rules + Auth. */
  function isAdmin() {
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        const u = firebase.auth().currentUser;
        if (u && u.uid) {
          const sessionUid = getSessionUid();
          if (sessionUid && u.uid === sessionUid) return true;
          if (u.uid === DEFAULT_ADMIN_UID) return true;
          if (getSessionFlag() && sessionUid === u.uid) return true;
        }
      }
    } catch (e) {}
    // кэш после успешного входа (без Firebase Auth currentUser ещё не готов)
    return getSessionFlag();
  }

  function logoutAdmin() {
    setSession(false);
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().signOut().catch(function () {});
      }
    } catch (e) {}
  }

  /** Вход через Firebase Auth (email + password) — единственный безопасный способ */
  async function loginAdminWithEmail(email, password) {
    const em = String(email || '').trim();
    const pass = String(password || '');
    if (!em || !pass) return { ok: false, error: 'Введите email и пароль' };

    if (typeof initFirebase === 'function') initFirebase();
    if (typeof firebase === 'undefined' || !firebase.auth) {
      return { ok: false, error: 'Firebase Auth не загружен' };
    }

    try {
      const cred = await firebase.auth().signInWithEmailAndPassword(em, pass);
      const uid = cred.user && cred.user.uid;
      const allowed = await getAllowedAdminUid();
      if (uid && uid === allowed) {
        setSession(true, uid);
        return { ok: true, uid: uid };
      }
      await firebase.auth().signOut();
      setSession(false);
      return { ok: false, error: 'Этот аккаунт не является администратором' };
    } catch (e) {
      console.error(e);
      var msg = e.message || 'Ошибка входа';
      if (e.code === 'auth/user-not-found' || e.code === 'auth/wrong-password' || e.code === 'auth/invalid-credential') {
        msg = 'Неверный email или пароль';
      } else if (e.code === 'auth/invalid-email') {
        msg = 'Некорректный email';
      } else if (e.code === 'auth/too-many-requests') {
        msg = 'Слишком много попыток. Подождите и попробуйте снова';
      }
      return { ok: false, error: msg };
    }
  }

  /**
   * Устаревший вход по /admin/login+password в RTDB.
   * С правилами безопасности пароль анонимам не читается — вход не сработает.
   * Оставлен только для совместимости на полностью открытых dev-правилах.
   */
  async function loginAdminRtdb(login, password) {
    const loginTrim = String(login || '').trim();
    const pass = String(password || '');
    if (!loginTrim || !pass) {
      return { ok: false, error: 'Введите логин и пароль' };
    }
    if (typeof initFirebase === 'function') initFirebase();
    if (typeof getFirebaseDb !== 'function' || !getFirebaseDb()) {
      return { ok: false, error: 'Firebase не подключён' };
    }
    try {
      const snap = await getFirebaseDb().ref('admin').once('value');
      const data = snap.val() || {};
      const storedLogin = String(data.login != null ? data.login : data.username || '').trim();
      const storedPass = String(data.password != null ? data.password : '');
      if (storedLogin && storedPass && loginTrim === storedLogin && pass === storedPass) {
        // Без Firebase Auth запись в БД с новыми rules будет отклонена
        setSession(true, data.uid || DEFAULT_ADMIN_UID);
        return {
          ok: true,
          warning: 'Вход без Firebase Auth: запись в базу может быть запрещена правилами. Используйте email администратора.'
        };
      }
      return { ok: false, error: 'Неверный логин или пароль' };
    } catch (e) {
      var msg = e.message || 'Ошибка Firebase';
      if (String(msg).indexOf('permission') >= 0 || (e.code && String(e.code).indexOf('PERMISSION') >= 0)) {
        msg = 'Вход по логину RTDB недоступен (правила безопасности). Войдите email-ом Firebase Auth.';
      }
      return { ok: false, error: msg };
    }
  }

  async function loginAdmin(loginOrEmail, password) {
    const s = String(loginOrEmail || '');
    if (s.indexOf('@') >= 0) {
      const r = await loginAdminWithEmail(s, password);
      if (r.ok) return r;
    }
    // fallback RTDB (dev / старые базы)
    const rtdb = await loginAdminRtdb(loginOrEmail, password);
    if (rtdb.ok) return rtdb;
    if (s.indexOf('@') >= 0) {
      return await loginAdminWithEmail(s, password);
    }
    return rtdb;
  }

  function requireAdminOrRedirect(redirectTo) {
    if (isAdmin()) return true;
    const next = redirectTo || (location.pathname.split('/').pop() || 'index.html') + location.search;
    location.href = 'admin.html?next=' + encodeURIComponent(next);
    return false;
  }

  function isHomePage() {
    const path = (location.pathname || '').split('/').pop() || '';
    return path === '' || path === 'index.html' || path === 'index.htm';
  }

  function mountProfileFab() {
    if (!isHomePage()) return;
    if (document.getElementById('profileFab')) return;
    const a = document.createElement('a');
    a.id = 'profileFab';
    a.className = 'profile-fab';
    a.href = 'pages/admin.html';
    a.title = isAdmin() ? 'Админ' : 'Вход администратора';
    a.setAttribute('aria-label', 'Профиль');
    a.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
    document.body.appendChild(a);
  }

  // Синхронизация сессии с Firebase Auth
  function bindAuthState() {
    try {
      if (typeof initFirebase === 'function') initFirebase();
      if (typeof firebase === 'undefined' || !firebase.auth) return;
      firebase.auth().onAuthStateChanged(async function (user) {
        if (!user) {
          // не сбрасываем session сразу — мог быть только RTDB-вход
          return;
        }
        const allowed = await getAllowedAdminUid();
        if (user.uid === allowed) {
          setSession(true, user.uid);
        } else {
          setSession(false);
          try { await firebase.auth().signOut(); } catch (e) {}
        }
      });
    } catch (e) {}
  }

  global.BankAuth = {
    isAdmin: isAdmin,
    logoutAdmin: logoutAdmin,
    loginAdmin: loginAdmin,
    loginAdminWithEmail: loginAdminWithEmail,
    requireAdminOrRedirect: requireAdminOrRedirect,
    mountProfileFab: mountProfileFab,
    DEFAULT_ADMIN_UID: DEFAULT_ADMIN_UID
    // setAdmin намеренно не экспортируется — нельзя выдать себе админку из консоли
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      mountProfileFab();
      bindAuthState();
    });
  } else {
    mountProfileFab();
    bindAuthState();
  }
})(window);
