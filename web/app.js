{
const CFG = window.BL_CONFIG || {};
const API = /^https:\/\//.test(CFG.API_URL || '') ? CFG.API_URL : '';
const SERV = CFG.SERVICIOS || [], HOURS = CFG.HORARIO || {};
const CATS = [
 {id:'unas',n:'Uñas',h:'Manicura cuidada al detalle, del nude más natural al nail art.',ic:'<path d="M12 21c-2.5 0-3-3-3-7s1.5-8 3-9c1.5 1 3 5 3 9s-.5 7-3 7z"/><path d="M10.5 8.5c.5-1 1-1.5 1.5-2"/>'},
 {id:'maq',n:'Makeup',h:'Maquillaje que realza tu belleza natural para cada ocasión.',ic:'<path d="M9 21h6l-1-9h-4z"/><path d="M10 12l1-7c.3-1.5 1.7-1.5 2 0l1 7"/>'},
 {id:'novia',n:'Novias',h:'Prueba en el estudio y el día B contigo hasta la sesión de fotos.',ic:'<path d="M12 4l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 12.2 8.8 13.9l.6-3.6L6.8 7.8l3.6-.5z"/><path d="M7 20c1.5-2.5 3-3.5 5-3.5s3.5 1 5 3.5"/>'},
 {id:'curso',n:'Cursos',h:'Formación presencial en manicura y maquillaje. Reserva una cita informativa.',ic:'<path d="M3 9l9-4 9 4-9 4z"/><path d="M7 11v5c3 2 7 2 10 0v-5"/>'}
];
const STEP = 30, DAYS = 35;
const TONES = ['#f1d3cb','#e3a7a9','#c97f8c','#a3475f','#7a2740','#d9b48a','#b38b52','#eac0c6','#f7e4dc'];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const hm = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const fmtDay = s => parse(s).toLocaleDateString('es-ES', {weekday:'long', day:'numeric', month:'long'});
const price = p => p ? p + ' €' : 'Gratis';
const LS = {get(k,f){try{return JSON.parse(localStorage.getItem(k)) ?? f}catch(e){return f}}, set(k,v){try{localStorage.setItem(k, JSON.stringify(v))}catch(e){}}};
const digits = t => { let d = String(t || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.length === 9) d = '34' + d; return d; };
const waLink = (tel, msg) => { const d = digits(tel); return d.length >= 10 ? 'https://wa.me/' + d + '?text=' + encodeURIComponent(msg) : ''; };
const studioWa = /^\d{9,15}$/.test(digits(CFG.STUDIO_WA)) ? CFG.STUDIO_WA : '';

async function api(params, body) {
  if (!API) throw new Error('La web aún no está conectada al sistema de citas (falta API_URL).');
  const url = API + '?' + new URLSearchParams(params || {});
  const r = body ? await fetch(API, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify(body)}) : await fetch(url);
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Error'); return j;
}

/* abanico de tonos */
$('#fan').innerHTML = TONES.map((c, i) => `<g class="tip" style="transform:rotate(${-64 + i * 16}deg);animation-delay:${i * 40}ms"><use href="#nail" transform="translate(170 300) scale(1.55)" fill="${c}"/><use href="#nail" transform="translate(166 296) scale(.35 1.1)" fill="url(#g-shine)" opacity=".7"/></g>`).join('');

let cat = 'unas', sel = {svc:null, day:null, t:null}, busy = [], busyRange = '', mine = LS.get('bl-mias', []), lastAppt = null;
const svcObj = () => SERV.find(s => s.id === sel.svc);

/* WhatsApp del estudio */
document.querySelectorAll('[data-wa-studio]').forEach(a => { const l = waLink(studioWa, 'Hola Bruna, me gustaría información sobre vuestros servicios.'); a.classList.toggle('hide', !l); if (l) a.href = l; });

/* categorías y servicios */
function renderCats() {
  $('#hl').innerHTML = CATS.map(c => `<button type="button" data-c="${c.id}" aria-pressed="${c.id === cat}"><span class="ring"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">${c.ic}</svg></i></span>${c.n}</button>`).join('');
  $('#catHint').textContent = CATS.find(c => c.id === cat).h;
  $('#svc').innerHTML = SERV.filter(s => s.cat === cat).map(s => `<button type="button" data-s="${s.id}" aria-pressed="${s.id === sel.svc}"><b>${esc(s.n)}</b><small>${esc(s.d)}</small><span class="pr">${price(s.p)}<span>${s.min} min</span></span></button>`).join('');
}
$('#hl').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; renderCats(); go('reservar'); $('#v-reservar').scrollIntoView({behavior:'smooth'}); });
$('#svc').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sel.svc = b.dataset.s; sel.t = null;
  $('#svc').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  const s = svcObj(); $('#domi').classList.toggle('hide', !s.home);
  if (s.lead && sel.day && sel.day < startDay()) sel.day = null;
  renderDays(); renderSlots(); renderSum(); });

