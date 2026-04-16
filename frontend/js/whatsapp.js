/* ══════════════════════════════════════════
   whatsapp.js — Alerts & CallMeBot integration
   Depends on: state.js, data.js (fmtDate)
   ══════════════════════════════════════════ */

let waConfig = JSON.parse(localStorage.getItem('rpa_wa_config') || 'null');
let alertLog  = JSON.parse(localStorage.getItem('rpa_alert_log')  || '[]');
let dutyPerson = JSON.parse(localStorage.getItem('rpa_duty') || 'null');

/* ── Modal ── */
function openWAModal() {
  if (waConfig) {
    document.getElementById('waPhone').value         = waConfig.phone        || '';
    document.getElementById('waApiKey').value        = waConfig.apiKey       || '';
    document.getElementById('alertFallido').checked  = waConfig.alertFallido !== false;
    document.getElementById('alertParcial').checked  = !!waConfig.alertParcial;
    document.getElementById('alertTasaErr').checked  = waConfig.alertTasaErr !== false;
    document.getElementById('alertTasaUmbral').value = waConfig.tasaUmbral   || 10;
    document.getElementById('alertErrAbs').checked   = !!waConfig.alertErrAbs;
    document.getElementById('alertErrMax').value     = waConfig.errMax       || 20;
  }
  document.getElementById('waModal').classList.remove('hidden');
}

function closeWAModal() {
  document.getElementById('waModal').classList.add('hidden');
}

function closeWAModalOutside(e) {
  if (e.target === document.getElementById('waModal')) closeWAModal();
}

function saveWAConfig() {
  const phone  = document.getElementById('waPhone').value.trim();
  const apiKey = document.getElementById('waApiKey').value.trim();
  if (!phone || !apiKey) { alert('Ingresa el número y la API Key.'); return; }

  waConfig = {
    phone,
    apiKey,
    alertFallido: document.getElementById('alertFallido').checked,
    alertParcial: document.getElementById('alertParcial').checked,
    alertTasaErr: document.getElementById('alertTasaErr').checked,
    tasaUmbral:   Number(document.getElementById('alertTasaUmbral').value) || 10,
    alertErrAbs:  document.getElementById('alertErrAbs').checked,
    errMax:       Number(document.getElementById('alertErrMax').value) || 20,
  };

  localStorage.setItem('rpa_wa_config', JSON.stringify(waConfig));
  updateWAButton();
  closeWAModal();
  renderActiveConditions();
}

/* ── UI state ── */
function updateWAButton() {
  const btn = document.getElementById('btnWA');
  if (waConfig?.phone) {
    btn.className = 'btn-wa';
    btn.innerHTML = '<i class="bi bi-whatsapp"></i> ' + waConfig.phone;
  } else {
    btn.className = 'btn-wa unconfigured';
    btn.innerHTML = '<i class="bi bi-whatsapp"></i> WhatsApp';
  }

  const bar  = document.getElementById('waStatusBar');
  const text = document.getElementById('waStatusText');
  if (waConfig?.phone) {
    bar.className    = 'wa-status-bar configured';
    text.textContent = 'WhatsApp configurado · ' + waConfig.phone;
  } else {
    bar.className    = 'wa-status-bar unconfigured';
    text.textContent = 'WhatsApp no configurado — haz clic en "Configurar" para activar las alertas.';
  }
}

/* ── Turno modal ── */
function openTurnoModal() {
  if (dutyPerson) {
    document.getElementById('turnoNombre').value = dutyPerson.nombre || '';
    document.getElementById('turnoPhone').value  = dutyPerson.phone  || '';
    document.getElementById('turnoApiKey').value = dutyPerson.apiKey || '';
  } else {
    document.getElementById('turnoNombre').value = '';
    document.getElementById('turnoPhone').value  = '';
    document.getElementById('turnoApiKey').value = '';
  }
  document.getElementById('turnoModal').classList.remove('hidden');
}

function closeTurnoModal() {
  document.getElementById('turnoModal').classList.add('hidden');
}

function closeTurnoModalOutside(e) {
  if (e.target === document.getElementById('turnoModal')) closeTurnoModal();
}

function saveTurno() {
  const nombre = document.getElementById('turnoNombre').value.trim();
  const phone  = document.getElementById('turnoPhone').value.trim();
  const apiKey = document.getElementById('turnoApiKey').value.trim();
  if (!nombre)  { alert('Ingresa el nombre de la persona de turno.'); return; }
  if (!phone)   { alert('Ingresa el número de WhatsApp.'); return; }
  if (!apiKey)  { alert('Ingresa la API Key de CallMeBot.'); return; }

  dutyPerson = { nombre, phone, apiKey };
  localStorage.setItem('rpa_duty', JSON.stringify(dutyPerson));
  updateTurnoButton();
  closeTurnoModal();
}

