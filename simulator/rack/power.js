/* The simulated battery backup (UPS) in the server cabinet: what it reports, how long it lasts, and its history.
   The building owns the battery itself. It passes its readings in, and this file never changes them.
     network().ups = {installed, mains, wh, capacity, base, loads: {'DC-01': watts}, log}
   `base` is the load that is always there, and `log` is the history made by record(). */
(() => {
  'use strict';
  const node = typeof module === 'object' && module.exports, G = node ? require('./gateway.js') : window.PrempehGateway;
  const LOW = 20, LOG_SIZE = 200, LEVELS = Object.freeze(['Info', 'Warning', 'Critical']), START = Object.freeze({warn: 15});
  const amount = (v, max = Infinity) => Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;

  /* ---------- readings ---------- */
  /** What the UPS shows now. `machines` is network().machines, where false means off. Returns null when the building has no UPS readings. */
  function status(ups, machines = {}) {
    if (!ups) return null; const installed = ups.installed === true, mains = ups.mains !== false, capacity = amount(ups.capacity) || 1, wh = amount(ups.wh, capacity), supply = mains || installed && wh > 0, loads = Object.entries(ups.loads ?? {}).map(([id, w]) => ({id, watts: amount(w), on: supply && machines?.[id] !== false})), base = amount(ups.base);
    const load = supply ? base + loads.filter(l => l.on).reduce((a, l) => a + l.watts, 0) : 0; return {installed, mains, supply, source: mains ? 'Utility' : supply ? 'Battery' : 'None', wh, capacity, percent: installed ? Math.floor(100 * wh / capacity) : null, base, loads, load, minutes: installed && load ? Math.floor(60 * wh / load) : null};
  }
  /** Minutes the battery would last with only these machines running. */
  const estimate = (s, ids) => { const w = s.base + s.loads.filter(l => ids.includes(l.id)).reduce((a, l) => a + l.watts, 0); return {watts: w, minutes: s.installed && w ? Math.floor(60 * s.wh / w) : 0, full: w ? Math.floor(60 * s.capacity / w) : 0}; };

  /* ---------- history ---------- */
  /** Compare two readings and add what happened between them. `minute` is the simulation's own clock. Returns the same log when nothing changed. */
  function record(log, before, after, minute) {
    if (!before || !after) return log; const add = [], put = (kind, level, text) => add.push({minute: amount(minute), kind, level, text, percent: after.percent});
    if (after.installed !== before.installed) put(after.installed ? 'installed' : 'removed', 'Info', after.installed ? 'UPS installed' : 'UPS removed');
    if (before.mains && !after.mains) put('lost', after.supply ? 'Warning' : 'Critical', after.supply ? `Utility power lost. Running on battery at ${after.load} W` : 'Utility power lost with no battery to take over');
    if (!after.mains && after.installed && before.percent > LOW && after.percent <= LOW && after.supply) put('low', 'Warning', `Battery low, about ${after.minutes} minutes left`);
    if (!before.mains && before.supply && !after.supply) put('empty', 'Critical', 'Battery empty. The server cabinet lost power');
    for (const l of after.loads) { const was = before.loads.find(x => x.id === l.id)?.on ?? l.on; if (was && !l.on) put('off', after.supply ? 'Info' : 'Critical', after.supply ? `${l.id} stopped` : `${l.id} lost power`); if (!was && l.on) put('on', 'Info', `${l.id} started`); }
    if (!before.mains && after.mains) put('restored', 'Info', before.supply ? 'Utility power restored' : 'Utility power restored. Servers must be started by hand');
    if (after.installed && before.installed && before.percent < 100 && after.percent === 100) put('full', 'Info', 'Battery fully charged');
    return add.length ? [...cleanLog(log), ...add].slice(-LOG_SIZE) : log;
  }
  /** Keep only the entries of a saved log that make sense. */
  const cleanLog = log => (Array.isArray(log) ? log : []).filter(e => e && Number.isFinite(e.minute) && typeof e.text === 'string' && typeof e.kind === 'string' && LEVELS.includes(e.level)).slice(-LOG_SIZE);
  /** Pair each power loss with its return: {start, end, minutes, lowest, held}. `end` is null while the outage lasts. */
  function outages(log) {
    const out = []; let now = null; for (const e of cleanLog(log)) { if (e.kind === 'lost') { now = {start: e.minute, end: null, minutes: null, lowest: e.percent, held: e.level !== 'Critical'}; out.push(now); } if (!now) continue; if (Number.isFinite(e.percent)) now.lowest = Math.min(now.lowest ?? 100, e.percent); if (e.kind === 'empty') now.held = false; if (e.kind === 'restored') { now.end = e.minute; now.minutes = e.minute - now.start; now = null; } } return out;
  }

  /* ---------- monitoring ---------- */
  const settings = sys => Number.isInteger(sys.power?.warn) && sys.power.warn >= 1 && sys.power.warn <= 120 ? sys.power : START;
  const setWarning = (sys, minutes) => { if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new G.SystemError('bad-setting', 'Type a number of minutes from 1 to 120.'); return {...sys, power: {warn: minutes}}; };
  function checks(sys, s) {
    if (!s || !s.installed && s.mains) return []; const out = [], put = (id, check, state, detail) => out.push({id: `ups-${id}`, system: 'UPS', check, state, detail, acknowledged: state !== 'OK' && sys.acks[`ups-${id}`] === state}), {warn} = settings(sys), short = !s.mains && s.minutes !== null && s.minutes <= warn;
    put('input', 'Utility power', s.mains ? 'OK' : s.supply ? 'Warning' : 'Critical', s.mains ? 'Present' : s.supply ? 'Lost. Running on battery' : 'Lost. The server cabinet has no power');
    if (s.installed) put('battery', 'Battery', !s.wh || short ? 'Critical' : s.percent < 50 || !s.mains ? 'Warning' : 'OK', !s.wh ? 'Empty' : `${s.percent}% charged, about ${s.minutes ?? 0} minutes at this load`); return out;
  }

  const api = Object.freeze({LOW, LEVELS, status, estimate, record, cleanLog, outages, settings, setWarning, checks});
  if (node) module.exports = api; else window.PrempehPower = api;
})();
