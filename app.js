/* ==========================================================
   Finances · Suivi des comptes
   Données enregistrées dans le navigateur (localStorage).
   Pensez à exporter une sauvegarde de temps en temps (onglet Données).
   ========================================================== */
(() => {
'use strict';

const STORE_KEY = 'finances-suivi-comptes-v1';

/* ---------- Comptes ----------
   liq : green = disponible tout de suite
         orange = bientôt accessible / déblocable facilement
         red = bloqué (long terme)                                  */
const ACCOUNTS = [
  { id: 'livretA',  name: 'Livret A',        sub: 'Épargne disponible', liq: 'green',  color: '#5B8C4A' },
  { id: 'perLbp',   name: 'PER',             sub: 'La Banque Postale',  liq: 'red',    color: '#A86A35' },
  { id: 'peeTommy', name: 'PEE / PER Tommy', sub: 'Amundi · CL',        liq: 'red',    color: '#2C7BC0' },
  { id: 'peeAnais', name: 'PEE Anaïs',       sub: 'Amundi · CASTOR',    liq: 'orange', color: '#D9A23A' },
  { id: 'perAnais', name: 'PER Anaïs',       sub: 'Amundi · CASTOR',    liq: 'red',    color: '#7E5AA0' },
  { id: 'pea',      name: 'PEA',             sub: 'Boursorama',         liq: 'orange', color: '#C2453D' },
  { id: 'btc',      name: 'Bitcoin',         sub: 'BTC',                liq: 'green',  color: '#0E968C' },
];
const LIQ = {
  green:  { label: 'Disponible', long: 'Disponible immédiatement',   color: '#5B8C4A' },
  orange: { label: 'Déblocable', long: 'Bientôt accessible',         color: '#D99A3C' },
  red:    { label: 'Bloqué',     long: 'Bloqué / long terme',        color: '#A8423A' },
};
const NOTE_TYPES = {
  depense: { label: 'Dépense exceptionnelle', short: 'Dépense', sign: -1 },
  prime:   { label: 'Prime reçue',            short: 'Prime',   sign: 1 },
  obs:     { label: 'Observation',            short: 'Note',    sign: 0 },
};

/* ---------- Utilitaires ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const keyOf = (y, m) => `${y}-${pad(m + 1)}`;
const parseKey = k => { const [y, m] = k.split('-').map(Number); return { y, m: m - 1 }; };
const addMonths = (k, d) => { const { y, m } = parseKey(k); const dt = new Date(y, m + d, 1); return keyOf(dt.getFullYear(), dt.getMonth()); };
const today = new Date();
const CUR = keyOf(today.getFullYear(), today.getMonth());
const PREV = addMonths(CUR, -1);
const isEditable = k => k === CUR || k === PREV;

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const monthLabel = k => { const { y, m } = parseKey(k); return cap(new Date(y, m, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })); };
const monthName = k => { const { y, m } = parseKey(k); return cap(new Date(y, m, 1).toLocaleDateString('fr-FR', { month: 'long' })); };
const monthShort = k => { const { y, m } = parseKey(k); return cap(new Date(y, m, 1).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')) + ' ' + String(y).slice(2); };

const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const eur = v => v == null || isNaN(v) ? '—' : nf0.format(Math.round(v)) + ' €';
const eurSigned = v => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf0.format(Math.abs(Math.round(v))) + ' €';
const pct = v => v == null || !isFinite(v) ? '' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf2.format(Math.abs(v * 100)).replace(/(,\d)\d$/, '$1') + ' %';
const trend = v => v == null || Math.abs(v) < 0.5 ? 'flat' : v > 0 ? 'up' : 'down';
const fmtInput = v => v == null || v === '' ? '' : nf2.format(v);

/** Accepte « 12 345,67 », « 12345.67 », « 1200+350 », « 15k »… */
function parseAmount(raw) {
  let s = String(raw ?? '').trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/[\s  €]/g, '').replace(/,/g, '.');
  s = s.replace(/(\d+(?:\.\d+)?)k/g, (_, n) => String(parseFloat(n) * 1000));
  if (!/^[-+]?\d*\.?\d+([-+]\d*\.?\d+)*$/.test(s)) return NaN;
  const parts = s.match(/[-+]?\d*\.?\d+/g) || [];
  return Math.round(parts.reduce((a, b) => a + parseFloat(b), 0) * 100) / 100;
}

/* ---------- Stockage ---------- */
const emptyMonth = () => ({ values: {}, objectives: [], notes: [], plans: [] });
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && s.months) return s;
  } catch (e) { /* ignore */ }
  return { version: 1, months: {} };
}
let state = load();
function save(msg = 'Enregistré') {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); toast(msg); }
  catch (e) { toast('Impossible d’enregistrer sur cet appareil'); }
}
const peek = k => state.months[k] || emptyMonth();
const getMonth = k => {
  if (!state.months[k]) state.months[k] = emptyMonth();
  const m = state.months[k];
  m.values ||= {}; m.objectives ||= []; m.notes ||= []; m.plans ||= [];
  return m;
};
const hasVal = v => v !== null && v !== undefined && v !== '' && !isNaN(v);
const monthHasValues = k => ACCOUNTS.some(a => hasVal(peek(k).values[a.id]));
const monthHasContent = k => { const m = peek(k); return monthHasValues(k) || m.objectives?.length || m.notes?.length || m.plans?.length; };

function earliestKey() {
  const keys = Object.keys(state.months).filter(k => /^\d{4}-\d{2}$/.test(k) && monthHasContent(k)).sort();
  return keys.length && keys[0] < PREV ? keys[0] : PREV;
}
function monthKeys() {
  const out = []; let k = earliestKey();
  while (k <= CUR) { out.push(k); k = addMonths(k, 1); }
  return out;
}

