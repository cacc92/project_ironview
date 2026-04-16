/* ══════════════════════════════════════════
   table.js — Table building, sorting, filtering
   Depends on: state.js
   ══════════════════════════════════════════ */

function fmt(n) {
  return n.toLocaleString('es');
}

/* Build HTML for a data table */
function buildTableHTML(rows) {
  if (!rows.length) {
    return `<div class="empty-state"><i class="bi bi-inbox"></i><p>No hay datos para mostrar</p></div>`;
  }

  const { sortCol, sortDir } = State;

  const th = (col, lbl) => {
    const active = sortCol === col ? ' sorted' : '';
    const icon   = sortCol === col ? (sortDir === 'asc' ? '▲' : '▼') : '⇅';
    return `<th onclick="sortBy('${col}')" class="${active}">${lbl} <span class="sort-icon">${icon}</span></th>`;
  };

  const trs = rows.map(r => {
    const tasaComp = r.datos_procesados ? Math.round(r.completados / r.datos_procesados * 100) : 0;
    const fecha    = new Date(r.fecha).toLocaleString('es', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });

    /* Warning: datos_procesados = 0 and robot has carga_promedio defined */
    const robot       = State.robots.find(rb => rb.codigo_robot === r.codigo_robot);
    const showWarning = r.datos_procesados === 0 && robot?.carga_promedio > 0;
    const procCell    = showWarning
      ? `<span class="carga-warning" title="Se esperaban ~${Number(robot.carga_promedio).toLocaleString('es')} elementos">
           <i class="bi bi-exclamation-triangle-fill"></i> 0 — puede existir algún error
         </span>`
      : fmt(r.datos_procesados);

    return `<tr ${showWarning ? 'class="row-warning"' : ''}>
      <td><span class="code-chip">${r.codigo_robot}</span></td>
      <td>${r.nombre}</td>
      <td style="color:var(--muted);font-size:12px;">${fecha}</td>
      <td><span class="badge-estado badge-${r.estado.toLowerCase()}">${r.estado}</span></td>
      <td class="num">${procCell}</td>
      <td class="num">${fmt(r.completados)} <span style="color:var(--muted);font-size:11px;">(${tasaComp}%)</span></td>
      <td class="num ${r.errores > 0 ? 'error-num' : ''}">${r.errores}</td>
    </tr>`;
  }).join('');

  return `<table class="rpa-table">
    <thead><tr>
      ${th('codigo_robot', 'Código')}
      ${th('nombre', 'Robot')}
      ${th('fecha', 'Fecha')}
      ${th('estado', 'Estado')}
      ${th('datos_procesados', 'Procesados')}
      ${th('completados', 'Completados')}
      ${th('errores', 'Errores')}
    </tr></thead>
    <tbody>${trs}</tbody>
  </table>`;
}

/* Sort column toggle */
function sortBy(col) {
  if (State.sortCol === col) {
    State.sortDir = State.sortDir === 'asc' ? 'desc' : 'asc';
  } else {
    State.sortCol = col;
    State.sortDir = 'desc';
  }
  renderTable();
}

/* Estado filter chip */
function setEstadoFilter(el, val) {
  State.estadoFil = val;
  document.querySelectorAll('#estadoFilter .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderTable();
}

/* Render historial table with active filters */
function renderTable() {
  let rows = [...State.allData];
  const q  = (document.getElementById('searchInput')?.value || '').toLowerCase();

  if (State.estadoFil !== 'todos') {
    rows = rows.filter(r => r.estado === State.estadoFil);
  }
  if (q) {
    rows = rows.filter(r =>
      r.nombre.toLowerCase().includes(q) ||
      r.codigo_robot.toLowerCase().includes(q)
    );
  }

  rows.sort((a, b) => {
    let va = a[State.sortCol];
    let vb = b[State.sortCol];
    if (State.sortCol === 'fecha') { va = new Date(va); vb = new Date(vb); }
    if (va < vb) return State.sortDir === 'asc' ? -1 : 1;
    if (va > vb) return State.sortDir === 'asc' ?  1 : -1;
    return 0;
  });

  document.getElementById('mainTable').innerHTML = buildTableHTML(rows);
}

/* Render robot detail table */
function renderRobotTable() {
  const rows = State.allData
    .filter(r => r.codigo_robot === State.selectedRobot)
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  document.getElementById('robotDetailTable').innerHTML = buildTableHTML(rows);
}
