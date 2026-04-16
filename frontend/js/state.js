/* ══════════════════════════════════════════
   state.js — Shared application state
   ══════════════════════════════════════════ */

const State = {
  robots:        [],   // master list from robots.json  [{ codigo_robot, nombre }]
  allData:       [],   // execution records from executions.json
  sortCol:       'fecha',
  sortDir:       'desc',
  estadoFil:     'todos',
  selectedRobot: null,

  charts: {
    ejec:    null,
    est:     null,
    pvC:     null,
    err:     null,
    robHist: null,
    robPie:  null,
  },

  /* Helper: get robot name by code (falls back to code itself) */
  robotName(cod) {
    const r = this.robots.find(r => r.codigo_robot === cod);
    return r ? r.nombre : cod;
  },

  /* Helper: unified robot list (catalog + any extra codes from executions) */
  allRobots() {
    const fromCatalog = this.robots.map(r => r.codigo_robot);
    const fromData    = [...new Set(this.allData.map(r => r.codigo_robot))];
    const extra       = fromData.filter(c => !fromCatalog.includes(c));
    return [
      ...this.robots,
      ...extra.map(c => ({ codigo_robot: c, nombre: c })),
    ];
  },
};
