/* ══════════════════════════════════════════
   views.js — View routing, KPIs, robot cards
   Depends on: state.js, charts.js, table.js
   ══════════════════════════════════════════ */

const VIEWS = ['dashboard', 'robots', 'historial', 'alertas', 'calendario'];

function showView(v) {
  VIEWS.forEach(id => {
    document.getElementById('view-' + id).style.display = id === v ? '' : 'none';
  });

  document.querySelectorAll('.nav-item-custom').forEach(el => el.classList.remove('active'));
  if (event?.currentTarget) event.currentTarget.classList.add('active');

  const { allData } = State;
  if (v === 'robots')                       renderRobotView();
  if (v === 'historial'  && allData.length) renderTable();
  if (v === 'alertas')                      { renderAlertLog(); renderActiveConditions(); }
  if (v === 'calendario')                   { renderCalendar(); renderRobotScheduleList(); }
}

/* ── KPI cards ── */
function updateDashboard() {
  const { allData } = State;
  const total    = allData.length;
  const exitosos = allData.filter(r => r.estado === 'Exitoso').length;
  const tasa     = total ? Math.round(exitosos / total * 100) : 0;
  const totProc  = allData.reduce((s, r) => s + r.datos_procesados, 0);
  const totComp  = allData.reduce((s, r) => s + r.completados, 0);
  const totErr   = allData.reduce((s, r) => s + r.errores, 0);

  document.getElementById('kpi-total').textContent       = total;
  document.getElementById('kpi-total-sub').textContent   = `${exitosos} exitosas · ${total - exitosos} con incidencias`;
  document.getElementById('kpi-tasa').textContent        = tasa + '%';
  document.getElementById('kpi-tasa-sub').textContent    = `${exitosos} ejecuciones exitosas`;
  document.getElementById('kpi-procesados').textContent  = fmt(totProc);
  document.getElementById('kpi-procesados-sub').textContent = `${fmt(totComp)} completados`;
  document.getElementById('kpi-errores').textContent     = fmt(totErr);
  document.getElementById('kpi-errores-sub').textContent = `Tasa de error: ${totProc ? (totErr / totProc * 100).toFixed(1) : 0}%`;

  drawCharts();
}