/** Valeurs d'un mois, avec report de la dernière valeur connue si vide */
function resolved(k) {
  const min = earliestKey(), res = {};
  for (const a of ACCOUNTS) {
    const v = peek(k).values[a.id];
    if (hasVal(v)) { res[a.id] = { v: +v, carried: false }; continue; }
    let kk = addMonths(k, -1), found = null;
    while (kk >= min) { const pv = peek(kk).values[a.id]; if (hasVal(pv)) { found = +pv; break; } kk = addMonths(kk, -1); }
    res[a.id] = { v: found, carried: found != null };
  }
  return res;
}
function summary(k) {
  const r = resolved(k);
  const s = { total: 0, green: 0, orange: 0, red: 0, carried: false, any: false, r };
  for (const a of ACCOUNTS) {
    const x = r[a.id];
    if (x.v != null) { s.total += x.v; s[a.liq] += x.v; s.any = true; if (x.carried) s.carried = true; }
  }
  return s;
}

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1400);
}

/* ---------- Icônes ---------- */
const I = {
  chev: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
  lock: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>',
  x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  tick: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/></svg>',
};

/* ==========================================================
   VUE « SUIVI »
   ========================================================== */
const ui = { tab: 'suivi', open: new Set([CUR, PREV]), noteType: {}, hidden: new Set() };

