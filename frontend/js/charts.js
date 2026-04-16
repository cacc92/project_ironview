/* ══════════════════════════════════════════
   charts.js — Chart rendering (Chart.js)
   Depends on: state.js
   ══════════════════════════════════════════ */

const C = {
  blue:   '#4f6ef7',
  green:  '#22c55e',
  yellow: '#f59e0b',
  red:    '#ef4444',
  purple: '#a855f7',
  cyan:   '#06b6d4',
  pink:   '#ec4899',
  grid:   'rgba(42,47,69,0.8)',
  text:   '#64748b',
  robotColors: ['#4f6ef7','#22c55e','#f59e0b','#ef4444','#a855f7','#06b6d4','#ec4899','#f97316'],
};

const baseOpts = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { labels: { color: C.text, font: { size: 11, family: 'Inter' } } },
  },
  scales: {
    x: { grid: { color: C.grid }, ticks: { color: C.text, font: { size: 11 } } },
    y: { grid: { color: C.grid }, ticks: { color: C.text, font: { size: 11 } } },
  },
};

function destroyChart(c) {
  if (c) c.destroy();
}

/* Dashboard charts — ejecuciones, estado global, proc vs comp, errores */
function drawCharts() {
  const { allData, charts } = State;

  const byDate = {};
  allData.forEach(r => {
    const d = r.fecha.split('T')[0];
    if (!byDate[d]) byDate[d] = { Exitoso: 0, Fallido: 0, Parcial: 0 };
    byDate[d][r.estado] = (byDate[d][r.estado] || 0) + 1;
  });
  const dates = Object.keys(byDate).sort();

  destroyChart(charts.ejec);
  charts.ejec = new Chart(document.getElementById('chartEjecuciones'), {
    type: 'bar',
    data: {
      labels: dates.map(d => new Date(d + 'T12:00:00').toLocaleDateString('es', { day: '2-digit', month: 'short' })),
      datasets: [
        { label: 'Exitoso', data: dates.map(d => byDate[d].Exitoso || 0), backgroundColor: C.green + 'cc', borderRadius: 4 },
        { label: 'Parcial', data: dates.map(d => byDate[d].Parcial || 0), backgroundColor: C.yellow + 'cc', borderRadius: 4 },
        { label: 'Fallido', data: dates.map(d => byDate[d].Fallido || 0), backgroundColor: C.red + 'cc', borderRadius: 4 },
      ],
    },
    options: {
      ...baseOpts,
      scales: { ...baseOpts.scales, x: { ...baseOpts.scales.x }, y: { ...baseOpts.scales.y, stacked: true } },
    },
  });

  const exitosos  = allData.filter(r => r.estado === 'Exitoso').length;
  const parciales = allData.filter(r => r.estado === 'Parcial').length;
  const fallidos  = allData.filter(r => r.estado === 'Fallido').length;

  destroyChart(charts.est);
  charts.est = new Chart(document.getElementById('chartEstado'), {
    type: 'doughnut',
    data: {
      labels: ['Exitoso', 'Parcial', 'Fallido'],
      datasets: [{
        data: [exitosos, parciales, fallidos],
        backgroundColor: [C.green + 'cc', C.yellow + 'cc', C.red + 'cc'],
        borderColor: '#1a1d27',
        borderWidth: 3,
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: { legend: { position: 'bottom', labels: { color: C.text, font: { size: 11, family: 'Inter' }, padding: 12 } } },
    },
  });

  const robots      = [...new Set(allData.map(r => r.codigo_robot))];
  const robotNames  = robots.map(cod => allData.find(r => r.codigo_robot === cod).nombre.replace('Robot ', ''));
  const procByRobot = robots.map(cod => allData.filter(r => r.codigo_robot === cod).reduce((s, r) => s + r.datos_procesados, 0));
  const compByRobot = robots.map(cod => allData.filter(r => r.codigo_robot === cod).reduce((s, r) => s + r.completados, 0));
  const errByRobot  = robots.map(cod => allData.filter(r => r.codigo_robot === cod).reduce((s, r) => s + r.errores, 0));

  destroyChart(charts.pvC);
  charts.pvC = new Chart(document.getElementById('chartProcVsComp'), {
    type: 'bar',
    data: {
      labels: robotNames,
      datasets: [
        { label: 'Procesados',  data: procByRobot, backgroundColor: C.blue + '99', borderRadius: 4 },
        { label: 'Completados', data: compByRobot, backgroundColor: C.green + '99', borderRadius: 4 },
      ],
    },
    options: baseOpts,
  });

  destroyChart(charts.err);
  charts.err = new Chart(document.getElementById('chartErrores'), {
    type: 'bar',
    data: {
      labels: robotNames,
      datasets: [{
        label: 'Errores',
        data: errByRobot,
        backgroundColor: C.robotColors.map(c => c + 'aa'),
        borderRadius: 6,
      }],
    },
    options: { ...baseOpts, indexAxis: 'y', plugins: { legend: { display: false } } },
  });
}

/* Robot detail charts — timeline line + status donut */
function drawRobotCharts() {
  const { allData, selectedRobot, charts } = State;

  const rows = allData
    .filter(r => r.codigo_robot === selectedRobot)
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

  const labels = rows.map(r => new Date(r.fecha).toLocaleDateString('es', { day: '2-digit', month: 'short' }));

  destroyChart(charts.robHist);
  charts.robHist = new Chart(document.getElementById('chartRobotHist'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Procesados',  data: rows.map(r => r.datos_procesados), borderColor: C.blue,  backgroundColor: C.blue  + '22', tension: 0.3, fill: true, pointRadius: 5 },
        { label: 'Completados', data: rows.map(r => r.completados),      borderColor: C.green, backgroundColor: C.green + '22', tension: 0.3, fill: true, pointRadius: 5 },
        { label: 'Errores',     data: rows.map(r => r.errores),          borderColor: C.red,   backgroundColor: C.red   + '22', tension: 0.3, fill: true, pointRadius: 5 },
      ],
    },
    options: baseOpts,
  });

  const e = rows.filter(r => r.estado === 'Exitoso').length;
  const p = rows.filter(r => r.estado === 'Parcial').length;
  const f = rows.filter(r => r.estado === 'Fallido').length;

  destroyChart(charts.robPie);
  charts.robPie = new Chart(document.getElementById('chartRobotPie'), {
    type: 'doughnut',
    data: {
      labels: ['Exitoso', 'Parcial', 'Fallido'],
      datasets: [{
        data: [e, p, f],
        backgroundColor: [C.green + 'cc', C.yellow + 'cc', C.red + 'cc'],
        borderColor: '#1a1d27',
        borderWidth: 3,
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: { legend: { position: 'bottom', labels: { color: C.text, font: { size: 11, family: 'Inter' }, padding: 12 } } },
    },
  });
}