/* ── Robot health cards (dashboard grid) ── */
function renderRobotCards() {
  const { allData } = State;
  /* Show catalog robots + any extra codes from executions */
  const allRobots = State.allRobots();
  const grid      = document.getElementById('robotGrid');
  grid.innerHTML  = '';

  /* Only show robots that have execution data */
  const activeRobots = allRobots.filter(r =>
    allData.some(d => d.codigo_robot === r.codigo_robot)
  );

  if (!activeRobots.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:32px 0;">
      <i class="bi bi-robot"></i>
      <p>Carga executions.json para ver el estado de los robots.</p>
    </div>`;
    return;
  }

  activeRobots.forEach(({ codigo_robot: cod }) => {
    const rows    = allData.filter(r => r.codigo_robot === cod);
    const nombre  = State.robotName(cod);
    const total   = rows.length;
    const exitosos = rows.filter(r => r.estado === 'Exitoso').length;
    const tasa    = Math.round(exitosos / total * 100);
    const totProc = rows.reduce((s, r) => s + r.datos_procesados, 0);
    const totErr  = rows.reduce((s, r) => s + r.errores, 0);
    const lastEst = rows[0].estado;
    const barColor = tasa >= 80 ? C.green : tasa >= 50 ? C.yellow : C.red;

    const div = document.createElement('div');
    div.className = 'robot-card';
    div.onclick = () => {
      State.selectedRobot = cod;
      const navRobots = document.querySelectorAll('.nav-item-custom')[1];
      navRobots.click();
    };

    div.innerHTML = `
      <div class="robot-card-header">
        <span class="robot-code">${cod}</span>
        <span class="badge-estado badge-${lastEst.toLowerCase()}">${lastEst}</span>
      </div>
      <div class="robot-name">${nombre}</div>
      <div class="robot-stats">
        <div class="robot-stat">
          <div class="robot-stat-val" style="color:${C.blue}">${total}</div>
          <div class="robot-stat-lbl">Ejec.</div>
        </div>
        <div class="robot-stat">
          <div class="robot-stat-val" style="color:${C.green}">${tasa}%</div>
          <div class="robot-stat-lbl">Éxito</div>
        </div>
        <div class="robot-stat">
          <div class="robot-stat-val" style="color:${C.yellow}">${fmt(totProc)}</div>
          <div class="robot-stat-lbl">Proc.</div>
        </div>
        <div class="robot-stat">
          <div class="robot-stat-val" style="color:${C.red}">${totErr}</div>
          <div class="robot-stat-lbl">Err.</div>
        </div>
      </div>
      <div class="mini-progress">
        <div class="mini-progress-fill" style="width:${tasa}%;background:${barColor}"></div>
      </div>
    `;
    grid.appendChild(div);
  });
}

/* ── Robot catalog view ── */
function renderRobotView() {
  const allRobots = State.allRobots();
  if (!State.selectedRobot && allRobots.length) State.selectedRobot = allRobots[0].codigo_robot;

  document.getElementById('robotCatalogCount').textContent = `${allRobots.length} robots`;
  _renderRobotList(allRobots);

  if (State.selectedRobot) _renderRobotDetail(State.selectedRobot);
}

function _renderRobotList(robots) {
  const { allData } = State;
  const list = document.getElementById('robotCatalogList');
  if (!list) return;

  if (!robots.length) {
    list.innerHTML = `<div class="empty-state" style="padding:32px 0;"><i class="bi bi-robot"></i><p>Sin robots en el catálogo.</p></div>`;
    return;
  }

  list.innerHTML = robots.map(r => {
    const cod   = r.codigo_robot;
    const rows  = allData.filter(d => d.codigo_robot === cod);
    const active = cod === State.selectedRobot;

    let statusDot = '<span class="rl-dot rl-dot-none"></span>';
    let statusTxt = '<span class="rl-no-data">Sin datos</span>';

    if (rows.length) {
      const last = rows[0];
      const dotCls = last.estado === 'Exitoso' ? 'ok' : last.estado === 'Parcial' ? 'warn' : 'err';
      statusDot = `<span class="rl-dot rl-dot-${dotCls}"></span>`;
      statusTxt = `<span class="rl-estado rl-${dotCls}">${last.estado}</span>`;
    }

    return `
      <div class="robot-list-item ${active ? 'active' : ''}" onclick="selectRobotCatalog('${cod}')">
        <div class="rl-left">
          ${statusDot}
          <div>
            <div class="rl-code">${cod}</div>
            <div class="rl-name">${r.nombre}</div>
          </div>
        </div>
        <div class="rl-right">${statusTxt}</div>
      </div>`;
  }).join('');
}

function filterRobotList(q) {
  const allRobots = State.allRobots();
  const filtered = q
    ? allRobots.filter(r =>
        r.codigo_robot.toLowerCase().includes(q.toLowerCase()) ||
        r.nombre.toLowerCase().includes(q.toLowerCase()))
    : allRobots;
  _renderRobotList(filtered);
}

function selectRobotCatalog(cod) {
  State.selectedRobot = cod;
  document.querySelectorAll('.robot-list-item').forEach(el => {
    el.classList.toggle('active', el.getAttribute('onclick').includes(`'${cod}'`));
  });
  _renderRobotDetail(cod);
}

function _renderRobotDetail(cod) {
  const { allData } = State;
  const robot  = State.robots.find(r => r.codigo_robot === cod);
  const nombre = robot?.nombre || cod;
  const rows   = allData.filter(r => r.codigo_robot === cod);

  document.getElementById('robotDetailEmpty').style.display   = 'none';
  document.getElementById('robotDetailContent').style.display = '';

  document.getElementById('rdCode').textContent = cod;
  document.getElementById('rdName').textContent = nombre;

  /* ── Info cards ── */
  const slots = (robot?.ejecuciones || []).filter(s => s.activo !== false);
  const DAYS_SHORT = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
  const horaHtml = slots.length
    ? slots.map(s => {
        const dias = (s.dias || []).slice().sort((a,b)=>a-b).map(d => DAYS_SHORT[d]).join(' · ');
        const rango = s.hora_fin ? `${s.hora} → ${s.hora_fin}` : s.hora;
        const dur   = s.duracion ? ` <span style="color:var(--muted);font-size:10px;">(${s.duracion})</span>` : '';
        return `<span style="display:block;font-size:12px;">${rango}${dur} <span style="color:var(--muted)">${dias}</span></span>`;
      }).join('')
    : '<span style="color:var(--muted);font-size:12px;">Sin planificación</span>';

  const contactosHtml = (robot?.contactos || []).length
    ? robot.contactos.map(c =>
        `<a class="rd-contact" href="mailto:${c}" title="${c}">`+
        `<i class="bi bi-envelope"></i> ${c}</a>`
      ).join('')
    : '<span style="color:var(--muted);font-size:12px;">Sin contactos registrados</span>';

  const cargaVal = robot?.carga_promedio ?? '';

  document.getElementById('rdMeta').innerHTML = `
    <div class="rd-info-grid">
      <div class="rd-info-item">
        <span class="rd-info-lbl"><i class="bi bi-server"></i> Servidor</span>
        <span class="rd-info-val">${robot?.servidor || '—'}</span>
      </div>
      <div class="rd-info-item">
        <span class="rd-info-lbl"><i class="bi bi-calendar-check"></i> Planificación</span>
        <span class="rd-info-val">${horaHtml}</span>
      </div>
      <div class="rd-info-item">
        <span class="rd-info-lbl"><i class="bi bi-bar-chart-line"></i> Carga promedio
          <span class="rd-info-hint">elementos / ejecución</span>
        </span>
        <div class="rd-carga-wrap" id="rdCargaWrap-${cod}">
          <span class="rd-carga-val" id="rdCargaVal-${cod}">
            ${cargaVal !== '' ? Number(cargaVal).toLocaleString('es') : '<span style="color:var(--muted)">Sin definir</span>'}
          </span>
          <button class="rd-carga-edit-btn" onclick="editCargaPromedio('${cod}')" title="Editar">
            <i class="bi bi-pencil"></i>
          </button>
        </div>
      </div>
      <div class="rd-info-item rd-info-wide">
        <span class="rd-info-lbl"><i class="bi bi-collection"></i> Queue</span>
        <span class="rd-info-val rd-queue">${robot?.queue || '—'}</span>
      </div>
      <div class="rd-info-item rd-info-wide">
        <span class="rd-info-lbl"><i class="bi bi-people"></i> Contactos</span>
        <div class="rd-contacts">${contactosHtml}</div>
      </div>
    </div>`;

  if (!rows.length) {
    document.getElementById('rdStatus').textContent = '';
    document.getElementById('rdStatus').className   = 'badge-estado';
    document.getElementById('robotNoData').style.display  = '';
    document.getElementById('robotHasData').style.display = 'none';
    return;
  }

  const last     = rows[0];
  const total    = rows.length;
  const exitosos = rows.filter(r => r.estado === 'Exitoso').length;
  const tasa     = Math.round(exitosos / total * 100);
  const totProc  = rows.reduce((s, r) => s + r.datos_procesados, 0);
  const totErr   = rows.reduce((s, r) => s + r.errores, 0);

  const stCls = last.estado.toLowerCase().replace(/\s+/g, '-');
  document.getElementById('rdStatus').textContent = last.estado;
  document.getElementById('rdStatus').className   = `badge-estado badge-${stCls}`;

  document.getElementById('rd-total').textContent = total;
  document.getElementById('rd-tasa').textContent  = tasa + '%';
  document.getElementById('rd-proc').textContent  = fmt(totProc);
  document.getElementById('rd-err').textContent   = totErr;

  document.getElementById('robotNoData').style.display  = 'none';
  document.getElementById('robotHasData').style.display = '';

  drawRobotCharts();
  renderRobotTable();
}

function selectRobot(cod) {
  selectRobotCatalog(cod);
}

// ── Carga promedio inline editor ──────────────────────────────────────────

function editCargaPromedio(cod) {
  const wrap = document.getElementById(`rdCargaWrap-${cod}`);
  if (!wrap) return;
  const robot   = State.robots.find(r => r.codigo_robot === cod);
  const current = robot?.carga_promedio ?? '';

  wrap.innerHTML = `
    <input class="rd-carga-input" id="rdCargaInput-${cod}" type="number" min="0"
           value="${current}" placeholder="ej: 1500" />
    <button class="rd-carga-save-btn" onclick="saveCargaPromedio('${cod}')">
      <i class="bi bi-check-lg"></i>
    </button>
    <button class="rd-carga-cancel-btn" onclick="selectRobotCatalog('${cod}')">
      <i class="bi bi-x-lg"></i>
    </button>`;
  document.getElementById(`rdCargaInput-${cod}`)?.focus();
}

function saveCargaPromedio(cod) {
  const input = document.getElementById(`rdCargaInput-${cod}`);
  if (!input) return;
  const val   = input.value.trim();
  const robot = State.robots.find(r => r.codigo_robot === cod);
  if (!robot) return;

  robot.carga_promedio = val !== '' ? Number(val) : null;

  /* Persist — download updated robots.json */
  if (typeof exportRobotsFile === 'function') exportRobotsFile();

  /* Re-render detail to reflect change */
  selectRobotCatalog(cod);
}