function renderSuivi() {
  const keys = monthKeys().reverse();
  const html = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Suivi mensuel</h1>
        <p class="page-sub">Saisissez les montants du mois — enregistrement automatique.</p>
      </div>
      <div class="legend">
        <span><i class="dot green"></i>Disponible tout de suite</span>
        <span><i class="dot orange"></i>Bientôt accessible</span>
        <span><i class="dot red"></i>Bloqué</span>
      </div>
    </div>
    ${keys.map(renderMonth).join('')}
    <p class="hint" style="text-align:center;margin-top:24px">Seuls le mois en cours et le mois précédent sont modifiables. Les mois plus anciens sont verrouillés.</p>`;
  $('#view').innerHTML = html;
}

function renderMonth(k) {
  const m = peek(k), ed = isEditable(k), open = ui.open.has(k);
  const s = summary(k), prevKey = addMonths(k, -1), ps = summary(prevKey);
  const hasPrev = ps.any && prevKey >= earliestKey();
  const d = hasPrev && s.any ? s.total - ps.total : null;
  const dp = d != null && ps.total ? d / ps.total : null;
  const badge = k === CUR ? '<span class="badge">Mois en cours</span>'
    : k === PREV ? '<span class="badge soft">Mois précédent</span>'
    : `<span class="badge lock">${I.lock} Verrouillé</span>`;
  const objDone = m.objectives.filter(o => o.done).length;

  const rows = ACCOUNTS.map(a => {
    const raw = m.values[a.id], r = s.r[a.id], pr = ps.r[a.id];
    const dv = hasVal(raw) && hasPrev && pr.v != null ? +raw - pr.v : null;
    const valCell = ed
      ? `<input class="num-input" inputmode="decimal" autocomplete="off" data-k="${k}" data-acc="${a.id}" data-fid="v-${k}-${a.id}"
           value="${esc(fmtInput(hasVal(raw) ? +raw : null))}" placeholder="${r.carried ? esc(fmtInput(r.v)) : '0'}" aria-label="${esc(a.name)}">`
      : (hasVal(raw) ? eur(+raw) : r.carried ? `<span class="carried" title="Valeur reportée">${eur(r.v)}</span>` : '—');
    return `<div class="acc-row ${a.liq}">
        <div class="acc-name">${esc(a.name)}<small>${esc(a.sub)}</small></div>
        <div class="acc-val">${valCell}</div>
        <div class="acc-delta delta ${trend(dv)}">${dv == null ? '' : eurSigned(dv)}</div>
      </div>`;
  }).join('');

  const tot = s.total || 0;
  const liqBar = tot > 0 ? `<div class="liq-bar">${['green', 'orange', 'red'].filter(l => s[l] > 0).map(l => `<i style="width:${s[l] / tot * 100}%;background:${LIQ[l].color}"></i>`).join('')}</div>` : '';

  const missing = ed && ACCOUNTS.some(a => !hasVal(m.values[a.id]) && s.r[a.id].carried);

  return `
  <section class="month card ${open ? 'open' : ''} ${ed ? '' : 'locked'}" data-month="${k}">
    <header class="month-head" data-action="toggle" data-k="${k}">
      <div class="month-title"><h2>${monthLabel(k)}</h2>${badge}
        ${m.objectives.length ? `<span class="badge soft">${objDone}/${m.objectives.length} objectif${m.objectives.length > 1 ? 's' : ''}</span>` : ''}
      </div>
      <div class="month-total">
        <div class="val">
          <span class="lbl">Total${s.carried ? ' · avec reports' : ''}</span>
          <strong>${s.any ? eur(s.total) : '—'}</strong>
          <div class="delta ${trend(d)}">${d == null ? '&nbsp;' : `${eurSigned(d)} · ${pct(dp)}`}</div>
        </div>
        <span class="chev">${I.chev}</span>
      </div>
    </header>
    <div class="month-body">
      <div class="acc-table">
        <div class="acc-row acc-head"><div>Compte</div><div>Montant</div><div>Variation</div></div>
        ${rows}
        <div class="acc-foot">
          <div style="flex:1;min-width:220px">
            <div class="liq-split">
              <span><i class="dot green"></i>Disponible <b>${eur(s.green)}</b></span>
              <span><i class="dot orange"></i>Déblocable <b>${eur(s.orange)}</b></span>
              <span><i class="dot red"></i>Bloqué <b>${eur(s.red)}</b></span>
            </div>
            ${liqBar}
          </div>
        </div>
      </div>
      ${ed ? `<div class="tools">
        ${missing ? `<button class="btn" data-action="copyPrev" data-k="${k}">${I.copy} Reprendre les montants manquants</button>` : ''}
        <span class="hint">Astuce : « Entrée » passe au compte suivant · calculs acceptés (ex. 1200+350, 15k).</span>
      </div>` : ''}
      <div class="extras">
        ${renderObjectives(k, m, ed)}
        ${renderNotes(k, m, ed)}
        ${renderPlans(k, m, ed)}
      </div>
    </div>
  </section>`;
}

function renderObjectives(k, m, ed) {
  const done = m.objectives.filter(o => o.done).length;
  const items = m.objectives.map(o => `
    <div class="item obj ${o.done ? 'done' : ''}">
      <button class="check" data-action="toggleObj" data-k="${k}" data-id="${o.id}" ${ed ? '' : 'disabled'} aria-label="Valider">${I.tick}</button>
      <div class="grow">${ed
        ? `<input class="txt" data-edit="objective" data-k="${k}" data-id="${o.id}" value="${esc(o.text)}">`
        : `<span class="static">${esc(o.text)}</span>`}</div>
      ${o.done ? '<span class="star">★ Validé</span>' : ''}
      ${ed ? `<button class="icon-btn" data-action="del" data-list="objectives" data-k="${k}" data-id="${o.id}" aria-label="Supprimer">${I.x}</button>` : ''}
    </div>`).join('');
  return `<div class="block">
    <h3>Objectifs ${m.objectives.length ? `<span class="count">${done}/${m.objectives.length}</span>` : ''}</h3>
    ${items ? `<div class="items">${items}</div>` : `<div class="empty">${ed ? 'Aucun objectif — facultatif.' : 'Aucun objectif.'}</div>`}
    ${ed ? `<form class="add" data-form="objective" data-k="${k}">
      <div class="add-row"><input class="grow" name="text" placeholder="Nouvel objectif…" autocomplete="off"><button class="plus" type="submit" aria-label="Ajouter">+</button></div>
    </form>` : ''}
  </div>`;
}

function renderNotes(k, m, ed) {
  const type = ui.noteType[k] || 'depense';
  const items = m.notes.map(n => {
    const t = NOTE_TYPES[n.type] || NOTE_TYPES.obs;
    const amt = hasVal(n.amount) ? `<span class="amt delta ${t.sign < 0 ? 'down' : t.sign > 0 ? 'up' : 'flat'}">${t.sign < 0 ? '−' : t.sign > 0 ? '+' : ''}${eur(Math.abs(n.amount))}</span>` : '';
    return `<div class="item">
      <span class="pill ${n.type}">${t.short}</span>
      <div class="grow">${ed ? `<input class="txt" data-edit="note" data-k="${k}" data-id="${n.id}" value="${esc(n.text)}">` : `<span class="static">${esc(n.text)}</span>`}</div>
      ${amt}
      ${ed ? `<button class="icon-btn" data-action="del" data-list="notes" data-k="${k}" data-id="${n.id}" aria-label="Supprimer">${I.x}</button>` : ''}
    </div>`;
  }).join('');
  return `<div class="block">
    <h3>Événements &amp; notes</h3>
    ${items ? `<div class="items">${items}</div>` : `<div class="empty">Dépenses exceptionnelles, primes, observations…</div>`}
    ${ed ? `<form class="add" data-form="note" data-k="${k}">
      <div class="seg">${Object.entries(NOTE_TYPES).map(([id, t]) => `<button type="button" class="${type === id ? 'on' : ''}" data-action="noteType" data-k="${k}" data-type="${id}">${t.short}</button>`).join('')}</div>
      <div class="add-row">
        <input class="grow" name="text" placeholder="${type === 'depense' ? 'Ex. réparation voiture' : type === 'prime' ? 'Ex. prime annuelle' : 'Ex. marché en baisse'}" autocomplete="off">
        ${type !== 'obs' ? '<input class="amt-in" name="amount" inputmode="decimal" placeholder="€" autocomplete="off">' : ''}
        <button class="plus" type="submit" aria-label="Ajouter">+</button>
      </div>
    </form>` : ''}
  </div>`;
}

function renderPlans(k, m, ed) {
  const next = addMonths(k, 1);
  const prevPlans = peek(addMonths(k, -1)).plans || [];
  const reminder = prevPlans.length ? `<div class="reminder"><b>Prévu pour ce mois</b>${prevPlans.map(p =>
    `<div><span>${esc(accName(p.account))}${p.text ? ' · ' + esc(p.text) : ''}</span><strong>${hasVal(p.amount) ? eur(p.amount) : ''}</strong></div>`).join('')}</div>` : '';
  const items = m.plans.map(p => `
    <div class="item">
      <div class="grow"><strong>${esc(accName(p.account))}</strong>${p.text ? `<div class="hint">${esc(p.text)}</div>` : ''}</div>
      ${hasVal(p.amount) ? `<span class="amt">${eur(p.amount)}</span>` : ''}
      ${ed ? `<button class="icon-btn" data-action="del" data-list="plans" data-k="${k}" data-id="${p.id}" aria-label="Supprimer">${I.x}</button>` : ''}
    </div>`).join('');
  const total = m.plans.reduce((a, p) => a + (hasVal(p.amount) ? +p.amount : 0), 0);
  return `<div class="block">
    <h3>Placements prévus <span class="count">${monthName(next)}</span></h3>
    ${reminder}
    ${items ? `<div class="items">${items}</div>` : `<div class="empty">${ed ? `Intentions pour ${monthName(next).toLowerCase()} — facultatif.` : 'Aucun placement prévu.'}</div>`}
    ${total > 0 && m.plans.length > 1 ? `<div class="hint" style="text-align:right;margin:-4px 0 8px">Total prévu : <b>${eur(total)}</b></div>` : ''}
    ${ed ? `<form class="add" data-form="plan" data-k="${k}">
      <div class="add-row">
        <select name="account" class="grow">${ACCOUNTS.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}<option value="autre">Autre</option></select>
        <input class="amt-in" name="amount" inputmode="decimal" placeholder="€" autocomplete="off">
      </div>
      <div class="add-row"><input class="grow" name="text" placeholder="Note (facultatif)" autocomplete="off"><button class="plus" type="submit" aria-label="Ajouter">+</button></div>
    </form>` : ''}
  </div>`;
}
const accName = id => (ACCOUNTS.find(a => a.id === id) || { name: id === 'autre' ? 'Autre' : id }).name;

/* ==========================================================
   VUE « GRAPHIQUES »
   ========================================================== */
function seriesKeys() {
  const keys = monthKeys().filter(monthHasValues);
  if (!keys.length) return [];
  const first = keys[0], last = keys[keys.length - 1];
  return monthKeys().filter(k => k >= first && k <= last);
}

function renderGraphs() {
  const keys = seriesKeys();
  if (!keys.length) {
    $('#view').innerHTML = `<div class="page-head"><div><h1 class="page-title">Graphiques</h1>
      <p class="page-sub">Les graphiques apparaîtront dès les premiers montants saisis dans l’onglet Suivi.</p></div></div>`;
    return;
  }
  const sums = keys.map(k => ({ k, ...summary(k) }));
  const last = sums[sums.length - 1], first = sums[0];
  const prev = sums.length > 1 ? sums[sums.length - 2] : null;
  const dM = prev ? last.total - prev.total : null;
  const dAll = sums.length > 1 ? last.total - first.total : null;
  const deltas = sums.slice(1).map((s, i) => ({ k: s.k, d: s.total - sums[i].total }));
  const avg = deltas.length ? deltas.reduce((a, b) => a + b.d, 0) / deltas.length : null;
  const best = deltas.length ? deltas.reduce((a, b) => (b.d > a.d ? b : a)) : null;
  const worst = deltas.length ? deltas.reduce((a, b) => (b.d < a.d ? b : a)) : null;

  // Objectifs, primes, dépenses
  let objT = 0, objD = 0, primes = 0, depenses = 0; const wins = [];
  for (const k of monthKeys()) {
    const m = peek(k);
    for (const o of m.objectives || []) { objT++; if (o.done) { objD++; wins.push({ k, text: o.text }); } }
    for (const n of m.notes || []) {
      if (!hasVal(n.amount)) continue;
      if (n.type === 'prime') primes += +n.amount;
      if (n.type === 'depense') depenses += +n.amount;
    }
  }
  // Compte le plus dynamique
  let dyn = null;
  if (sums.length > 1) {
    for (const a of ACCOUNTS) {
      const v0 = first.r[a.id].v, v1 = last.r[a.id].v;
      if (v1 == null) continue;
      const g = v1 - (v0 || 0);
      if (!dyn || g > dyn.g) dyn = { a, g };
    }
  }
  // Projection fin d'année
  const { m: lm, y: ly } = parseKey(last.k);
  const remaining = 11 - lm > 0 ? 11 - lm : 12;
  const projYear = 11 - lm > 0 ? ly : ly + 1;
  const proj = avg != null ? last.total + avg * remaining : null;

  $('#view').innerHTML = `
    <div class="page-head"><div><h1 class="page-title">Graphiques</h1>
      <p class="page-sub">${monthLabel(first.k)} → ${monthLabel(last.k)} · ${keys.length} mois suivis</p></div></div>

    <div class="kpis">
      <div class="card kpi"><div class="lbl">Patrimoine total</div><div class="big">${eur(last.total)}</div><div class="sub">${monthLabel(last.k)}</div></div>
      <div class="card kpi"><div class="lbl">Sur un mois</div><div class="big delta ${trend(dM)}" style="font-family:var(--serif)">${dM == null ? '—' : eurSigned(dM)}</div><div class="sub">${dM == null ? 'Un seul mois saisi' : pct(prev.total ? dM / prev.total : null) + ' vs ' + monthName(prev.k).toLowerCase()}</div></div>
      <div class="card kpi"><div class="lbl">Depuis le début</div><div class="big delta ${trend(dAll)}" style="font-family:var(--serif)">${dAll == null ? '—' : eurSigned(dAll)}</div><div class="sub">${dAll == null ? '—' : pct(first.total ? dAll / first.total : null) + ' depuis ' + monthShort(first.k)}</div></div>
      <div class="card kpi"><div class="lbl">Disponible tout de suite</div><div class="big">${eur(last.green)}</div><div class="sub"><i class="dot green"></i> ${last.total ? nf0.format(last.green / last.total * 100) : 0} % du total</div></div>
    </div>

    <div class="card chart-card">
      <div class="chart-head"><div><h3>Évolution du patrimoine</h3><p class="desc">Total empilé par disponibilité des fonds</p></div>
        <div class="legend"><span><i class="dot green"></i>Disponible</span><span><i class="dot orange" style="background:${LIQ.orange.color}"></i>Déblocable</span><span><i class="dot red"></i>Bloqué</span></div></div>
      <div class="chart" id="chart-stack"></div>
    </div>

    <div class="card chart-card">
      <div class="chart-head"><div><h3>Évolution par compte</h3><p class="desc">Touchez un compte pour l’afficher ou le masquer</p></div></div>
      <div class="chips" id="acc-chips" style="margin-bottom:10px">${ACCOUNTS.map(a => `<button class="chip ${ui.hidden.has(a.id) ? 'off' : ''}" data-action="chip" data-id="${a.id}"><span class="sw" style="background:${a.color}"></span>${esc(a.name)}</button>`).join('')}</div>
      <div class="chart" id="chart-lines"></div>
    </div>

    <div class="two-col">
      <div class="card chart-card">
        <h3>Variation mensuelle</h3><p class="desc">Gain ou perte du total d’un mois sur l’autre</p>
        <div class="chart" id="chart-bars">${deltas.length ? '' : '<p class="empty">Disponible à partir de deux mois saisis.</p>'}</div>
      </div>
      <div class="card chart-card">
        <h3>Répartition actuelle</h3><p class="desc">${monthLabel(last.k)}</p>
        ${ACCOUNTS.map(a => ({ a, v: last.r[a.id].v || 0 })).sort((x, y) => y.v - x.v).map(({ a, v }) => `
          <div class="alloc-row"><span><i class="dot ${a.liq}"></i> ${esc(a.name)}</span>
            <div class="bar"><i style="width:${last.total ? v / last.total * 100 : 0}%;background:${a.color}"></i></div>
            <span class="v">${eur(v)}</span><span class="p">${last.total ? nf0.format(v / last.total * 100) : 0} %</span></div>`).join('')}
      </div>
    </div>

    <div class="two-col">
      <div class="card chart-card">
        <h3>En bref</h3><p class="desc">Quelques repères</p>
        <div class="insights">
          <div class="insight"><div class="lbl">Progression moyenne</div><div class="v">${avg == null ? '—' : eurSigned(avg)}</div><div class="s">par mois</div></div>
          <div class="insight"><div class="lbl">Projection fin ${projYear}</div><div class="v">${proj == null ? '—' : eur(proj)}</div><div class="s">${proj == null ? 'au rythme moyen' : 'au rythme moyen actuel'}</div></div>
          <div class="insight"><div class="lbl">Meilleur mois</div><div class="v">${best ? eurSigned(best.d) : '—'}</div><div class="s">${best ? monthLabel(best.k) : ''}</div></div>
          <div class="insight"><div class="lbl">Mois le plus difficile</div><div class="v">${worst ? eurSigned(worst.d) : '—'}</div><div class="s">${worst ? monthLabel(worst.k) : ''}</div></div>
          <div class="insight"><div class="lbl">Compte le plus dynamique</div><div class="v">${dyn ? esc(dyn.a.name) : '—'}</div><div class="s">${dyn ? eurSigned(dyn.g) + ' depuis le début' : ''}</div></div>
          <div class="insight"><div class="lbl">Primes / dépenses except.</div><div class="v"><span class="delta up" style="font:inherit">${eurSigned(primes)}</span> <span style="color:var(--muted)">/</span> <span class="delta down" style="font:inherit">${eurSigned(-depenses)}</span></div><div class="s">cumulées</div></div>
        </div>
      </div>
      <div class="card chart-card">
        <h3>Objectifs atteints <span class="hint" style="font-family:var(--sans)">${objT ? `${objD}/${objT} · ${nf0.format(objD / objT * 100)} %` : ''}</span></h3>
        <p class="desc">Les plus récents en premier</p>
        ${wins.length ? `<div class="wins">${wins.reverse().slice(0, 8).map(w => `<div class="win">★ ${esc(w.text)}<small>${monthShort(w.k)}</small></div>`).join('')}</div>` : '<p class="empty">Aucun objectif validé pour l’instant.</p>'}
      </div>
    </div>`;

  drawStack(sums);
  drawLines(sums);
  if (deltas.length) drawBars(deltas);
}

/* ---------- Outils de dessin SVG ---------- */
/** Maximum « rond » pour 4 graduations (ex. 0 · 5 k · 10 k · 15 k · 20 k) */
function niceMax(v) {
  if (v <= 0) return 100;
  const step = v / 4, p = Math.pow(10, Math.floor(Math.log10(step))), n = step / p;
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(c => n <= c + 1e-9)) * p * 4;
}
const kfmt = v => Math.abs(v) >= 1000 ? nf0.format(v / 1000) + ' k' : nf0.format(v);
const tip = $('#tooltip');
function showTip(html, ev) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let x = ev.clientX + 16, y = ev.clientY - r.height / 2;
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 16;
  y = Math.max(8, Math.min(innerHeight - r.height - 8, y));
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
const hideTip = () => { tip.hidden = true; };
const tipRow = (color, label, v) => `<div class="r"><span>${color ? `<i class="dot" style="background:${color}"></i>` : ''}${esc(label)}</span><b>${v}</b></div>`;

function frame(el, { W = 760, H = 280, L = 54, R = 18, T = 14, B = 28, min = 0, max }) {
  const iw = W - L - R, ih = H - T - B;
  const y = v => T + ih - (v - min) / (max - min) * ih;
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const v = min + (max - min) * i / 4;
    grid += `<line class="${v === 0 ? 'axis-line' : 'grid-line'}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>
      <text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${kfmt(v)}</text>`;
  }
  return { W, H, L, R, T, B, iw, ih, y, grid };
}
function xLabels(keys, x, f) {
  const step = Math.ceil(keys.length / Math.max(1, Math.floor(f.iw / 64)));
  const last = keys.length - 1;
  return keys.map((k, i) => {
    const show = i === last || (i % step === 0 && last - i >= Math.max(1, step * 0.6));
    return show ? `<text x="${x(i)}" y="${f.H - 8}" text-anchor="middle">${monthShort(k)}</text>` : '';
  }).join('');
}

function drawStack(sums) {
  const el = $('#chart-stack'), n = sums.length;
  const f = frame(el, { max: niceMax(Math.max(...sums.map(s => s.total)) * 1.08) });
  const x = i => n === 1 ? f.L + f.iw / 2 : f.L + (i / (n - 1)) * f.iw;
  const layers = ['red', 'orange', 'green'];
  let acc = sums.map(() => 0), paths = '';
  for (const l of layers) {
    const lo = acc.slice(), hi = acc.map((a, i) => a + sums[i][l]); acc = hi;
    if (n === 1) {
      const w = 60;
      paths += `<rect x="${x(0) - w / 2}" y="${f.y(hi[0])}" width="${w}" height="${Math.max(0, f.y(lo[0]) - f.y(hi[0]) - 2)}" rx="3" fill="${LIQ[l].color}" opacity=".85"/>`;
    } else {
      const top = hi.map((v, i) => `${x(i)},${f.y(v)}`).join(' ');
      const bot = lo.map((v, i) => `${x(i)},${f.y(v)}`).reverse().join(' ');
      paths += `<polygon points="${top} ${bot}" fill="${LIQ[l].color}" opacity=".22"/>
        <polyline points="${top}" fill="none" stroke="${LIQ[l].color}" stroke-width="2" stroke-linejoin="round" opacity=".9"/>`;
    }
  }
  const total = n > 1 ? `<polyline points="${sums.map((s, i) => `${x(i)},${f.y(s.total)}`).join(' ')}" fill="none" stroke="#3A2C21" stroke-width="2" stroke-linejoin="round" stroke-dasharray="1 0"/>` : '';
  const lblY = f.y(Math.max(sums[n - 1].total, n > 1 ? sums[n - 2].total : 0)) - 12;
  const lastLbl = `<text x="${x(n - 1)}" y="${lblY}" text-anchor="${n === 1 ? 'middle' : 'end'}" style="fill:#3A2C21;font-weight:700;font-size:12px">${eur(sums[n - 1].total)}</text>`;
  const hits = sums.map((s, i) => {
    const w = n === 1 ? f.iw : f.iw / (n - 1);
    return `<rect class="hit" data-i="${i}" x="${x(i) - w / 2}" y="${f.T}" width="${w}" height="${f.ih}" fill="transparent"/>`;
  }).join('');
  el.innerHTML = `<svg viewBox="0 0 ${f.W} ${f.H}" role="img" aria-label="Évolution du patrimoine">${f.grid}${paths}${total}
    <line id="xh-stack" class="axis-line" y1="${f.T}" y2="${f.T + f.ih}" x1="0" x2="0" style="opacity:0"/>
    <circle id="dot-stack" r="5" fill="#3A2C21" stroke="#FBF7F1" stroke-width="2" style="opacity:0"/>
    ${lastLbl}${xLabels(sums.map(s => s.k), x, f)}${hits}</svg>`;
  const xh = $('#xh-stack', el), dot = $('#dot-stack', el);
  el.querySelectorAll('.hit').forEach(h => {
    h.addEventListener('mousemove', ev => {
      const i = +h.dataset.i, s = sums[i];
      xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.style.opacity = 1;
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', f.y(s.total)); dot.style.opacity = 1;
      const p = i > 0 ? sums[i - 1] : null;
      showTip(`<div class="t">${monthLabel(s.k)}</div>
        ${tipRow(LIQ.green.color, 'Disponible', eur(s.green))}${tipRow(LIQ.orange.color, 'Déblocable', eur(s.orange))}${tipRow(LIQ.red.color, 'Bloqué', eur(s.red))}
        <div class="sep"></div>${tipRow('', 'Total', eur(s.total))}${p ? tipRow('', 'Variation', eurSigned(s.total - p.total)) : ''}`, ev);
    });
    h.addEventListener('mouseleave', () => { hideTip(); xh.style.opacity = 0; dot.style.opacity = 0; });
  });
}

function drawLines(sums) {
  const el = $('#chart-lines'), n = sums.length;
  const shown = ACCOUNTS.filter(a => !ui.hidden.has(a.id));
  const vals = shown.flatMap(a => sums.map(s => s.r[a.id].v || 0));
  const f = frame(el, { H: 260, max: niceMax(Math.max(1, ...vals) * 1.08) });
  const x = i => n === 1 ? f.L + f.iw / 2 : f.L + (i / (n - 1)) * f.iw;
  let lines = '';
  for (const a of shown) {
    const pts = sums.map((s, i) => s.r[a.id].v == null ? null : [x(i), f.y(s.r[a.id].v)]).filter(Boolean);
    if (!pts.length) continue;
    if (pts.length > 1) lines += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${a.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const lp = pts[pts.length - 1];
    lines += `<circle cx="${lp[0]}" cy="${lp[1]}" r="4" fill="${a.color}" stroke="#FBF7F1" stroke-width="2"/>`;
  }
  const hits = sums.map((s, i) => {
    const w = n === 1 ? f.iw : f.iw / (n - 1);
    return `<rect class="hit" data-i="${i}" x="${x(i) - w / 2}" y="${f.T}" width="${w}" height="${f.ih}" fill="transparent"/>`;
  }).join('');
  el.innerHTML = `<svg viewBox="0 0 ${f.W} ${f.H}" role="img" aria-label="Évolution par compte">${f.grid}${lines}
    <line id="xh-lines" class="axis-line" y1="${f.T}" y2="${f.T + f.ih}" style="opacity:0"/>
    ${xLabels(sums.map(s => s.k), x, f)}${hits}</svg>`;
  const xh = $('#xh-lines', el);
  el.querySelectorAll('.hit').forEach(h => {
    h.addEventListener('mousemove', ev => {
      const i = +h.dataset.i, s = sums[i];
      xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.style.opacity = 1;
      const rows = shown.map(a => ({ a, v: s.r[a.id].v })).filter(o => o.v != null).sort((p, q) => q.v - p.v)
        .map(({ a, v }) => tipRow(a.color, a.name, eur(v))).join('');
      showTip(`<div class="t">${monthLabel(s.k)}</div>${rows || 'Aucune valeur'}`, ev);
    });
    h.addEventListener('mouseleave', () => { hideTip(); xh.style.opacity = 0; });
  });
}

function drawBars(deltas) {
  const el = $('#chart-bars'), n = deltas.length;
  const ext = Math.max(1, ...deltas.map(d => Math.abs(d.d)));
  const hasNeg = deltas.some(d => d.d < 0), hasPos = deltas.some(d => d.d > 0);
  const max = hasPos ? niceMax(ext * 1.1) : 0, min = hasNeg ? -niceMax(ext * 1.1) : 0;
  const f = frame(el, { W: 420, H: 240, L: 50, max: max || niceMax(ext) * 0.25, min });
  const bw = Math.min(34, f.iw / n * 0.62);
  const x = i => f.L + (i + 0.5) * (f.iw / n);
  const bars = deltas.map((d, i) => {
    const y0 = f.y(0), y1 = f.y(d.d), h = Math.max(1, Math.abs(y1 - y0));
    const col = d.d >= 0 ? '#5B8C4A' : '#A8423A';
    return `<rect class="bar" data-i="${i}" x="${x(i) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${h}" rx="4" fill="${col}" opacity=".85"/>`;
  }).join('');
  const hits = deltas.map((d, i) => `<rect class="hit" data-i="${i}" x="${x(i) - f.iw / n / 2}" y="${f.T}" width="${f.iw / n}" height="${f.ih}" fill="transparent"/>`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${f.W} ${f.H}" role="img" aria-label="Variation mensuelle">${f.grid}
    <line class="axis-line" x1="${f.L}" x2="${f.W - f.R}" y1="${f.y(0)}" y2="${f.y(0)}"/>${bars}${xLabels(deltas.map(d => d.k), x, f)}${hits}</svg>`;
  el.querySelectorAll('.hit').forEach(h => {
    const b = el.querySelector(`.bar[data-i="${h.dataset.i}"]`);
    h.addEventListener('mousemove', ev => { const d = deltas[+h.dataset.i]; b.setAttribute('opacity', 1); showTip(`<div class="t">${monthLabel(d.k)}</div>${tipRow('', 'Variation', eurSigned(d.d))}`, ev); });
    h.addEventListener('mouseleave', () => { b.setAttribute('opacity', .85); hideTip(); });
  });
}