const startDay = () => { const s = svcObj(), d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + ((s && s.lead) || 0)); return ymd(d); };
function renderDays() {
  const s = svcObj(), start = parse(startDay()), out = [];
  for (let i = 0; i < DAYS; i++) { const d = new Date(start); d.setDate(start.getDate() + i); const open = !!HOURS[d.getDay()];
    out.push(`<button type="button" data-d="${ymd(d)}" ${open ? '' : 'disabled'} aria-pressed="${sel.day === ymd(d)}"><small>${d.toLocaleDateString('es-ES',{weekday:'short'}).replace('.','')}</small><b>${d.getDate()}</b><small>${d.toLocaleDateString('es-ES',{month:'short'}).replace('.','')}</small></button>`); }
  $('#days').innerHTML = out.join('');
  if (!sel.day) { const f = $('#days button:not(:disabled)'); if (f) { sel.day = f.dataset.d; f.setAttribute('aria-pressed','true'); } }
  $('#month').textContent = sel.day ? fmtDay(sel.day) : '';
  $('#lead').textContent = s && s.lead ? 'Para el día B se reserva con al menos un mes de antelación.' : 'Toca un día y elige la hora que mejor te venga.';
  loadBusy(start);
}
async function loadBusy(start) {
  const end = new Date(start); end.setDate(start.getDate() + DAYS); const key = ymd(start) + ymd(end);
  if (key === busyRange || !API) return; busyRange = key;
  try { const j = await api({a:'huecos', desde: ymd(start), hasta: ymd(end)}); busy = j.ocupado || []; renderSlots(); }
  catch (e) { busyRange = ''; }
}
$('#days').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; sel.day = b.dataset.d; sel.t = null;
  $('#days').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#month').textContent = fmtDay(sel.day); renderSlots(); renderSum(); });

function renderSlots() {
  const box = $('#slots'), s = svcObj();
  if (!s) { box.innerHTML = '<p class="empty">Elige primero un servicio para ver las horas libres.</p>'; return; }
  if (!sel.day) { box.innerHTML = ''; return; }
  const d = parse(sel.day), now = new Date(), taken = busy.filter(b => b.dia === sel.day), out = [];
  for (const [a, z] of HOURS[d.getDay()] || []) for (let m = a * 60; m + s.min <= z * 60; m += STEP) {
    const past = sel.day === ymd(now) && m <= now.getHours() * 60 + now.getMinutes() + 60;
    const clash = taken.some(b => m < b.fin && m + s.min > b.inicio);
    out.push(`<button type="button" data-t="${m}" ${past || clash ? 'disabled' : ''} aria-pressed="${sel.t === m}">${hm(m)}</button>`); }
  box.innerHTML = out.length ? out.join('') : '<p class="empty">No quedan horas libres este día.</p>';
}
$('#slots').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; sel.t = +b.dataset.t;
  $('#slots').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderSum(); });

/* formulario */
function valid() { const s = svcObj(); return s && sel.day && sel.t != null && $('#f-nom').value.trim().length > 1 && digits($('#f-tel').value).length >= 10
  && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test($('#f-mail').value.trim()) && (!s.home || $('#f-dir').value.trim().length > 4) && $('#f-rgpd').checked; }
function renderSum() { const s = svcObj();
  $('#sum').innerHTML = `<div><span>Servicio</span><b>${s ? esc(s.n) : '—'}</b></div><div><span>Cuándo</span><b>${sel.day && sel.t != null ? esc(fmtDay(sel.day)) + ' · ' + hm(sel.t) : '—'}</b></div><div><span>Precio orientativo</span><b>${s ? price(s.p) : '—'}</b></div>`;
  $('#go').disabled = !valid(); }
['input','change'].forEach(ev => $('#form').addEventListener(ev, renderSum));
{ const p = LS.get('bl-perfil', {}); $('#f-nom').value = p.n || ''; $('#f-tel').value = p.t || ''; $('#f-mail').value = p.m || ''; }

