/* ══════════════════════════════════════════
   data.js — Data loading and processing
   Depends on: state.js, views.js, whatsapp.js, schedule.js
   ══════════════════════════════════════════ */

function fmtDate(d) {
  return new Date(d).toLocaleString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// ══════════════════════════════════════════
//  ROBOTS CATALOG  (robots.json)
// ══════════════════════════════════════════

function _mapRobot(r) {
  return {
    codigo_robot: String(r.codigo_robot || ''),
    nombre:       String(r.nombre       || r.codigo_robot || ''),
    servidor:     r.servidor || '',
    queue:        r.queue    || '',
    contactos:      Array.isArray(r.contactos)   ? r.contactos   : [],
    ejecuciones:    Array.isArray(r.ejecuciones) ? r.ejecuciones : [],
    carga_promedio: (r.carga_promedio !== null && r.carga_promedio !== undefined)
                      ? Number(r.carga_promedio) : null,
  };
}

async function loadRobots() {
  try {
    const res = await fetch('data/robots.json?t=' + Date.now());
    if (!res.ok) throw new Error('No se pudo cargar robots.json');
    const data = await res.json();
    if (Array.isArray(data) && data.length) {
      State.robots = data.map(_mapRobot);
      _setRobotStatus(`${State.robots.length} robots cargados`, 'ok');
      /* Build schedules dict from embedded ejecuciones */
      if (typeof buildSchedulesFromRobots === 'function') buildSchedulesFromRobots();
      if (typeof renderRobotScheduleList === 'function')  renderRobotScheduleList();
      return;
    }
  } catch (_) { /* fall through */ }
  _setRobotStatus('robots.json no encontrado — agrega robots manualmente', 'warn');
}

function handleRobotsUpload(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (!Array.isArray(data)) throw new Error('Debe ser un array JSON');
      State.robots = data.map(_mapRobot);
      _setRobotStatus(`${State.robots.length} robots importados desde ${file.name}`, 'ok');
      /* Build schedules dict from embedded ejecuciones */
      if (typeof buildSchedulesFromRobots === 'function') buildSchedulesFromRobots();
      /* Refresh any rendered views */
      updateDashboard();
      renderRobotCards();
      renderCalendar();
    } catch (err) { alert('Error al importar robots.json: ' + err.message); }
  };
  reader.readAsText(file);
  input.value = '';
}

function exportRobotsFile() {
  _downloadRobots(State.robots, 'robots.json');
}

function _downloadRobots(arr, filename) {
  const blob = new Blob([JSON.stringify(arr, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function _setRobotStatus(msg, level) {
  const el = document.getElementById('robotFileStatus');
  if (!el) return;
  const colors = { ok: 'var(--success)', warn: 'var(--warning)', empty: 'var(--muted)' };
  el.textContent = msg;
  el.style.color = colors[level] || 'var(--muted)';
}

// ══════════════════════════════════════════
//  EXECUTIONS  (executions.json)
// ══════════════════════════════════════════

function onFormatChange() {
  const fmt = document.getElementById('fileFormat').value;
  document.getElementById('fileInput').accept = '.' + fmt;
}

function handleFileUpload(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const fmt = document.getElementById('fileFormat').value;
    if (fmt === 'json') {
      try { processData(JSON.parse(e.target.result)); }
      catch (err) { alert('Error al parsear JSON: ' + err.message); }
    } else {
      const result = Papa.parse(e.target.result, { header: true, skipEmptyLines: true, dynamicTyping: true });
      processData(result.data);
    }
  };
  reader.readAsText(file);
  input.value = '';
}

async function loadDefaultData() {
  const fmt = document.getElementById('fileFormat').value;
  try {
    const res = await fetch('data/executions.' + fmt + '?t=' + Date.now());
    if (!res.ok) throw new Error('No se pudo cargar executions.' + fmt);
    if (fmt === 'json') {
      processData(await res.json());
    } else {
      const text   = await res.text();
      const result = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: true });
      processData(result.data);
    }
  } catch (e) {
    /* If file is empty/missing just reset — no alert */
    processData([]);
  }
}

function processData(raw) {
  /* Merge robot name from catalog when execution record has no nombre */
  State.allData = raw.map(r => {
    const nombre = r.nombre
      ? String(r.nombre)
      : State.robotName(String(r.codigo_robot || ''));
    return {
      codigo_robot:     String(r.codigo_robot || ''),
      nombre,
      fecha:            r.fecha || '',
      estado:           String(r.estado || ''),
      datos_procesados: Number(r.datos_procesados) || 0,
      completados:      Number(r.completados) || 0,
      errores:          Number(r.errores) || 0,
    };
  }).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const ts    = new Date().toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' });
  const count = State.allData.length;
  document.getElementById('lastUpdated').innerHTML =
    `<span class="status-dot"></span> Actualizado: ${ts} · ${count} registro${count !== 1 ? 's' : ''} cargado${count !== 1 ? 's' : ''}`;

  updateDashboard();
  renderRobotCards();
  checkAlerts(State.allData);
  checkScheduleCompliance();

  /* Refresh calendar and robots view if already rendered */
  if (typeof renderCalendar === 'function')          renderCalendar();
  if (typeof renderRobotScheduleList === 'function') renderRobotScheduleList();
  if (typeof renderRobotView === 'function'
      && document.getElementById('view-robots')?.style.display !== 'none') renderRobotView();
}

/* Actualizar button */
async function loadData() {
  await loadDefaultData();
}
