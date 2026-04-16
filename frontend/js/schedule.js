/* ══════════════════════════════════════════
   schedule.js — Weekly calendar & robot schedules
   Supports N schedules per robot.
   Depends on: state.js, data.js (fmtDate), whatsapp.js
   ══════════════════════════════════════════ */

const DAYS_FULL  = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const DAYS_SHORT = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const MONTHS_ES  = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio',
                    'Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

/* calDate is always the Monday of the displayed week */
let calDate        = _weekStart(new Date());
let calDateAutoSet = false;   /* true once auto-snapped to latest data */
let editingRobot   = null;
let editingSlotIdx = null;   /* null = new slot, number = editing existing */

/*
  schedules format:
  {
    "RPA00001": [
      { id: 1, dias: [1,2,3,4,5], hora: "08:00", activo: true },
      { id: 2, dias: [6],         hora: "10:00", activo: true }
    ],
    ...
  }
*/
let schedules = {};

// ══════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════

function isoDate(y, m, d) {
  return `${y}-${String(m + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}

function todayStr() {
  const t = new Date();
  return isoDate(t.getFullYear(), t.getMonth(), t.getDate());
}

function _weekStart(date) {
  const d = new Date(date);
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  d.setHours(0, 0, 0, 0);
  return d;
}

function _allRobots() { return State.allRobots(); }

/* Migrate old single-object format → array format */
function _migrate(raw) {
  const out = {};
  for (const [cod, val] of Object.entries(raw)) {
    if (Array.isArray(val)) {
      out[cod] = val;
    } else if (val && typeof val === 'object' && 'hora' in val) {
      out[cod] = [{ id: Date.now() + Math.random(), dias: val.dias || [], hora: val.hora, activo: val.activo !== false }];
    }
  }
  return out;
}

/* All active slots as flat list: [{ cod, slot, slotIdx }] */
function _flatSlots() {
  const result = [];
  for (const [cod, slots] of Object.entries(schedules)) {
    if (!Array.isArray(slots)) continue;
    slots.forEach((s, i) => { if (s.activo) result.push({ cod, slot: s, slotIdx: i }); });
  }
  return result;
}

// ══════════════════════════════════════════
//  PERSISTENCE  (embedded in robots.json → State.robots[i].ejecuciones)
// ══════════════════════════════════════════

/* Build the working schedules dict from the robot catalog */
function buildSchedulesFromRobots() {
  schedules = {};
  State.robots.forEach(r => {
    const slots = Array.isArray(r.ejecuciones) ? _migrate_slots(r.ejecuciones) : [];
    if (slots.length) schedules[r.codigo_robot] = slots;
  });
  renderCalendar();
  renderRobotScheduleList();
}

/* Ensure each slot has the expected shape (migration for old single-object entries) */
function _migrate_slots(arr) {
  return arr.map(s => ({
    id:       s.id    ?? Date.now() + Math.random(),
    dias:     Array.isArray(s.dias) ? s.dias : [],
    hora:     s.hora     || '08:00',
    hora_fin: s.hora_fin || '',
    duracion: s.duracion || '',
    activo:   s.activo !== false,
  }));
}

/* Write schedules back into State.robots and download the updated robots.json */
function _saveAndExport() {
  /* Sync schedules → State.robots[i].ejecuciones */
  State.robots.forEach(r => {
    r.ejecuciones = schedules[r.codigo_robot] || [];
  });
  /* Download updated robots.json */
  if (typeof exportRobotsFile === 'function') exportRobotsFile();
}

// ══════════════════════════════════════════
//  CALENDAR ENTRY POINT
// ══════════════════════════════════════════

function renderCalendar() {
  /* Auto-snap to the most recent execution week on the first render that has data.
     This prevents landing on an empty current week when all data is in the past. */
  if (!calDateAutoSet && State.allData.length > 0) {
    calDate        = _weekStart(new Date(State.allData[0].fecha)); // allData sorted desc
    calDateAutoSet = true;
  }
  _renderWeekLabel();
  _renderWeekGrid();
}

// ══════════════════════════════════════════
//  WEEK NAVIGATION
// ══════════════════════════════════════════

function calPrevWeek() {
  calDateAutoSet = true;          // user is navigating — disable auto-snap
  calDate = new Date(calDate);
  calDate.setDate(calDate.getDate() - 7);
  renderCalendar();
}

function calNextWeek() {
  calDateAutoSet = true;          // user is navigating — disable auto-snap
  calDate = new Date(calDate);
  calDate.setDate(calDate.getDate() + 7);
  renderCalendar();
}

function calGoToday() {
  calDateAutoSet = true;          // user navigated to today deliberately
  calDate = _weekStart(new Date());
  renderCalendar();
}

function _renderWeekLabel() {
  const end = new Date(calDate);
  end.setDate(end.getDate() + 6);
  const f = d => d.toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' });
  const el = document.getElementById('calWeekLabel');
  if (el) el.textContent = `${f(calDate)}  →  ${f(end)}`;
}

// ══════════════════════════════════════════
//  WEEKLY GRID
// ══════════════════════════════════════════

function _renderWeekGrid() {
  const container = document.getElementById('calGrid');
  if (!container) return;

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(calDate);
    d.setDate(d.getDate() + i);
    return d;
  });

  const today  = todayStr();
  const robots = _allRobots();

  /* Hour range from all active slots */
  const allHours = _flatSlots()
    .map(({ slot }) => parseInt(slot.hora, 10))
    .filter(h => !isNaN(h));

  const minH = allHours.length ? Math.max(0,  Math.min(...allHours) - 1) : 7;
  const maxH = allHours.length ? Math.min(23, Math.max(...allHours) + 2) : 18;

  /* Header row */
  const headerCols = days.map(d => {
    const ds      = isoDate(d.getFullYear(), d.getMonth(), d.getDate());
    const isToday = ds === today;
    return `
      <div class="wk-col-hdr ${isToday ? 'wk-today-hdr' : ''}">
        <span class="wk-dow-label">${DAYS_SHORT[d.getDay()]}</span>
        <span class="wk-date-num ${isToday ? 'wk-today-num' : ''}">${d.getDate()}</span>
        <span class="wk-month-label">${MONTHS_ES[d.getMonth()].slice(0, 3)}</span>
      </div>`;
  }).join('');

  /* Hour rows */
  let bodyRows = '';

  for (let h = minH; h <= maxH; h++) {
    const hStr = String(h).padStart(2, '0') + ':00';

    const dayCells = days.map(d => {
      const ds     = isoDate(d.getFullYear(), d.getMonth(), d.getDate());
      const dow    = d.getDay();
      const isPast = ds <= today;
      const isToday = ds === today;

      /* Collect every slot that fires at this hour on this weekday */
      const booked = [];
      robots.forEach(r => {
        const slots = schedules[r.codigo_robot];
        if (!Array.isArray(slots)) return;
        slots.forEach((s, idx) => {
          if (s.activo && s.dias.includes(dow) && parseInt(s.hora, 10) === h) {
            booked.push({ cod: r.codigo_robot, nombre: r.nombre, slot: s, slotIdx: idx });
          }
        });
      });

      const cards = booked.map(b =>
        _eventCard(b.cod, b.nombre, ds, isPast, b.slot, b.slotIdx)
      ).join('');

      return `<div class="wk-cell ${isToday ? 'wk-cell-today' : ''} ${isPast ? 'wk-past' : 'wk-future'}">${cards}</div>`;
    }).join('');

    bodyRows += `
      <div class="wk-row">
        <div class="wk-time-lbl">${hStr}</div>
        ${dayCells}
      </div>`;
  }

  const legend = `
    <div class="wk-legend">
      <span class="wk-leg-item"><span class="wk-leg-dot ev-success"></span>Exitoso</span>
      <span class="wk-leg-item"><span class="wk-leg-dot ev-partial"></span>Parcial</span>
      <span class="wk-leg-item"><span class="wk-leg-dot ev-failed"></span>Fallido</span>
      <span class="wk-leg-item"><span class="wk-leg-dot ev-missing"></span>Sin ejecución</span>
      <span class="wk-leg-item"><span class="wk-leg-dot ev-scheduled"></span>Programado</span>
    </div>`;

  const isEmpty  = Object.keys(schedules).length === 0;
  const emptyMsg = isEmpty
    ? `<div class="empty-state"><i class="bi bi-calendar-week"></i>
        <p>Agrega planificaciones con el botón <strong>+</strong> del panel derecho.</p></div>`
    : '';

  container.innerHTML = `
    <div class="wk-scroll">
      <div class="wk-inner">
        <div class="wk-head">
          <div class="wk-time-lbl wk-time-corner"></div>
          ${headerCols}
        </div>
        <div class="wk-body">
          ${emptyMsg || bodyRows}
        </div>
      </div>
    </div>
    ${legend}`;
}

/* Build an event card for a single slot of a robot on a date */
function _eventCard(cod, nombre, ds, isPast, slot, slotIdx) {
  /* Match executions that fall within ±1h of this slot */
  const slotH  = parseInt(slot.hora, 10);
  const execs  = State.allData.filter(r => {
    if (r.codigo_robot !== cod || !r.fecha.startsWith(ds)) return false;
    const h = new Date(r.fecha).getHours();
    return Math.abs(h - slotH) <= 1;
  });

  /* Robot catalog entry — needed for carga_promedio */
  const robot       = State.robots.find(r => r.codigo_robot === cod);
  const cargaProm   = robot?.carga_promedio ?? null;

  let cls, icon, label, detail;

  if (!isPast) {
    cls = 'ev-scheduled'; icon = 'bi-clock'; label = 'Programado'; detail = '';
  } else if (!execs.length) {
    cls = 'ev-missing'; icon = 'bi-calendar-x'; label = 'Sin ejecución';
    detail = `<div class="ev-detail ev-detail-warn">Sin registros para este horario</div>`;
  } else {
    const proc = execs.reduce((s, r) => s + r.datos_procesados, 0);
    const comp = execs.reduce((s, r) => s + r.completados,      0);
    const errs = execs.reduce((s, r) => s + r.errores,          0);
    const pct  = proc > 0 ? Math.round(comp / proc * 100) : 0;

    if      (execs.some(r => r.estado === 'Exitoso')) { cls = 'ev-success'; icon = 'bi-check-circle-fill';        label = 'Exitoso'; }
    else if (execs.some(r => r.estado === 'Parcial')) { cls = 'ev-partial'; icon = 'bi-exclamation-circle-fill';  label = 'Parcial'; }
    else                                               { cls = 'ev-failed';  icon = 'bi-x-circle-fill';            label = 'Fallido'; }

    /* Warning: cero procesados pero se esperaba carga */
    const zeroWarning = (proc === 0 && cargaProm > 0)
      ? `<div class="ev-carga-warning">
           <i class="bi bi-exclamation-triangle-fill"></i>
           Puede existir algún error
           <span class="ev-carga-hint">(esperado ~${_fmtN(cargaProm)})</span>
         </div>`
      : '';

    detail = `
      <div class="ev-stats">
        <span class="ev-stat"><i class="bi bi-database"></i>${_fmtN(proc)}</span>
        <span class="ev-stat ok"><i class="bi bi-check2-all"></i>${_fmtN(comp)} (${pct}%)</span>
        ${errs > 0 ? `<span class="ev-stat err"><i class="bi bi-bug"></i>${errs}</span>` : ''}
      </div>
      ${zeroWarning}`;
  }

  const shortName = nombre.replace(/robot\s*/i, '');

  return `
    <div class="wk-event ${cls}" onclick="openScheduleModal('${cod}', ${slotIdx})">
      <div class="ev-top">
        <span class="ev-code">${cod}</span>
        <span class="ev-status"><i class="bi ${icon}"></i> ${label}</span>
      </div>
      <div class="ev-name" title="${nombre}">${shortName}</div>
      <div class="ev-time"><i class="bi bi-clock"></i> ${slot.hora}</div>
      ${detail}
    </div>`;
}

function _fmtN(n) { return n.toLocaleString('es'); }

// ══════════════════════════════════════════
//  SCHEDULE MODAL
// ══════════════════════════════════════════

/* Open for a NEW slot (robot selector shown) */
function openNewScheduleModal() {
  const all = State.allRobots();
  const sel = document.getElementById('schedRobotSelect');
  sel.innerHTML = all.map(r =>
    `<option value="${r.codigo_robot}">${r.codigo_robot} · ${r.nombre}</option>`
  ).join('');
  sel.value = all[0]?.codigo_robot || '';

  editingRobot   = null;
  editingSlotIdx = null;

  document.getElementById('schedRobotSelectGroup').style.display = '';
  document.getElementById('schedSlotCounter').style.display      = 'none';
  document.getElementById('schedModalSubtitle').textContent      = '';
  document.getElementById('schedHora').value                     = '08:00';
  document.getElementById('schedHoraFin').value                  = '';
  document.getElementById('schedDuracion').value                 = '';
  document.getElementById('schedActivo').checked                 = true;
  document.querySelectorAll('.day-toggle').forEach(btn =>
    btn.classList.toggle('active', [1,2,3,4,5].includes(Number(btn.dataset.day)))
  );
  document.getElementById('schedDeleteBtn').style.display = 'none';
  document.getElementById('schedModal').classList.remove('hidden');
}

/* Open to edit an existing slot (slotIdx) or add a new slot to an existing robot (slotIdx = null) */
function openScheduleModal(cod, slotIdx = null) {
  editingRobot   = cod;
  editingSlotIdx = (slotIdx !== null && slotIdx !== undefined) ? Number(slotIdx) : null;

  const nombre = State.robotName(cod);
  const slots  = schedules[cod] || [];
  const slot   = (editingSlotIdx !== null && slots[editingSlotIdx])
    ? slots[editingSlotIdx]
    : { dias: [1,2,3,4,5], hora: '08:00', hora_fin: '', duracion: '', activo: true };

  document.getElementById('schedRobotSelectGroup').style.display = 'none';
  document.getElementById('schedModalSubtitle').textContent      = `${cod} · ${nombre}`;

  /* Slot counter: "Planificación 2 de 3" */
  const counter = document.getElementById('schedSlotCounter');
  if (slots.length > 0 && editingSlotIdx !== null) {
    counter.textContent    = `Planificación ${editingSlotIdx + 1} de ${slots.length}`;
    counter.style.display  = '';
  } else if (slots.length > 0) {
    counter.textContent    = `Nueva planificación (robot tiene ${slots.length} existente${slots.length > 1 ? 's' : ''})`;
    counter.style.display  = '';
  } else {
    counter.style.display  = 'none';
  }

  document.getElementById('schedHora').value     = slot.hora;
  document.getElementById('schedHoraFin').value  = slot.hora_fin || '';
  document.getElementById('schedDuracion').value = slot.duracion || '';
  document.getElementById('schedActivo').checked  = slot.activo !== false;
  document.querySelectorAll('.day-toggle').forEach(btn =>
    btn.classList.toggle('active', slot.dias.includes(Number(btn.dataset.day)))
  );

  document.getElementById('schedDeleteBtn').style.display = (editingSlotIdx !== null) ? '' : 'none';
  document.getElementById('schedModal').classList.remove('hidden');
}

function closeScheduleModal() {
  document.getElementById('schedModal').classList.add('hidden');
  editingRobot   = null;
  editingSlotIdx = null;
}

function closeScheduleModalOutside(e) {
  if (e.target === document.getElementById('schedModal')) closeScheduleModal();
}

function saveScheduleModal() {
  const target = editingRobot || document.getElementById('schedRobotSelect')?.value;
  if (!target) return;

  const dias = [...document.querySelectorAll('.day-toggle.active')]
    .map(btn => Number(btn.dataset.day));
  if (!dias.length) { alert('Selecciona al menos un día de ejecución.'); return; }

  const newSlot = {
    id:       Date.now(),
    dias,
    hora:     document.getElementById('schedHora').value,
    hora_fin: document.getElementById('schedHoraFin').value,
    duracion: document.getElementById('schedDuracion').value,
    activo:   document.getElementById('schedActivo').checked,
  };

  if (!schedules[target]) schedules[target] = [];

  if (editingSlotIdx !== null && schedules[target][editingSlotIdx]) {
    /* Update existing slot — preserve id */
    newSlot.id = schedules[target][editingSlotIdx].id;
    schedules[target][editingSlotIdx] = newSlot;
  } else {
    /* Add new slot */
    schedules[target].push(newSlot);
  }

  _saveAndExport();
  closeScheduleModal();
  renderCalendar();
  renderRobotScheduleList();
}

/* Delete a specific slot of a robot */
function deleteSchedule(cod, slotIdx) {
  if (!cod || !schedules[cod]) return;
  const slots = schedules[cod];
  if (!confirm(`¿Eliminar esta planificación de ${cod}?`)) return;

  slots.splice(slotIdx, 1);
  if (!slots.length) delete schedules[cod];

  _saveAndExport();
  closeScheduleModal();
  renderCalendar();
  renderRobotScheduleList();
}

// ══════════════════════════════════════════
//  ROBOT LIST PANEL  (right column)
// ══════════════════════════════════════════

function renderRobotScheduleList() {
  const el = document.getElementById('calRobotList');
  if (!el) return;

  const robots = _allRobots();
  if (!robots.length) {
    el.innerHTML = `<div class="empty-state" style="padding:20px 0;">
      <i class="bi bi-robot"></i>
      <p>Carga robots.json o executions.json para ver los robots.</p>
    </div>`;
    return;
  }

  el.innerHTML = robots.map(r => {
    const cod   = r.codigo_robot;
    const slots = schedules[cod];
    const hasSlots = Array.isArray(slots) && slots.length > 0;

    let slotsHtml;
    if (!hasSlots) {
      slotsHtml = `<span class="cal-sched-badge cal-sched-inactive">
        <i class="bi bi-calendar-x"></i> Sin planificación
      </span>`;
    } else {
      slotsHtml = slots.map((s, idx) => {
        const dias = s.dias.slice().sort((a,b)=>a-b).map(d => DAYS_SHORT[d]).join(' · ');
        const inactiveClass = s.activo ? '' : 'cal-sched-inactive';
        return `<span class="cal-sched-badge ${inactiveClass}" style="cursor:pointer;"
                      onclick="event.stopPropagation();openScheduleModal('${cod}', ${idx})">
          <i class="bi bi-clock"></i> ${dias} — ${s.hora}
          ${!s.activo ? '<i class="bi bi-pause-fill" style="margin-left:3px;opacity:.6;"></i>' : ''}
        </span>`;
      }).join('');
    }

    return `
      <div class="cal-robot-row">
        <div class="cal-robot-info">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
            <span class="robot-code">${cod}</span>
            <span class="cal-slot-count">${hasSlots ? slots.length + ' planif.' : ''}</span>
          </div>
          <div class="cal-robot-name">${r.nombre}</div>
          <div class="cal-slots-wrap">${slotsHtml}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0;">
          <button class="btn-edit-sched" title="Nueva planificación para este robot"
                  onclick="openScheduleModal('${cod}', null)">
            <i class="bi bi-plus"></i>
          </button>
        </div>
      </div>`;
  }).join('');
}

// ══════════════════════════════════════════
//  COMPLIANCE CHECK
// ══════════════════════════════════════════

async function checkScheduleCompliance() {
  if (!Object.keys(schedules).length) return;
  if (!State.allData.length) return;

  const today     = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const maxDs = isoDate(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate());

  const datestamps = State.allData.map(r => r.fecha.split('T')[0]);
  const minDate    = datestamps.reduce((a, b) => a < b ? a : b);
  const robots     = _allRobots();
  const newAlerts  = [];

  const cursor = new Date(minDate + 'T12:00:00');
  const end    = new Date(maxDs   + 'T12:00:00');

  while (cursor <= end) {
    const ds  = isoDate(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
    const dow = cursor.getDay();

    robots.forEach(({ codigo_robot: cod, nombre }) => {
      const slots = schedules[cod];
      if (!Array.isArray(slots)) return;

      slots.forEach((slot, idx) => {
        if (!slot.activo || !slot.dias.includes(dow)) return;

        const dupKey = `missing|${cod}|${ds}|${slot.hora}`;
        if (alertLog.some(a => a._key === dupKey)) return;

        /* Check for execution within ±1h of slot hour */
        const slotH = parseInt(slot.hora, 10);
        const execs = State.allData.filter(r => {
          if (r.codigo_robot !== cod || !r.fecha.startsWith(ds)) return false;
          const h = new Date(r.fecha).getHours();
          return Math.abs(h - slotH) <= 1;
        });
        if (execs.length) return;

        newAlerts.push({
          _key:  dupKey,
          level: 'danger',
          icon:  'bi-calendar-x-fill',
          title: `Ejecución faltante: ${nombre}`,
          desc:  `${cod} · ${fmtDate(ds + 'T12:00:00')} · Planificado ${slot.hora} — sin registros`,
          msg:   `🚨 ALERTA RPA\nEjecución faltante\nRobot: ${nombre} (${cod})\nFecha: ${ds}\nHora planificada: ${slot.hora}\nSin registros de ejecución`,
        });
      });
    });

    cursor.setDate(cursor.getDate() + 1);
  }

  if (!newAlerts.length) return;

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