/* ==========================================================
   VUE « DONNÉES »
   ========================================================== */
function renderData() {
  const keys = monthKeys().filter(monthHasValues).reverse();
  $('#view').innerHTML = `
    <div class="page-head"><div><h1 class="page-title">Données</h1>
      <p class="page-sub">Vos données restent dans ce navigateur, sur cet appareil.</p></div></div>
    <div class="card data-card">
      <h3>Sauvegarde</h3>
      <p>Exportez régulièrement un fichier de sauvegarde. Il permet aussi de retrouver vos données sur un autre appareil (téléphone, autre ordinateur) via « Importer ».</p>
      <div class="tools">
        <button class="btn primary" data-action="export">Exporter (.json)</button>
        <label class="btn">Importer un fichier<input type="file" accept="application/json,.json" id="import-file" hidden></label>
        <button class="btn" data-action="csv">Exporter le tableau (.csv)</button>
      </div>
    </div>
    <div class="card data-card">
      <h3>Tableau récapitulatif</h3>
      ${keys.length ? `<div class="scroll-x"><table class="data-table"><thead><tr><th>Mois</th>${ACCOUNTS.map(a => `<th>${esc(a.name)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        ${keys.map(k => { const s = summary(k); return `<tr><td>${monthLabel(k)}</td>${ACCOUNTS.map(a => `<td>${s.r[a.id].v == null ? '—' : eur(s.r[a.id].v)}</td>`).join('')}<td><b>${eur(s.total)}</b></td></tr>`; }).join('')}
      </tbody></table></div>` : '<p class="empty">Aucune donnée pour l’instant.</p>'}
    </div>
    <div class="card data-card">
      <h3>Réinitialiser</h3>
      <p>Efface toutes les données de ce navigateur. Exportez une sauvegarde avant.</p>
      <button class="btn danger" data-action="reset">Tout effacer</button>
    </div>`;
  $('#import-file').addEventListener('change', importFile);
}

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function importFile(ev) {
  const file = ev.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || typeof data.months !== 'object') throw new Error();
      if (!confirm('Remplacer les données actuelles par celles du fichier ?')) return;
      state = { version: 1, months: data.months };
      save('Données importées'); render();
    } catch (e) { toast('Fichier invalide'); }
  };
  reader.readAsText(file);
}

/* ==========================================================
   ÉVÉNEMENTS
   ========================================================== */
function render() {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === ui.tab));
  hideTip();
  if (ui.tab === 'suivi') renderSuivi();
  else if (ui.tab === 'graphs') renderGraphs();
  else renderData();
}

/** Re-rendu en conservant le focus et la position de saisie */
function rerenderKeepFocus() {
  const a = document.activeElement;
  const fid = a?.dataset?.fid, sel = fid ? [a.selectionStart, a.selectionEnd] : null;
  const y = scrollY;
  render();
  scrollTo(0, y);
  if (fid) {
    const el = document.querySelector(`[data-fid="${fid}"]`);
    if (el) { el.focus(); try { el.setSelectionRange(...sel); } catch (e) { el.select?.(); } }
  }
}

document.querySelector('.tabs').addEventListener('click', e => {
  const t = e.target.closest('.tab'); if (!t) return;
  ui.tab = t.dataset.tab; render(); scrollTo({ top: 0 });
});

const view = $('#view');

view.addEventListener('click', e => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const { action, k, id } = el.dataset;
  switch (action) {
    case 'toggle':
      if (e.target.closest('input,button:not(.chev)')) return;
      ui.open.has(k) ? ui.open.delete(k) : ui.open.add(k);
      el.closest('.month').classList.toggle('open');
      break;
    case 'toggleObj': {
      if (!isEditable(k)) return;
      const o = getMonth(k).objectives.find(o => o.id === id);
      if (o) { o.done = !o.done; save(o.done ? 'Objectif validé ★' : 'Objectif rouvert'); rerenderKeepFocus(); }
      break;
    }
    case 'del': {
      if (!isEditable(k)) return;
      const list = getMonth(k)[el.dataset.list];
      const i = list.findIndex(x => x.id === id);
      if (i >= 0) { list.splice(i, 1); save('Supprimé'); rerenderKeepFocus(); }
      break;
    }
    case 'noteType':
      ui.noteType[k] = el.dataset.type; rerenderKeepFocus();
      setTimeout(() => document.querySelector(`form[data-form="note"][data-k="${k}"] input[name="text"]`)?.focus(), 0);
      break;
    case 'copyPrev': {
      if (!isEditable(k)) return;
      const m = getMonth(k), r = resolved(k);
      for (const a of ACCOUNTS) if (!hasVal(m.values[a.id]) && r[a.id].v != null) m.values[a.id] = r[a.id].v;
      save('Montants repris'); rerenderKeepFocus();
      break;
    }
    case 'chip':
      ui.hidden.has(id) ? ui.hidden.delete(id) : ui.hidden.add(id);
      if (ui.hidden.size === ACCOUNTS.length) ui.hidden.delete(id);
      el.classList.toggle('off', ui.hidden.has(id));
      drawLines(seriesKeys().map(k => ({ k, ...summary(k) })));
      break;
    case 'export':
      download(`finances-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 2), 'application/json');
      break;
    case 'csv': {
      const keys = monthKeys().filter(monthHasValues);
      const rows = [['Mois', ...ACCOUNTS.map(a => a.name), 'Total']];
      for (const k of keys) { const s = summary(k); rows.push([k, ...ACCOUNTS.map(a => s.r[a.id].v ?? ''), s.total]); }
      download('finances-tableau.csv', '﻿' + rows.map(r => r.map(c => `"${String(c).replace('.', ',')}"`).join(';')).join('\n'), 'text/csv');
      break;
    }
    case 'reset':
      if (confirm('Effacer toutes les données ? Cette action est définitive.')) { state = { version: 1, months: {} }; save('Données effacées'); render(); }
      break;
  }
});