function clearTurno() {
  if (!confirm('¿Eliminar la persona de turno?')) return;
  dutyPerson = null;
  localStorage.removeItem('rpa_duty');
  updateTurnoButton();
  closeTurnoModal();
}

function updateTurnoButton() {
  const btn = document.getElementById('btnTurno');
  if (!btn) return;
  if (dutyPerson?.nombre) {
    btn.className = 'btn-turno assigned';
    btn.innerHTML = `<i class="bi bi-person-fill"></i> ${dutyPerson.nombre}`;
  } else {
    btn.className = 'btn-turno';
    btn.innerHTML = `<i class="bi bi-person-dash"></i> Sin turno`;
  }
}

async function sendTestTurno() {
  const nombre = document.getElementById('turnoNombre').value.trim();
  const phone  = document.getElementById('turnoPhone').value.trim();
  const apiKey = document.getElementById('turnoApiKey').value.trim();
  if (!phone || !apiKey) { alert('Completa el número y la API Key primero.'); return; }
  const msg = `🤖 Panel RPA — Mensaje de prueba.\nHola ${nombre || 'equipo'}, estás configurado como persona de turno ✅`;
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(msg)}&apikey=${apiKey}`;
  try {
    await fetch(url, { mode: 'no-cors' });
    alert('Mensaje de prueba enviado. Revisa tu WhatsApp en unos segundos.');
  } catch (e) {
    alert('Error al enviar: ' + e.message);
  }
}

/* ── Send via CallMeBot ── */
async function sendWA(message) {
  /* Duty person takes priority; fall back to global WA config */
  const target = (dutyPerson?.phone && dutyPerson?.apiKey) ? dutyPerson : waConfig;
  if (!target?.phone || !target?.apiKey) return false;

  /* Prepend duty person name if set */
  const prefix = dutyPerson?.nombre ? `👤 Turno: ${dutyPerson.nombre}\n` : '';
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(target.phone)}&text=${encodeURIComponent(prefix + message)}&apikey=${target.apiKey}`;
  try {
    await fetch(url, { mode: 'no-cors' });
    return true;
  } catch (e) {
    console.warn('WA send error', e);
    return false;
  }
}

