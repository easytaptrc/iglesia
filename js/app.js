/* App Iglesia — ofrendas, gastos, reportes y metas
   Datos en Firebase (Firestore) y acceso solo para el administrador. */
(function () {
  'use strict';

  const CFG = window.APP_CONFIG;
  const DEMO = new URLSearchParams(location.search).has('demo');

  // =====================================================================
  //  Utilidades
  // =====================================================================
  const $ = (s, el = document) => el.querySelector(s);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const today = () => iso(new Date());
  const sundayOf = s => { const d = parseD(s); return iso(addDays(d, -d.getDay())); };
  const lastSunday = () => sundayOf(today());
  const fmtD = s => s ? parseD(s).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const fmtShort = s => parseD(s).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  const fmtMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('es-MX', { month: 'short', year: 'numeric' }); };
  const fmtMonthLong = d => d.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  const MXN0 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
  const MXNc = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 });
  const money = n => MXN.format(Number(n) || 0);
  const money0 = n => MXN0.format(Math.round(Number(n) || 0));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sum = arr => arr.reduce((a, x) => a + (Number(x.monto) || 0), 0);
  const inRange = (arr, from, to) => arr.filter(x => (!from || x.fecha >= from) && (!to || x.fecha <= to));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const pct = n => `${Math.round(n)}%`;
  const byFechaDesc = (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || ts(b) - ts(a);
  const ts = x => x.creado && x.creado.toMillis ? x.creado.toMillis() : (Number(x.creado) || 0);

  function porDia(ofrendas) {
    const m = {};
    ofrendas.forEach(o => { m[o.fecha] = (m[o.fecha] || 0) + (Number(o.monto) || 0); });
    return m;
  }
  function promedioDomingo(ofrendas) {
    const dias = Object.keys(porDia(ofrendas)).length;
    return dias ? sum(ofrendas) / dias : 0;
  }
  function sundaysBetween(from, to) {
    if (!to || to < from) return 0;
    let d = parseD(from); const end = parseD(to); let n = 0;
    d = addDays(d, (7 - d.getDay()) % 7);
    while (d <= end) { n++; d = addDays(d, 7); }
    return n;
  }

  const ICON = {
    inicio: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    ofrendas: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    gastos: '<polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>',
    metas: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    reportes: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    ajustes: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

  function toast(msg, isError) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast' + (isError ? ' error' : ''); t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, isError ? 6000 : 2600);
  }

  // =====================================================================
  //  Backend: Firebase (real) o memoria (modo demostración ?demo)
  // =====================================================================
  const COLS = ['ofrendas', 'gastos', 'metas'];

  function firebaseBackend() {
    firebase.initializeApp(CFG.firebase);
    const auth = firebase.auth();
    const db = firebase.firestore();
    const ready = auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
    let unsubs = [];
    const NO_USER = ['auth/user-not-found', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password'];
    return {
      onAuth(cb) { auth.onAuthStateChanged(u => cb(u ? { email: u.email } : null)); },
      async signIn(email, pass) {
        await ready;
        try {
          await auth.signInWithEmailAndPassword(email, pass);
        } catch (e) {
          // Primera vez: si la cuenta del administrador aún no existe, se crea
          // con la contraseña inicial (y la app obligará a cambiarla).
          if (NO_USER.includes(e.code) && email === CFG.adminEmail && pass === CFG.defaultPassword) {
            try { await auth.createUserWithEmailAndPassword(email, pass); return; }
            catch (e2) { throw e2.code === 'auth/email-already-in-use' ? { code: 'auth/wrong-password' } : e2; }
          }
          throw e;
        }
      },
      signOut() { unsubs.forEach(f => f()); unsubs = []; return auth.signOut(); },
      async changePassword(current, next) {
        const u = auth.currentUser;
        await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, current));
        await u.updatePassword(next);
      },
      subscribe(onData, onError) {
        COLS.forEach(col => unsubs.push(db.collection(col).onSnapshot(
          s => onData(col, s.docs.map(d => ({ id: d.id, ...d.data() }))), onError)));
      },
      add(col, obj) { return db.collection(col).add({ ...obj, creado: firebase.firestore.FieldValue.serverTimestamp() }); },
      update(col, id, obj) { return db.collection(col).doc(id).update(obj); },
      remove(col, id) { return db.collection(col).doc(id).delete(); }
    };
  }

  function demoBackend() {
    let pass = CFG.defaultPassword, authCb = null, dataCb = null, n = 1;
    const data = { ofrendas: [], gastos: [], metas: [] };
    // Datos de ejemplo: 20 domingos
    const base = parseD(lastSunday());
    for (let i = 0; i < 20; i++) {
      const f = iso(addDays(base, -7 * i));
      data.ofrendas.push({ id: 'o' + n++, fecha: f, monto: Math.round(4200 + Math.sin(i * 1.7) * 1400 + (19 - i) * 90), tipo: 'Ofrenda general', nota: '' });
      if (i % 2 === 0) data.ofrendas.push({ id: 'o' + n++, fecha: f, monto: 2500 + (i % 3) * 600, tipo: 'Diezmo', nota: '' });
    }
    for (let i = 0; i < 5; i++) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 8); const f = iso(d);
      data.gastos.push({ id: 'g' + n++, fecha: f, monto: 4500, categoria: 'Renta', descripcion: 'Renta del local' });
      data.gastos.push({ id: 'g' + n++, fecha: f, monto: 780 + i * 35, categoria: 'Luz', descripcion: 'Recibo CFE' });
      data.gastos.push({ id: 'g' + n++, fecha: f, monto: 310, categoria: 'Agua', descripcion: '' });
      if (i % 2) data.gastos.push({ id: 'g' + n++, fecha: f, monto: 1200, categoria: 'Mantenimiento', descripcion: 'Pintura y reparaciones' });
    }
    const ini = new Date(base.getFullYear(), base.getMonth() - 3, 1);
    data.metas.push({ id: 'm' + n++, nombre: 'Ahorro para remodelación', objetivo: 200000, inicial: 15000, fechaInicio: iso(ini), fechaLimite: iso(new Date(ini.getFullYear() + 1, ini.getMonth(), 1)), estrategias: [{ texto: 'Venta de comida el primer domingo de cada mes', hecho: false }] });
    const emit = col => dataCb && dataCb(col, data[col].map(x => ({ ...x })));
    return {
      onAuth(cb) { authCb = cb; setTimeout(() => cb(null)); },
      async signIn(email, p) { if (email !== CFG.adminEmail || p !== pass) throw { code: 'auth/invalid-credential' }; authCb({ email }); },
      async signOut() { authCb(null); },
      async changePassword(cur, next) { if (cur !== pass) throw { code: 'auth/invalid-credential' }; pass = next; },
      subscribe(onData) { dataCb = onData; COLS.forEach(emit); },
      async add(col, obj) { data[col].push({ ...obj, id: 'd' + n++, creado: Date.now() }); emit(col); },
      async update(col, id, obj) { Object.assign(data[col].find(r => r.id === id), obj); emit(col); },
      async remove(col, id) { data[col] = data[col].filter(r => r.id !== id); emit(col); }
    };
  }

  const Backend = DEMO ? demoBackend() : firebaseBackend();

  function authMsg(e) {
    const c = (e && e.code) || '';
    if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials', 'auth/invalid-email'].includes(c)) return 'Usuario o contraseña incorrectos.';
    if (c === 'auth/too-many-requests') return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    if (c === 'auth/network-request-failed') return 'Sin conexión a internet.';
    if (['auth/operation-not-allowed', 'auth/configuration-not-found', 'auth/admin-restricted-operation'].includes(c)) return 'Falta activar "Correo electrónico/contraseña" en Firebase Authentication (ver LEEME).';
    if (c === 'auth/weak-password') return 'La contraseña es muy débil (mínimo 8 caracteres).';
    if (c === 'auth/requires-recent-login') return 'Por seguridad, cierra sesión, vuelve a entrar e inténtalo de nuevo.';
    return 'Ocurrió un error: ' + ((e && e.message) || c);
  }
  function dataError(e) {
    console.error(e);
    if (e && e.code === 'permission-denied') toast('Sin permiso para leer los datos. Revisa las reglas de Firestore (ver LEEME).', true);
    else toast('No se pudo guardar o leer: ' + ((e && e.message) || e), true);
  }

  // =====================================================================
  //  Estado
  // =====================================================================
  const D = { ofrendas: [], gastos: [], metas: [] };
  let view = 'inicio';
  const editing = { ofrendas: null, gastos: null, metas: null };
  const filtro = { ofrendas: '', gastos: '' };
  const rep = { preset: 'mes', from: '', to: '' };
  let started = false;
  let charts = [];

  const VIEWS = [
    ['inicio', 'Inicio'], ['ofrendas', 'Ofrendas'], ['gastos', 'Gastos'],
    ['metas', 'Metas'], ['reportes', 'Reportes'], ['ajustes', 'Cuenta']
  ];

  const KINDS = {
    ofrendas: {
      single: 'ofrenda', field: 'tipo', fieldLabel: 'Tipo', note: 'nota', noteLabel: 'Nota (opcional)',
      options: ['Ofrenda general', 'Diezmo', 'Ofrenda especial', 'Misiones', 'Pro-meta', 'Otro'],
      defaultDate: lastSunday, dot: 'o'
    },
    gastos: {
      single: 'gasto', field: 'categoria', fieldLabel: 'Categoría', note: 'descripcion', noteLabel: 'Descripción',
      options: ['Agua', 'Luz', 'Gas', 'Renta', 'Internet / Teléfono', 'Mantenimiento', 'Limpieza', 'Material y eventos', 'Ayuda social', 'Otro'],
      defaultDate: today, dot: 'g'
    }
  };

  // =====================================================================
  //  Arranque y sesión
  // =====================================================================
  $('#nav').innerHTML = VIEWS.map(([k, t]) => `<button class="nav-item" type="button" data-nav="${k}">${icon(k)}<span>${t}</span></button>`).join('');
  $('#today-label').textContent = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('#demo-banner').hidden = !DEMO;

  Backend.onAuth(user => {
    if (user && user.email === CFG.adminEmail) {
      $('#login').hidden = true; $('#app').hidden = false;
      if (!started) { started = true; Backend.subscribe(onData, dataError); render(); }
      if (sessionStorage.getItem('mustChange')) openPwd(true);
    } else {
      if (user) Backend.signOut();
      started = false;
      COLS.forEach(c => { D[c] = []; });
      $('#app').hidden = true; $('#pwd-modal').hidden = true; $('#login').hidden = false;
    }
  });

  function toEmail(u) {
    u = u.trim().toLowerCase();
    return u.includes('@') ? u : `${u}@${CFG.emailDomain}`;
  }

  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target; const err = $('#login-error'); err.textContent = '';
    const pass = f.password.value;
    const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Entrando…';
    if (pass === CFG.defaultPassword) sessionStorage.setItem('mustChange', '1');
    try {
      await Backend.signIn(toEmail(f.usuario.value), pass);
      f.reset();
    } catch (ex) {
      sessionStorage.removeItem('mustChange');
      err.textContent = authMsg(ex);
    } finally { btn.disabled = false; btn.textContent = 'Entrar'; }
  });

  // ---------- Cambio de contraseña ----------
  let pwdForced = false;
  function openPwd(forced) {
    pwdForced = forced;
    const f = $('#pwd-form'); f.reset(); $('#pwd-error').textContent = '';
    $('#pwd-title').textContent = forced ? 'Crea tu nueva contraseña' : 'Cambiar contraseña';
    $('#pwd-msg').textContent = forced
      ? 'Estás usando la contraseña inicial. Por seguridad, cámbiala antes de continuar.'
      : 'Escribe tu contraseña actual y la nueva (mínimo 8 caracteres).';
    $('#pwd-current-wrap').hidden = forced;
    $('#pwd-cancel').hidden = forced;
    $('#pwd-modal').hidden = false;
    setTimeout(() => (forced ? f.nueva : f.actual).focus(), 30);
  }
  $('#pwd-cancel').addEventListener('click', () => { $('#pwd-modal').hidden = true; });
  $('#pwd-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target; const err = $('#pwd-error'); err.textContent = '';
    const actual = pwdForced ? CFG.defaultPassword : f.actual.value;
    const nueva = f.nueva.value, conf = f.confirmar.value;
    if (nueva.length < 8) return (err.textContent = 'La nueva contraseña debe tener al menos 8 caracteres.');
    if (nueva !== conf) return (err.textContent = 'Las contraseñas no coinciden.');
    if (nueva === CFG.defaultPassword || nueva === actual) return (err.textContent = 'Elige una contraseña diferente a la anterior.');
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    try {
      await Backend.changePassword(actual, nueva);
      sessionStorage.removeItem('mustChange');
      $('#pwd-modal').hidden = true;
      toast('Contraseña actualizada. Úsala la próxima vez que entres.');
    } catch (ex) {
      err.textContent = ex && ['auth/invalid-credential', 'auth/wrong-password'].includes(ex.code) ? 'La contraseña actual no es correcta.' : authMsg(ex);
    } finally { btn.disabled = false; }
  });

  // =====================================================================
  //  Render
  // =====================================================================
  let renderQueued = false;
  function onData(col, rows) {
    D[col] = rows.sort(col === 'metas' ? ((a, b) => (a.fechaLimite || '').localeCompare(b.fechaLimite || '')) : byFechaDesc);
    if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); }
  }

  function render() {
    charts.forEach(c => c.destroy()); charts = [];
    const title = VIEWS.find(v => v[0] === view)[1];
    $('#view-title').textContent = title;
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === view));
    const fn = { inicio: vInicio, ofrendas: () => vMov('ofrendas'), gastos: () => vMov('gastos'), metas: vMetas, reportes: vReportes, ajustes: vAjustes }[view];
    const out = fn();
    $('#view').innerHTML = out.html;
    if (out.after) out.after();
  }

  function go(v) { view = v; render(); window.scrollTo(0, 0); }

  // ---------- Gráfica de barras (ofrendas vs gastos) ----------
  function barChart(canvas, labels, series) {
    if (!window.Chart) return;
    charts.push(new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: series.map(s => ({
          label: s.label, data: s.data, backgroundColor: s.color, hoverBackgroundColor: s.color,
          borderRadius: 4, borderSkipped: 'start', categoryPercentage: 0.72, barPercentage: 0.9, maxBarThickness: 34
        }))
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, color: '#4a4945', font: { size: 13 } } },
          tooltip: {
            backgroundColor: '#111', padding: 10, cornerRadius: 8, usePointStyle: true, boxWidth: 8, boxHeight: 8,
            callbacks: { label: c => ` ${c.dataset.label}: ${money(c.parsed.y)}` }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#74726c', font: { size: 12 }, maxRotation: 0, autoSkip: true } },
          y: { beginAtZero: true, border: { display: false }, grid: { color: '#eeece6' }, ticks: { color: '#74726c', font: { size: 12 }, callback: v => MXNc.format(v), maxTicksLimit: 6 } }
        }
      }
    }));
  }

  // Agrupa ofrendas y gastos por semana (domingo) o por mes
  function buckets(from, to, mode) {
    const keys = [];
    if (mode === 'week') {
      let d = parseD(sundayOf(from)); const end = parseD(to);
      while (d <= end) { keys.push(iso(d)); d = addDays(d, 7); }
    } else {
      let d = parseD(from.slice(0, 7) + '-01'); const end = parseD(to);
      while (d <= end) { keys.push(iso(d).slice(0, 7)); d = new Date(d.getFullYear(), d.getMonth() + 1, 1); }
    }
    const keyOf = f => mode === 'week' ? sundayOf(f) : f.slice(0, 7);
    const agg = arr => { const m = Object.fromEntries(keys.map(k => [k, 0])); inRange(arr, from, to).forEach(x => { const k = keyOf(x.fecha); if (k in m) m[k] += Number(x.monto) || 0; }); return keys.map(k => Math.round(m[k] * 100) / 100); };
    return {
      labels: keys.map(k => mode === 'week' ? fmtShort(k) : fmtMonth(k)),
      ofrendas: agg(D.ofrendas), gastos: agg(D.gastos)
    };
  }

  const kpi = (label, value, sub, cls = '') => `<div class="card kpi ${cls}"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub || '&nbsp;'}</div></div>`;
  const signed = n => `<span class="${n < 0 ? 'neg' : 'pos'}">${n < 0 ? '−' : ''}${money(Math.abs(n))}</span>`;

  // =====================================================================
  //  Vista: Inicio
  // =====================================================================
  function vInicio() {
    const saldo = sum(D.ofrendas) - sum(D.gastos);
    const mes = today().slice(0, 7);
    const oMes = sum(D.ofrendas.filter(x => x.fecha.startsWith(mes)));
    const gMes = sum(D.gastos.filter(x => x.fecha.startsWith(mes)));
    const prom = promedioDomingo(D.ofrendas);
    const desde8 = iso(addDays(parseD(lastSunday()), -49));
    const prom8 = promedioDomingo(inRange(D.ofrendas, desde8));
    const ultimo = D.ofrendas[0];
    const ultDia = ultimo ? porDia(D.ofrendas)[ultimo.fecha] : 0;

    const meta = D.metas.find(m => !m.lograda && metaStats(m).pct < 100) || D.metas[0];
    let metaHtml = `<div class="empty">Aún no hay metas.<br><br><button class="btn btn-primary" data-nav="metas">${icon('plus')} Crear una meta</button></div>`;
    if (meta) {
      const s = metaStats(meta);
      metaHtml = `
        <div class="meta-head"><h3>${esc(meta.nombre)}</h3>${s.chip}</div>
        <div class="meta-amounts"><span><strong>${money0(s.ahorrado)}</strong> <span class="muted">de ${money0(meta.objetivo)}</span></span><span class="muted">${pct(s.pct)}</span></div>
        <div class="progress gold"><div style="width:${s.pct}%"></div></div>
        <p class="small muted" style="margin:12px 0 0">${s.falta > 0 ? `Faltan <strong>${money0(s.falta)}</strong> · ${s.domRest} domingos · ${money0(s.necesario)} por domingo` : '¡Meta alcanzada!'}</p>
        <div class="row-end"><button class="btn" data-nav="metas">Ver estrategias</button></div>`;
    }

    const movs = [
      ...D.ofrendas.slice(0, 8).map(x => ({ ...x, k: 'o', concepto: x.tipo, signo: 1 })),
      ...D.gastos.slice(0, 8).map(x => ({ ...x, k: 'g', concepto: x.categoria + (x.descripcion ? ' · ' + x.descripcion : ''), signo: -1 }))
    ].sort(byFechaDesc).slice(0, 7);

    const html = `
      <div class="grid kpis">
        ${kpi('Saldo en caja', signed(saldo), 'Ofrendas menos gastos', 'dark')}
        ${kpi('Ofrendas del mes', money(oMes), fmtMonthLong(new Date()))}
        ${kpi('Gastos del mes', money(gMes), `Balance del mes: ${money(oMes - gMes)}`)}
        ${kpi('Promedio por domingo', money(prom), `Últimas 8 semanas: ${money(prom8)}`)}
      </div>
      <div class="quick" style="margin:16px 0">
        <button class="btn btn-primary" data-nav="ofrendas">${icon('plus')} Registrar ofrenda</button>
        <button class="btn" data-nav="gastos">${icon('plus')} Registrar gasto</button>
        ${ultimo ? `<span class="muted small" style="align-self:center">Último registro: ${fmtD(ultimo.fecha)} · ${money(ultDia)}</span>` : ''}
      </div>
      <div class="grid two">
        <div class="card">
          <div class="card-head"><h2>Últimas 12 semanas</h2></div>
          <div class="chart-box"><canvas id="ch-inicio" aria-label="Ofrendas y gastos por semana"></canvas></div>
        </div>
        <div class="card"><div class="card-head"><h2>Meta</h2></div>${metaHtml}</div>
      </div>
      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2>Movimientos recientes</h2><button class="btn" data-nav="reportes">Ver reportes</button></div>
        ${movs.length ? `<div class="table-wrap"><table><tbody>${movs.map(m => `
          <tr><td style="width:120px" class="muted">${fmtD(m.fecha)}</td>
          <td><span class="dot ${m.k}"></span>&nbsp; ${esc(m.concepto)}</td>
          <td class="amount ${m.signo < 0 ? 'neg' : ''}">${m.signo < 0 ? '−' : '+'}${money(m.monto)}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">Todavía no hay registros. Empieza registrando la ofrenda del domingo.</div>'}
      </div>`;

    return {
      html, after() {
        const to = iso(addDays(parseD(lastSunday()), 6));
        const from = iso(addDays(parseD(lastSunday()), -77));
        const b = buckets(from, to, 'week');
        barChart($('#ch-inicio'), b.labels, [
          { label: 'Ofrendas', data: b.ofrendas, color: '#2a78d6' },
          { label: 'Gastos', data: b.gastos, color: '#eb6834' }
        ]);
      }
    };
  }

  // =====================================================================
  //  Vista: Ofrendas / Gastos
  // =====================================================================
  function vMov(col) {
    const K = KINDS[col];
    const ed = editing[col] ? D[col].find(x => x.id === editing[col]) : null;
    if (editing[col] && !ed) editing[col] = null;
    const v = ed || { fecha: K.defaultDate(), monto: '', [K.field]: K.options[0], [K.note]: '' };
    const rows = filtro[col] ? D[col].filter(x => x.fecha.startsWith(filtro[col])) : D[col];
    const total = sum(rows);
    const extra = col === 'ofrendas'
      ? `${Object.keys(porDia(rows)).length} domingos · promedio ${money(promedioDomingo(rows))}`
      : `${rows.length} gastos`;

    const html = `
      <div class="card">
        <div class="card-head"><h2>${ed ? `Editar ${K.single}` : `Registrar ${K.single}`}</h2></div>
        <form data-form="${col}" class="form-grid" autocomplete="off">
          <label>Fecha<input type="date" name="fecha" value="${esc(v.fecha)}" required></label>
          <label>Monto (MXN)<input type="number" name="monto" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" value="${esc(v.monto)}" required></label>
          <label>${K.fieldLabel}<select name="${K.field}">${K.options.map(o => `<option ${o === v[K.field] ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>
          <label>${K.noteLabel}<input name="${K.note}" maxlength="140" value="${esc(v[K.note])}" placeholder="${col === 'gastos' ? 'Ej. Recibo de luz de noviembre' : 'Ej. Culto de aniversario'}"></label>
          <div class="actions span-2">
            <button class="btn btn-primary" type="submit">${ed ? 'Guardar cambios' : `Guardar ${K.single}`}</button>
            ${ed ? `<button class="btn" type="button" data-action="cancel-edit" data-col="${col}">Cancelar</button>` : ''}
          </div>
        </form>
      </div>
      <div class="card" style="margin-top:16px">
        <div class="card-head">
          <div><h2>Historial de ${col}</h2><div class="small muted">${extra}</div></div>
          <div class="filters">
            <label>Mes<input type="month" data-filter="${col}" value="${filtro[col]}"></label>
            ${filtro[col] ? `<button class="btn" data-action="clear-filter" data-col="${col}">Ver todo</button>` : ''}
          </div>
        </div>
        ${rows.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Fecha</th><th>${K.fieldLabel}</th><th class="hide-sm">${col === 'gastos' ? 'Descripción' : 'Nota'}</th><th class="amount">Monto</th><th></th></tr></thead>
          <tbody>${rows.map(x => `<tr>
            <td>${fmtD(x.fecha)}</td>
            <td><span class="tag"><span class="dot ${K.dot}"></span>${esc(x[K.field])}</span></td>
            <td class="hide-sm muted">${esc(x[K.note])}</td>
            <td class="amount">${money(x.monto)}</td>
            <td class="actions">
              <button class="icon-btn" title="Editar" aria-label="Editar" data-action="edit" data-col="${col}" data-id="${x.id}">${icon('edit')}</button>
              <button class="icon-btn danger" title="Eliminar" aria-label="Eliminar" data-action="delete" data-col="${col}" data-id="${x.id}">${icon('trash')}</button>
            </td></tr>`).join('')}
          </tbody>
          <tfoot><tr><td colspan="3">Total${filtro[col] ? ' del mes' : ''}</td><td class="amount">${money(total)}</td><td></td></tr></tfoot>
        </table></div>` : `<div class="empty">No hay ${col} registrados${filtro[col] ? ' en este mes' : ''}.</div>`}
      </div>`;
    return { html };
  }

  // =====================================================================
  //  Metas
  // =====================================================================
  function metaStats(m) {
    const hoy = today();
    const desde = m.fechaInicio || hoy;
    const of = sum(inRange(D.ofrendas, desde, hoy));
    const ga = sum(inRange(D.gastos, desde, hoy));
    const objetivo = Number(m.objetivo) || 0;
    const ahorrado = (Number(m.inicial) || 0) + of - ga;
    const falta = Math.max(0, objetivo - ahorrado);
    const p = objetivo ? clamp(ahorrado / objetivo * 100, 0, 100) : 0;
    const domRest = sundaysBetween(hoy, m.fechaLimite);
    const necesario = falta > 0 ? (domRest ? falta / domRest : falta) : 0;

    // Ritmo actual: ahorro neto semanal de las últimas 8 semanas
    // (o desde el primer registro si hay menos historial)
    const todas = [...D.ofrendas, ...D.gastos].map(x => x.fecha).sort();
    const desde8 = iso(addDays(new Date(), -55));
    const inicioDatos = todas[0] && todas[0] > desde8 ? todas[0] : desde8;
    const semanas = Math.max(1, Math.round((parseD(hoy) - parseD(inicioDatos)) / 864e5 / 7) || 1);
    const of8 = sum(inRange(D.ofrendas, inicioDatos, hoy));
    const ga8 = sum(inRange(D.gastos, inicioDatos, hoy));
    const ritmo = todas.length ? (of8 - ga8) / semanas : 0;
    const ofSemanal = todas.length ? of8 / semanas : 0;

    let proyeccion = null;
    if (falta > 0 && ritmo > 0) proyeccion = iso(addDays(new Date(), Math.ceil(falta / ritmo) * 7));

    let chip;
    const vencida = m.fechaLimite && m.fechaLimite < hoy;
    if (p >= 100) chip = '<span class="chip gold">★ Meta lograda</span>';
    else if (vencida) chip = '<span class="chip bad">● Fecha límite vencida</span>';
    else if (ritmo >= necesario && ritmo > 0) chip = '<span class="chip good">✓ En camino</span>';
    else if (ritmo > 0 && ritmo >= necesario * 0.75) chip = '<span class="chip warn">▲ Casi al ritmo</span>';
    else chip = '<span class="chip bad">▲ Necesita impulso</span>';

    return { ahorrado, falta, pct: p, domRest, necesario, ritmo, ofSemanal, proyeccion, chip, vencida, of, ga };
  }

  function sugerencias(m, s) {
    const out = [];
    if (s.pct >= 100) {
      out.push(`¡Felicidades! Ya reunieron ${money0(s.ahorrado)}. Compartan el logro con la congregación y definan la siguiente meta.`);
      return out;
    }
    if (s.vencida) {
      out.push(`La fecha límite ya pasó y faltan ${money0(s.falta)}. Edita la meta y elige una nueva fecha realista: al ritmo actual se lograría ${s.proyeccion ? 'el ' + fmtD(s.proyeccion) : 'solo si aumenta el ahorro semanal'}.`);
    } else if (s.domRest > 0) {
      out.push(`Apartar <strong>${money0(s.necesario)} cada domingo</strong> durante los próximos ${s.domRest} domingos para llegar al ${fmtD(m.fechaLimite)}.`);
    }
    const diff = s.necesario - s.ritmo;
    if (!s.vencida && diff > 0) {
      const aumento = s.ofSemanal > 0 ? diff / s.ofSemanal * 100 : 0;
      out.push(`Hoy se ahorran en promedio ${money0(Math.max(0, s.ritmo))} por semana; faltan <strong>${money0(diff)} más por semana</strong>${aumento ? ` (subir las ofrendas cerca de un ${Math.ceil(aumento)}%)` : ''}.`);
      out.push(`Si 10 familias se comprometen con ${money0(diff / 10)} extra cada domingo, se cubre la diferencia. Registra esas aportaciones con el tipo "Pro-meta".`);
      out.push(`Una ofrenda especial mensual de unos ${money0(diff * 4.33)} (por ejemplo, el primer domingo del mes) también cubriría lo que falta.`);
    } else if (!s.vencida && s.ritmo > 0) {
      out.push(`¡Van en camino! Al ritmo actual (${money0(s.ritmo)} por semana) la meta se alcanzaría el <strong>${fmtD(s.proyeccion)}</strong>. Mantengan el ritmo y eviten gastos no planeados.`);
    }
    // Gasto más alto de los últimos 3 meses
    const desde = iso(new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1));
    const cat = {};
    inRange(D.gastos, desde, today()).forEach(g => { cat[g.categoria] = (cat[g.categoria] || 0) + Number(g.monto); });
    const top = Object.entries(cat).sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const mensual = top[1] / 3;
      const meses = Math.max(1, Math.round(s.domRest / 4.33));
      out.push(`El gasto más alto es <strong>${esc(top[0])}</strong> (≈ ${money0(mensual)} al mes). Reducirlo un 15% ahorraría ${money0(mensual * 0.15)} al mes${s.domRest ? `, unos ${money0(mensual * 0.15 * meses)} hasta la fecha límite` : ''}.`);
    }
    out.push(`Organicen una actividad para recaudar (venta de comida, kermés, rifa). Cada ${money0(Math.max(1000, s.falta * 0.05))} recaudados es un ${s.falta ? Math.round(Math.max(1000, s.falta * 0.05) / s.falta * 100) : 0}% de lo que falta.`);
    out.push('Muestren la barra de avance cada domingo: ver el progreso motiva a la congregación a participar.');
    return out;
  }

  function vMetas() {
    const ed = editing.metas ? D.metas.find(x => x.id === editing.metas) : null;
    if (editing.metas && !ed) editing.metas = null;
    const hoy = new Date();
    const v = ed || { nombre: '', objetivo: '', inicial: '', fechaInicio: today(), fechaLimite: iso(new Date(hoy.getFullYear() + 1, hoy.getMonth(), hoy.getDate())) };

    const cards = D.metas.map(m => {
      const s = metaStats(m);
      const sug = sugerencias(m, s);
      const est = Array.isArray(m.estrategias) ? m.estrategias : [];
      return `
      <div class="card">
        <div class="meta-head">
          <div><h2>${esc(m.nombre)}</h2><div class="small muted">Del ${fmtD(m.fechaInicio)} al ${fmtD(m.fechaLimite)}</div></div>
          <div style="display:flex;gap:6px;align-items:center">${s.chip}
            <button class="icon-btn" title="Editar meta" aria-label="Editar meta" data-action="edit" data-col="metas" data-id="${m.id}">${icon('edit')}</button>
            <button class="icon-btn danger" title="Eliminar meta" aria-label="Eliminar meta" data-action="delete" data-col="metas" data-id="${m.id}">${icon('trash')}</button>
          </div>
        </div>
        <div class="meta-amounts"><span><strong>${money0(s.ahorrado)}</strong> <span class="muted">ahorrado de ${money0(m.objetivo)}</span></span><strong>${pct(s.pct)}</strong></div>
        <div class="progress gold"><div style="width:${s.pct}%"></div></div>
        <div class="stats">
          <div class="stat"><div class="label">Falta</div><div class="value">${money0(s.falta)}</div></div>
          <div class="stat"><div class="label">Domingos restantes</div><div class="value">${s.domRest}</div></div>
          <div class="stat"><div class="label">Necesario por domingo</div><div class="value">${money0(s.necesario)}</div></div>
          <div class="stat"><div class="label">Ritmo actual (neto/semana)</div><div class="value ${s.ritmo < 0 ? 'neg' : ''}">${money0(s.ritmo)}</div></div>
          <div class="stat"><div class="label">Ofrendas desde el inicio</div><div class="value">${money0(s.of)}</div></div>
          <div class="stat"><div class="label">Se lograría</div><div class="value">${s.pct >= 100 ? 'Lograda' : s.proyeccion ? fmtD(s.proyeccion) : 'Sin proyección'}</div></div>
        </div>
        <p class="small muted" style="margin:0">Ahorrado = ${Number(m.inicial) ? `monto inicial ${money0(m.inicial)} + ` : ''}ofrendas ${money0(s.of)} − gastos ${money0(s.ga)} desde el ${fmtD(m.fechaInicio)}.</p>

        <div class="section-title">💡 Estrategias sugeridas</div>
        <ul class="strategies">${sug.map((t, i) => `<li class="suggested"><span class="bullet">${i + 1}</span><span class="text">${t}</span></li>`).join('')}</ul>

        <div class="section-title">Nuestras estrategias</div>
        <ul class="strategies">${est.length ? est.map((e, i) => `
          <li class="${e.hecho ? 'done' : ''}">
            <input type="checkbox" ${e.hecho ? 'checked' : ''} data-action="toggle-est" data-id="${m.id}" data-i="${i}" aria-label="Marcar como hecha">
            <span class="text">${esc(e.texto)}</span>
            <button class="icon-btn danger" title="Quitar" aria-label="Quitar estrategia" data-action="del-est" data-id="${m.id}" data-i="${i}">${icon('trash')}</button>
          </li>`).join('') : '<li class="muted">Agrega las acciones que acuerden (ej. "Venta de tamales el 15 de cada mes").</li>'}
        </ul>
        <form class="add-row" data-form="estrategia" data-id="${m.id}">
          <input name="texto" maxlength="200" placeholder="Nueva estrategia…" required>
          <button class="btn btn-primary" type="submit">${icon('plus')} Agregar</button>
        </form>
      </div>`;
    }).join('');

    const html = `
      <div class="card">
        <div class="card-head"><h2>${ed ? 'Editar meta' : 'Nueva meta de ahorro'}</h2></div>
        <form data-form="metas" class="form-grid" autocomplete="off">
          <label class="span-2">Nombre de la meta<input name="nombre" maxlength="80" required placeholder="Ej. Ahorro para el nuevo templo" value="${esc(v.nombre)}"></label>
          <label>Monto a ahorrar (MXN)<input type="number" name="objetivo" min="1" step="0.01" required placeholder="200000" value="${esc(v.objetivo)}"></label>
          <label>Ya tenemos apartado (opcional)<input type="number" name="inicial" min="0" step="0.01" placeholder="0" value="${esc(v.inicial)}"></label>
          <label>Fecha de inicio<input type="date" name="fechaInicio" required value="${esc(v.fechaInicio)}"></label>
          <label>Fecha límite<input type="date" name="fechaLimite" required value="${esc(v.fechaLimite)}"></label>
          <div class="actions span-2">
            <button class="btn btn-primary" type="submit">${ed ? 'Guardar cambios' : 'Crear meta'}</button>
            ${ed ? '<button class="btn" type="button" data-action="cancel-edit" data-col="metas">Cancelar</button>' : ''}
          </div>
        </form>
        <p class="small muted" style="margin:12px 0 0">El avance se calcula solo: lo ya apartado + ofrendas − gastos desde la fecha de inicio.</p>
      </div>
      <div class="stack" style="margin-top:16px">${cards || '<div class="card empty">Crea tu primera meta, por ejemplo: ahorrar $200,000 en un año.</div>'}</div>`;
    return { html };
  }

  // =====================================================================
  //  Reportes
  // =====================================================================
  function repRange() {
    const d = new Date(); const y = d.getFullYear(), m = d.getMonth();
    const end = (yy, mm) => iso(new Date(yy, mm + 1, 0));
    switch (rep.preset) {
      case 'mes': return [iso(new Date(y, m, 1)), end(y, m), fmtMonthLong(d)];
      case 'pasado': { const p = new Date(y, m - 1, 1); return [iso(p), end(y, m - 1), fmtMonthLong(p)]; }
      case '3m': return [iso(new Date(y, m - 2, 1)), end(y, m), 'Últimos 3 meses'];
      case 'anio': return [`${y}-01-01`, `${y}-12-31`, `Año ${y}`];
      case 'todo': {
        const all = [...D.ofrendas, ...D.gastos].map(x => x.fecha).sort();
        return [all[0] || today(), all[all.length - 1] > today() ? all[all.length - 1] : today(), 'Todo el historial'];
      }
      default: {
        const f = rep.from || iso(new Date(y, m, 1)), t = rep.to || today();
        return [f, t, `Del ${fmtD(f)} al ${fmtD(t)}`];
      }
    }
  }

  function hbars(entries, color) {
    const total = entries.reduce((a, e) => a + e[1], 0);
    if (!entries.length) return '<div class="empty">Sin datos en este periodo.</div>';
    const max = entries[0][1];
    return `<div class="hbars">${entries.map(([k, v]) => `
      <div><div class="hbar-top"><span>${esc(k)}</span><span>${money(v)} · ${pct(v / total * 100)}</span></div>
      <div class="hbar-track"><div class="hbar-fill" style="width:${max ? v / max * 100 : 0}%;background:${color}"></div></div></div>`).join('')}</div>`;
  }
  const groupBy = (arr, k) => Object.entries(arr.reduce((m, x) => { m[x[k] || 'Otro'] = (m[x[k] || 'Otro'] || 0) + Number(x.monto); return m; }, {})).sort((a, b) => b[1] - a[1]);

  function repRows(from, to) {
    return [
      ...inRange(D.ofrendas, from, to).map(x => ({ fecha: x.fecha, mov: 'Ofrenda', cat: x.tipo, desc: x.nota || '', monto: Number(x.monto), k: 'o' })),
      ...inRange(D.gastos, from, to).map(x => ({ fecha: x.fecha, mov: 'Gasto', cat: x.categoria, desc: x.descripcion || '', monto: -Number(x.monto), k: 'g' }))
    ].sort((a, b) => a.fecha.localeCompare(b.fecha));
  }

  function vReportes() {
    const [from, to, label] = repRange();
    const O = inRange(D.ofrendas, from, to), G = inRange(D.gastos, from, to);
    const tO = sum(O), tG = sum(G);
    const dias = porDia(O);
    const best = Object.entries(dias).sort((a, b) => b[1] - a[1])[0];
    const saldoAntes = sum(D.ofrendas.filter(x => x.fecha < from)) - sum(D.gastos.filter(x => x.fecha < from));
    const rows = repRows(from, to);
    let run = saldoAntes;
    const presets = [['mes', 'Este mes'], ['pasado', 'Mes pasado'], ['3m', '3 meses'], ['anio', 'Este año'], ['todo', 'Todo'], ['custom', 'Fechas…']];

    const html = `
      <div class="card no-print" style="margin-bottom:16px">
        <div class="filters" style="justify-content:space-between">
          <div class="seg" role="group" aria-label="Periodo">${presets.map(([k, t]) => `<button type="button" data-preset="${k}" class="${rep.preset === k ? 'active' : ''}">${t}</button>`).join('')}</div>
          <div class="quick">
            <button class="btn" data-action="print">${icon('print')} Imprimir / PDF</button>
            <button class="btn" data-action="csv">${icon('download')} Descargar Excel</button>
          </div>
        </div>
        ${rep.preset === 'custom' ? `<div class="filters" style="margin-top:12px">
          <label>Desde<input type="date" data-rep="from" value="${from}"></label>
          <label>Hasta<input type="date" data-rep="to" value="${to}"></label></div>` : ''}
      </div>

      <div class="print-only print-header"><img src="img/logo.jpg" alt=""><div><h2>Reporte de ofrendas y gastos</h2><div class="muted">${esc(label)} · generado el ${fmtD(today())}</div></div></div>
      <h2 style="font-size:18px;margin:0 0 12px" class="no-print">${esc(label)} <span class="muted small" style="font-weight:400">· ${fmtD(from)} – ${fmtD(to)}</span></h2>

      <div class="grid kpis">
        ${kpi('Ofrendas', money(tO), `${O.length} registros`)}
        ${kpi('Gastos', money(tG), `${G.length} registros`)}
        ${kpi('Balance del periodo', signed(tO - tG), `Saldo al cierre: ${money(saldoAntes + tO - tG)}`, 'dark')}
        ${kpi('Promedio por domingo', money(promedioDomingo(O)), `${Object.keys(dias).length} domingos${best ? ` · mejor: ${fmtShort(best[0])} (${money0(best[1])})` : ''}`)}
      </div>

      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2>Ofrendas vs. gastos</h2></div>
        <div class="chart-box"><canvas id="ch-rep" aria-label="Ofrendas y gastos del periodo"></canvas></div>
      </div>

      <div class="grid two-even" style="margin-top:16px">
        <div class="card"><div class="card-head"><h2>Ofrendas por tipo</h2></div>${hbars(groupBy(O, 'tipo'), 'var(--ofrenda)')}</div>
        <div class="card"><div class="card-head"><h2>Gastos por categoría</h2></div>${hbars(groupBy(G, 'categoria'), 'var(--gasto)')}</div>
      </div>

      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2>Detalle de movimientos</h2><span class="small muted">Saldo inicial: ${money(saldoAntes)}</span></div>
        ${rows.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Fecha</th><th>Movimiento</th><th class="hide-sm">Descripción</th><th class="amount">Monto</th><th class="amount">Saldo</th></tr></thead>
          <tbody>${rows.map(r => { run += r.monto; return `<tr>
            <td>${fmtD(r.fecha)}</td>
            <td><span class="dot ${r.k}"></span>&nbsp; ${esc(r.cat)}</td>
            <td class="hide-sm muted">${esc(r.desc)}</td>
            <td class="amount ${r.monto < 0 ? 'neg' : ''}">${r.monto < 0 ? '−' : '+'}${money(Math.abs(r.monto))}</td>
            <td class="amount">${money(run)}</td></tr>`; }).join('')}
          </tbody>
          <tfoot><tr><td colspan="3">Total del periodo</td><td class="amount">${money(tO - tG)}</td><td class="amount">${money(run)}</td></tr></tfoot>
        </table></div>` : '<div class="empty">No hay movimientos en este periodo.</div>'}
      </div>`;

    return {
      html, after() {
        const span = (parseD(to) - parseD(from)) / 864e5;
        const b = buckets(from, to, span <= 62 ? 'week' : 'month');
        barChart($('#ch-rep'), b.labels, [
          { label: 'Ofrendas', data: b.ofrendas, color: '#2a78d6' },
          { label: 'Gastos', data: b.gastos, color: '#eb6834' }
        ]);
      }
    };
  }

  function downloadCSV() {
    const [from, to] = repRange();
    const q = s => `"${String(s).replace(/"/g, '""')}"`;
    const lines = [['Fecha', 'Movimiento', 'Tipo/Categoría', 'Descripción', 'Monto'].map(q).join(',')];
    repRows(from, to).forEach(r => lines.push([r.fecha, r.mov, r.cat, r.desc, r.monto.toFixed(2)].map(q).join(',')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `reporte-iglesia_${from}_a_${to}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // =====================================================================
  //  Cuenta
  // =====================================================================
  function vAjustes() {
    return {
      html: `
      <div class="grid two-even">
        <div class="card">
          <div class="card-head"><h2>Tu cuenta</h2></div>
          <p style="margin:0 0 6px"><strong>Usuario:</strong> Israel</p>
          <p class="muted small" style="margin:0 0 16px">Administrador · único usuario con acceso al panel.</p>
          <div class="quick">
            <button class="btn btn-primary" data-action="pwd">${icon('ajustes')} Cambiar contraseña</button>
            <button class="btn" data-action="logout">Cerrar sesión</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Respaldo</h2></div>
          <p class="muted small" style="margin:0 0 16px">Descarga todos los movimientos (ofrendas y gastos) en un archivo que se abre con Excel.</p>
          <button class="btn" data-action="backup">${icon('download')} Descargar todo</button>
        </div>
      </div>`
    };
  }

  // =====================================================================
  //  Eventos
  // =====================================================================
  document.addEventListener('click', async e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { go(nav.dataset.nav); return; }
    const pre = e.target.closest('[data-preset]');
    if (pre) { rep.preset = pre.dataset.preset; render(); return; }
    const a = e.target.closest('[data-action]');
    if (!a || a.matches('input[type=checkbox]')) return;
    const { action, col, id } = a.dataset;
    try {
      switch (action) {
        case 'logout': if (confirm('¿Cerrar sesión?')) { sessionStorage.removeItem('mustChange'); await Backend.signOut(); } break;
        case 'pwd': openPwd(false); break;
        case 'edit': editing[col] = id; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
        case 'cancel-edit': editing[col] = null; render(); break;
        case 'clear-filter': filtro[col] = ''; render(); break;
        case 'delete': {
          const x = D[col].find(r => r.id === id); if (!x) break;
          const what = col === 'metas' ? `la meta "${x.nombre}"` : `${KINDS[col].single} del ${fmtD(x.fecha)} por ${money(x.monto)}`;
          if (confirm(`¿Eliminar ${what}? Esta acción no se puede deshacer.`)) {
            await Backend.remove(col, id);
            if (editing[col] === id) editing[col] = null;
            toast('Eliminado.');
          }
          break;
        }
        case 'del-est': {
          const m = D.metas.find(r => r.id === id); const est = [...(m.estrategias || [])];
          est.splice(Number(a.dataset.i), 1);
          await Backend.update('metas', id, { estrategias: est });
          break;
        }
        case 'print': window.print(); break;
        case 'csv': downloadCSV(); break;
        case 'backup': { const prev = rep.preset; rep.preset = 'todo'; downloadCSV(); rep.preset = prev; break; }
      }
    } catch (ex) { dataError(ex); }
  });

  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.filter) { filtro[t.dataset.filter] = t.value; render(); return; }
    if (t.dataset.rep) { rep[t.dataset.rep] = t.value; render(); return; }
    if (t.dataset.action === 'toggle-est') {
      const m = D.metas.find(r => r.id === t.dataset.id);
      const est = (m.estrategias || []).map((x, i) => i === Number(t.dataset.i) ? { ...x, hecho: t.checked } : x);
      try { await Backend.update('metas', m.id, { estrategias: est }); } catch (ex) { dataError(ex); }
    }
  });

  document.addEventListener('submit', async e => {
    const f = e.target; const kind = f.dataset.form;
    if (!kind) return;
    e.preventDefault();
    const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    try {
      if (kind === 'ofrendas' || kind === 'gastos') {
        const K = KINDS[kind];
        const monto = Math.round(parseFloat(f.monto.value) * 100) / 100;
        if (!(monto > 0)) { toast('Escribe un monto válido.', true); return; }
        const obj = { fecha: f.fecha.value, monto, [K.field]: f[K.field].value, [K.note]: f[K.note].value.trim() };
        if (editing[kind]) { await Backend.update(kind, editing[kind], obj); editing[kind] = null; toast('Cambios guardados.'); }
        else { await Backend.add(kind, obj); toast(kind === 'ofrendas' ? `Ofrenda de ${money(monto)} guardada.` : `Gasto de ${money(monto)} guardado.`); }
        render();
      } else if (kind === 'metas') {
        const obj = {
          nombre: f.nombre.value.trim(),
          objetivo: Math.round(parseFloat(f.objetivo.value) * 100) / 100,
          inicial: Math.round((parseFloat(f.inicial.value) || 0) * 100) / 100,
          fechaInicio: f.fechaInicio.value, fechaLimite: f.fechaLimite.value
        };
        if (obj.fechaLimite <= obj.fechaInicio) { toast('La fecha límite debe ser posterior a la de inicio.', true); return; }
        if (editing.metas) { await Backend.update('metas', editing.metas, obj); editing.metas = null; toast('Meta actualizada.'); }
        else { await Backend.add('metas', { ...obj, estrategias: [] }); toast('Meta creada.'); }
        render();
      } else if (kind === 'estrategia') {
        const m = D.metas.find(r => r.id === f.dataset.id);
        const texto = f.texto.value.trim(); if (!texto) return;
        await Backend.update('metas', m.id, { estrategias: [...(m.estrategias || []), { texto, hecho: false }] });
      }
    } catch (ex) { dataError(ex); }
    finally { if (btn && btn.isConnected) btn.disabled = false; }
  });
})();