// Saisie des montants
view.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('.num-input')) {
    const { k, acc } = t.dataset; if (!isEditable(k)) return;
    const v = parseAmount(t.value);
    if (Number.isNaN(v)) { toast('Montant non reconnu'); t.focus(); return; }
    const m = getMonth(k);
    if (v == null) delete m.values[acc]; else m.values[acc] = v;
    save();
    setTimeout(rerenderKeepFocus, 0);
  } else if (t.matches('[data-edit]')) {
    const { k, id } = t.dataset; if (!isEditable(k)) return;
    const list = getMonth(k)[t.dataset.edit === 'objective' ? 'objectives' : 'notes'];
    const it = list.find(x => x.id === id);
    if (it) { const val = t.value.trim(); if (val) { it.text = val; save(); } else t.value = it.text; }
  }
});

view.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === 'Enter' && t.matches('.num-input')) {
    e.preventDefault();
    const inputs = [...t.closest('.acc-table').querySelectorAll('.num-input')];
    const next = inputs[inputs.indexOf(t) + 1];
    if (next) { next.focus(); next.select(); } else t.blur();
  } else if (e.key === 'Enter' && t.matches('[data-edit]')) { e.preventDefault(); t.blur(); }
  else if (e.key === 'Escape' && t.matches('input')) t.blur();
});
view.addEventListener('focusin', e => { if (e.target.matches('.num-input')) setTimeout(() => e.target.select(), 0); });