async function sendTestWA() {
  const phone  = document.getElementById('waPhone').value.trim();
  const apiKey = document.getElementById('waApiKey').value.trim();
  if (!phone || !apiKey) { alert('Completa el número y la API Key primero.'); return; }

  const msg = '🤖 Panel RPA — Mensaje de prueba.\nConfiguración correcta ✅';
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(msg)}&apikey=${apiKey}`;
  try {
    await fetch(url, { mode: 'no-cors' });
    alert('Mensaje enviado. Revisa tu WhatsApp en unos segundos.');
  } catch (e) {
    alert('Error al enviar: ' + e.message);
  }
}

/* ── Alert detection ── */
async function checkAlerts(data) {
  if (!waConfig && !dutyPerson) return;

  const newAlerts = [];
  const robots    = [...new Set(data.map(r => r.codigo_robot))];

  robots.forEach(cod => {
    const rows  = data.filter(r => r.codigo_robot === cod);
    const nombre = rows[0].nombre;
    const last  = rows.slice().sort((a, b) => new Date(b.fecha) - new Date(a.fecha))[0];

    if (waConfig.alertFallido && last.estado === 'Fallido') {
      newAlerts.push({
        level: 'danger',
        icon:  'bi-x-circle-fill',
        title: `Robot Fallido: ${nombre}`,
        desc:  `${cod} · Última ejecución: ${fmtDate(last.fecha)} · ${last.errores} errores`,
        msg:   `🚨 ALERTA RPA\nRobot FALLIDO: ${nombre} (${cod})\nFecha: ${fmtDate(last.fecha)}\nErrores: ${last.errores} / ${last.datos_procesados} procesados`,
      });
    }

    if (waConfig.alertParcial && last.estado === 'Parcial') {
      newAlerts.push({
        level: 'warning',
        icon:  'bi-exclamation-triangle-fill',
        title: `Robot Parcial: ${nombre}`,
        desc:  `${cod} · Última ejecución: ${fmtDate(last.fecha)} · ${last.errores} errores`,
        msg:   `⚠️ ALERTA RPA\nRobot PARCIAL: ${nombre} (${cod})\nFecha: ${fmtDate(last.fecha)}\nCompletados: ${last.completados} / ${last.datos_procesados}`,
      });
    }

    if (waConfig.alertTasaErr && last.datos_procesados > 0) {
      const tasa = (last.errores / last.datos_procesados) * 100;
      if (tasa >= (waConfig.tasaUmbral || 10)) {
        newAlerts.push({
          level: 'warning',
          icon:  'bi-graph-down-arrow',
          title: `Alta tasa de error: ${nombre}`,
          desc:  `${cod} · Tasa: ${tasa.toFixed(1)}% (umbral: ${waConfig.tasaUmbral}%) · ${fmtDate(last.fecha)}`,
          msg:   `⚠️ ALERTA RPA\nAlta tasa de error: ${nombre} (${cod})\nTasa: ${tasa.toFixed(1)}% — Umbral: ${waConfig.tasaUmbral}%\nErrores: ${last.errores} / ${last.datos_procesados}`,
        });
      }
    }

    if (waConfig.alertErrAbs && last.errores >= (waConfig.errMax || 20)) {
      newAlerts.push({
        level: 'danger',
        icon:  'bi-bug-fill',
        title: `Errores excesivos: ${nombre}`,
        desc:  `${cod} · ${last.errores} errores (máx: ${waConfig.errMax}) · ${fmtDate(last.fecha)}`,
        msg:   `🚨 ALERTA RPA\nErrores excesivos: ${nombre} (${cod})\n${last.errores} errores — Máximo: ${waConfig.errMax}`,
      });
    }
  });

  const ts = new Date().toISOString();
  for (const alert of newAlerts) {
    const sent = await sendWA(alert.msg);
    alertLog.unshift({ ...alert, ts, sent });
  }

  alertLog = alertLog.slice(0, 100);
  localStorage.setItem('rpa_alert_log', JSON.stringify(alertLog));

  updateAlertBadge();
  renderAlertLog();
}

/* ── Alert badge ── */
function updateAlertBadge() {
  const badge = document.getElementById('alertBadge');
  const total = alertLog.length;
  if (total > 0) {
    badge.style.display = '';
    badge.textContent   = total > 99 ? '99+' : total;
  } else {
    badge.style.display = 'none';
  }
}

/* ── Alert log view ── */
function renderAlertLog() {
  const container = document.getElementById('alertLogContainer');
  if (!container) return;

  if (!alertLog.length) {
    container.innerHTML = `<div class="empty-state"><i class="bi bi-bell-slash"></i><p>Sin alertas registradas.</p></div>`;
    return;
  }

  container.innerHTML = alertLog.map(a => `
    <div class="alert-log-item">
      <div class="alert-icon ${a.level}"><i class="bi ${a.icon}"></i></div>
      <div class="alert-body">
        <div class="alert-body-title">${a.title}</div>
        <div class="alert-body-meta">${a.desc}</div>
        <div class="alert-body-meta" style="margin-top:3px;">${fmtDate(a.ts)}</div>
      </div>
      ${a.sent
        ? '<span class="alert-sent-badge"><i class="bi bi-whatsapp"></i> Enviado</span>'
        : '<span class="alert-pending-badge">Sin enviar</span>'}
    </div>
  `).join('');
}

function clearAlertLog() {
  alertLog = [];
  localStorage.removeItem('rpa_alert_log');
  updateAlertBadge();
  renderAlertLog();
}

/* ── Active conditions panel ── */
function renderActiveConditions() {
  const panel = document.getElementById('activeConditionsPanel');
  if (!panel) return;

  if (!waConfig) {
    panel.innerHTML = `<p style="color:var(--muted);font-size:13px;">Configura las condiciones en el modal de WhatsApp.</p>`;
    return;
  }

  const conds = [
    { active: waConfig.alertFallido, label: 'Robot con estado Fallido',            icon: 'bi-x-circle',        color: 'var(--danger)' },
    { active: waConfig.alertParcial, label: 'Robot con estado Parcial',            icon: 'bi-exclamation-triangle', color: 'var(--warning)' },
    { active: waConfig.alertTasaErr, label: `Tasa de error ≥ ${waConfig.tasaUmbral}%`, icon: 'bi-graph-down-arrow', color: 'var(--warning)' },
    { active: waConfig.alertErrAbs,  label: `Errores absolutos ≥ ${waConfig.errMax}`,  icon: 'bi-bug',             color: 'var(--danger)' },
  ];

  panel.innerHTML = conds.map(c => `
    <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">
      <i class="bi ${c.active ? c.icon : 'bi-dash-circle'}" style="color:${c.active ? c.color : 'var(--border)'};font-size:15px;"></i>
      <span style="font-size:13px;color:${c.active ? 'var(--text)' : 'var(--muted)'};">${c.label}</span>
      <span style="margin-left:auto;font-size:11px;font-weight:600;color:${c.active ? 'var(--success)' : 'var(--muted)'};">${c.active ? 'ACTIVA' : 'INACTIVA'}</span>
    </div>
  `).join('');
}