$('#form').addEventListener('submit', async e => {
  e.preventDefault(); $('#err').textContent = ''; if (!valid()) return;
  const s = svcObj();
  const body = {a:'reservar', svc: s.id, precio: s.p, dia: sel.day, inicio: sel.t, nombre: $('#f-nom').value.trim(), telefono: $('#f-tel').value.trim(),
    email: $('#f-mail').value.trim(), direccion: s.home ? $('#f-dir').value.trim() : '', nota: $('#f-nota').value.trim(), rgpd: true, web: $('#f-web').value};
  $('#go').disabled = true; $('#go').textContent = 'Enviando…';
  try {
    const j = await api(null, body);
    const c = {id: j.id, token: j.token, estado: j.estado, dia: body.dia, inicio: body.inicio, fin: body.inicio + s.min, servicio: s.n};
    mine = [...mine, c]; LS.set('bl-mias', mine); LS.set('bl-perfil', {n: body.nombre, t: body.telefono, m: body.email});
    busy.push({dia: c.dia, inicio: c.inicio, fin: c.fin}); lastAppt = Object.assign({}, c, body);
    $('#okTxt').textContent = `${s.n}, ${fmtDay(c.dia)} a las ${hm(c.inicio)}. Te hemos enviado un email a ${body.email}. Cuando Bruna la acepte, recibirás la confirmación en ese correo.`;
    const w = waLink(studioWa, `Hola Bruna, acabo de solicitar ${s.n} el ${fmtDay(c.dia)} a las ${hm(c.inicio)}. Soy ${body.nombre}.`);
    $('#okWa').classList.toggle('hide', !w); if (w) $('#okWa').href = w;
    sel.t = null; $('#f-nota').value = ''; go('ok');
  } catch (er) { $('#err').textContent = er.message || 'No se pudo enviar. Inténtalo de nuevo.'; busyRange = ''; loadBusy(parse(startDay())); }
  $('#go').textContent = 'Enviar solicitud'; renderSlots(); renderSum();
});

/* mis citas */
const ESTADO = {pendiente:'Pendiente de confirmar', confirmada:'Confirmada', rechazada:'No disponible', cancelada:'Cancelada'};
function renderMis() {
  const u = mine.filter(c => c.dia >= ymd(new Date()) && c.estado !== 'cancelada').sort((x, y) => (x.dia + pad(x.inicio)).localeCompare(y.dia + pad(y.inicio)));
  $('#mis').innerHTML = u.length ? u.map(c => { const d = parse(c.dia); return `<div class="appt"><div class="when"><b>${d.getDate()}</b><small>${esc(d.toLocaleDateString('es-ES',{month:'short'}).replace('.',''))}</small></div>
    <div><div class="tt">${esc(c.servicio)}</div><div class="t">${hm(c.inicio)} · ${esc(ESTADO[c.estado] || c.estado)}</div></div>
    ${c.estado === 'rechazada' ? '' : `<a class="mini" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener" href="${esc(API + '?a=cancelar&id=' + encodeURIComponent(c.id) + '&t=' + c.token)}">Cancelar</a>`}</div>`; }).join('')
    : '<p class="empty">Aún no tienes citas en este dispositivo. Tu primera reserva aparecerá aquí.</p>';
}
async function refreshMis() {
  if (!mine.length || !API) return renderMis();
  try { const j = await api({a:'estado', q: mine.map(c => c.id + ':' + c.token).join(',')});
    mine = mine.map(c => Object.assign(c, (j.citas || []).find(x => x.id === c.id) || {})); LS.set('bl-mias', mine); } catch (e) {}
  renderMis();
}

/* navegación */
const VIEWS = ['reservar', 'ok', 'mis', 'info'];
function go(v) { if (!VIEWS.includes(v)) v = 'reservar';
  VIEWS.forEach(x => $('#v-' + x).classList.toggle('hide', x !== v));
  const tab = v === 'ok' ? 'reservar' : v;
  document.querySelectorAll('.tabs button').forEach(b => { if (b.dataset.go === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (v !== 'ok' && location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  if (v === 'mis') refreshMis();
  if (v !== 'reservar') $('#v-' + v).scrollIntoView(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { e.preventDefault(); go(b.dataset.go); } });
addEventListener('hashchange', () => go(location.hash.slice(1)));

if (!API) $('#err').textContent = 'Modo vista previa: la web aún no está conectada al sistema de citas.';
renderCats(); renderDays(); renderSlots(); renderSum(); renderMis(); go(location.hash.slice(1) || 'reservar');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
