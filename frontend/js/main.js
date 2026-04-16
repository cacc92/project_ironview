/* ══════════════════════════════════════════
   main.js — App initialization
   Depends on: all other modules
   ══════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', async () => {
  /* Show logged-in user in topbar */
  const session = getSession();
  if (session) {
    const nameEl = document.getElementById('sessionName');
    if (nameEl) nameEl.textContent = session.nombre;
    const menuName = document.getElementById('profileMenuName');
    const menuRol  = document.getElementById('profileMenuRol');
    if (menuName) menuName.textContent = session.nombre;
    if (menuRol)  menuRol.textContent  = session.rol;
  }

  /* Close profile menu when clicking outside */
  document.addEventListener('click', e => {
    const wrap = document.getElementById('profileWrap');
    if (wrap && !wrap.contains(e.target)) closeProfileMenu();
  });

  updateWAButton();
  updateTurnoButton();
  updateAlertBadge();
  renderAlertLog();
  renderActiveConditions();
  await loadRobots();   // load robots + embedded schedules (triggers processData + renderCalendar)
  loadDefaultData();    // executions (triggers full dashboard refresh)
});