// Formulaires d'ajout
view.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, k = f.dataset.k; if (!isEditable(k)) return;
  const fd = new FormData(f), m = getMonth(k);
  const text = (fd.get('text') || '').toString().trim();
  const amount = fd.get('amount') != null && String(fd.get('amount')).trim() ? parseAmount(fd.get('amount')) : null;
  if (Number.isNaN(amount)) { toast('Montant non reconnu'); return; }
  const kind = f.dataset.form;
  if (kind === 'objective') {
    if (!text) return f.text.focus();
    m.objectives.push({ id: uid(), text, done: false });
  } else if (kind === 'note') {
    const type = ui.noteType[k] || 'depense';
    if (!text && amount == null) return f.text.focus();
    m.notes.push({ id: uid(), type, text: text || NOTE_TYPES[type].label, amount: type === 'obs' ? null : amount });
  } else if (kind === 'plan') {
    const account = fd.get('account');
    if (amount == null && !text) { f.amount.focus(); return; }
    m.plans.push({ id: uid(), account, amount, text });
  }
  save('Ajouté');
  render();
  // Remettre le curseur dans le même formulaire pour enchaîner
  const nf = document.querySelector(`form[data-form="${kind}"][data-k="${k}"]`);
  (kind === 'plan' ? nf?.amount : nf?.text)?.focus();
});

// Mise à jour automatique au changement de mois (application laissée ouverte)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const d = new Date();
    if (keyOf(d.getFullYear(), d.getMonth()) !== CUR) location.reload();
  }
});
window.addEventListener('scroll', hideTip, { passive: true });

render();
})();
