/* ══════════════════════════════════════════
   auth.js — Session & login helpers
   ══════════════════════════════════════════ */

const AUTH_KEY   = 'rpa_session';
const USERS_FILE = 'data/users.json';

/* Redirect to login if no active session — call at top of protected pages */
function requireAuth() {
  if (!localStorage.getItem(AUTH_KEY)) {
    window.location.replace('login.html');
  }
}

/* Return the current session object or null */
function getSession() {
  const raw = localStorage.getItem(AUTH_KEY);
  return raw ? JSON.parse(raw) : null;
}

/* Validate credentials against users.json and create session */
async function doLogin(username, password) {
  try {
    const res = await fetch(USERS_FILE + '?t=' + Date.now());
    if (!res.ok) throw new Error('No se pudo cargar users.json');
    const users = await res.json();
    const user  = users.find(u =>
      u.username === username.trim() && u.password === password
    );
    if (!user) return { ok: false, error: 'Usuario o contraseña incorrectos.' };
    localStorage.setItem(AUTH_KEY, JSON.stringify({
      username: user.username,
      nombre:   user.nombre || user.username,
      rol:      user.rol    || 'viewer',
    }));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'Error al verificar credenciales: ' + e.message };
  }
}

/* Destroy session and go to login */
function doLogout() {
  localStorage.removeItem(AUTH_KEY);
  window.location.replace('login.html');
}

/* Profile dropdown toggle */
function toggleProfileMenu(e) {
  if (e) e.stopPropagation();   // prevent the document click from closing it immediately
  const menu = document.getElementById('profileMenu');
  const btn  = document.getElementById('btnProfile');
  if (!menu) return;
  const isHidden = menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !isHidden);
  btn?.classList.toggle('open', isHidden);
}

function closeProfileMenu() {
  document.getElementById('profileMenu')?.classList.add('hidden');
  document.getElementById('btnProfile')?.classList.remove('open');
}
