/**
 * Bruna Lima · Citas — backend gratuito en Google Apps Script.
 *
 * Flujo:
 *  1. La clienta envía una SOLICITUD desde la web  -> fila "pendiente" en la hoja "Citas".
 *  2. Bruna recibe aviso (Telegram y/o email) con botones Aceptar / Rechazar.
 *  3. Al aceptar: se crea el evento en el Google Calendar de Bruna, la clienta recibe
 *     email de confirmación (e invitación de calendario) y Bruna recibe un enlace de
 *     WhatsApp con el mensaje de confirmación listo para enviar.
 *  4. Cada mañana: resumen del día siguiente a Bruna + recordatorio por email a las clientas.
 *
 * Ajustes en Propiedades del script (Configuración del proyecto > Propiedades del script):
 *  ADMIN_KEY        clave larga para el panel de Bruna y los botones de Aceptar/Rechazar (obligatoria)
 *  BRUNA_EMAIL      email donde Bruna recibe los avisos (opcional si usa Telegram)
 *  TELEGRAM_TOKEN   token del bot de Telegram (opcional)
 *  TELEGRAM_CHAT    chat_id de Bruna en Telegram (opcional)
 *  CALENDAR_ID      calendario donde apuntar las citas (por defecto, el principal de la cuenta)
 *  STUDIO_WA        WhatsApp del estudio, p. ej. 34600000000 (opcional, para los emails)
 *  WEB_URL          URL pública de la web, p. ej. https://usuario.github.io/bruna-lima-citas/
 */

const TZ = 'Europe/Madrid';
const STUDIO = {
  nombre: 'Bruna Lima',
  direccion: 'Calle 3 de Noviembre, 24 · 39011 Santander',
  mapa: 'https://www.google.com/maps/search/?api=1&query=Calle+3+de+Noviembre+24+39011+Santander'
};
// Debe coincidir con los ids de servicio de web/config.js
const SERVICIOS = {
  exp:    { n: 'Manicura express',          min: 30 },
  semi:   { n: 'Semipermanente',            min: 60 },
  gel:    { n: 'Esculpidas en gel',         min: 90 },
  art:    { n: 'Nail art de autor',         min: 105 },
  soc:    { n: 'Maquillaje social',         min: 60 },
  inv:    { n: 'Invitadas y madrinas',      min: 60 },
  pest:   { n: 'Pestañas postizas',         min: 20 },
  prueba: { n: 'Prueba de novia',           min: 90 },
  diab:   { n: 'Maquillaje día B',          min: 120, lead: 30, home: true },
  info:   { n: 'Cita informativa de cursos', min: 30 }
};
// Horario: día de la semana (0 = domingo) -> tramos en minutos
const HORARIO = { 1: [[600, 840], [960, 1200]], 2: [[600, 840], [960, 1200]], 3: [[600, 840], [960, 1200]],
                  4: [[600, 840], [960, 1200]], 5: [[600, 840], [960, 1200]], 6: [[600, 840]] };

const COLS = ['id', 'creada', 'estado', 'dia', 'inicio', 'fin', 'servicio', 'precio', 'nombre', 'telefono',
              'email', 'direccion', 'nota', 'token', 'eventId', 'recordado'];
const ACTIVOS = ['pendiente', 'confirmada', 'bloqueo'];

/* ---------- utilidades ---------- */
const P = k => PropertiesService.getScriptProperties().getProperty(k) || '';
const pad = n => String(n).padStart(2, '0');
const hm = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmtDay = s => { const d = parseDay(s); const t = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; return t.charAt(0).toUpperCase() + t.slice(1); };
const today = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = t => { let d = String(t || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.length === 9) d = '34' + d; return d; };
const waLink = (tel, msg) => 'https://wa.me/' + digits(tel) + '?text=' + encodeURIComponent(msg);
const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const page = (titulo, cuerpo) => HtmlService.createHtmlOutput(
  `<meta name="viewport" content="width=device-width,initial-scale=1"><div style="font:17px/1.6 system-ui,sans-serif;max-width:460px;margin:40px auto;padding:24px;color:#2b1d1a;background:#fbf4f1;border-radius:20px">
   <h1 style="font:400 34px Georgia,serif;margin:0 0 12px">${titulo}</h1>${cuerpo}</div>`).setTitle(titulo);
const isAdmin = k => P('ADMIN_KEY') && k === P('ADMIN_KEY');

function sheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Citas');
  if (!sh) { sh = ss.insertSheet('Citas'); sh.appendRow(COLS); sh.setFrozenRows(1); }
  return sh;
}
function rows() {
  const v = sheet().getDataRange().getValues(); v.shift();
  return v.map((r, i) => { const o = { _row: i + 2 }; COLS.forEach((c, j) => o[c] = r[j]); o.dia = typeof o.dia === 'string' ? o.dia : Utilities.formatDate(new Date(o.dia), TZ, 'yyyy-MM-dd'); o.inicio = +o.inicio; o.fin = +o.fin; return o; });
}
function setCols(r, obj) { const sh = sheet(); Object.keys(obj).forEach(k => sh.getRange(r._row, COLS.indexOf(k) + 1).setValue(obj[k])); }
function find(id) { return rows().find(r => r.id === id); }

/* ---------- avisos a Bruna ---------- */
function telegram(text, botones) {
  const tk = P('TELEGRAM_TOKEN'), chat = P('TELEGRAM_CHAT');
  if (!tk || !chat) return;
  const body = { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (botones) body.reply_markup = { inline_keyboard: botones };
  UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/sendMessage',
    { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
}
function emailBruna(asunto, html) { if (P('BRUNA_EMAIL')) MailApp.sendEmail({ to: P('BRUNA_EMAIL'), subject: asunto, htmlBody: html, name: 'Citas ' + STUDIO.nombre }); }
function decideUrl(c, d) { return ScriptApp.getService().getUrl() + '?a=decidir&id=' + encodeURIComponent(c.id) + '&d=' + d + '&k=' + encodeURIComponent(P('ADMIN_KEY')); }
function resumen(c) { return `${c.servicio} · ${fmtDay(c.dia)} · ${hm(c.inicio)}–${hm(c.fin)}`; }

function avisarSolicitud(c) {
  const lineas = [`<b>Nueva solicitud de cita</b>`, resumen(c), `👤 ${c.nombre} · ${c.telefono}`,
    c.email ? `✉️ ${c.email}` : '', c.direccion ? `📍 ${c.direccion}` : '', c.nota ? `📝 ${c.nota}` : ''].filter(Boolean);
  telegram(lineas.map(esc).join('\n').replace(/&lt;(\/?)b&gt;/g, '<$1b>'),
    [[{ text: '✅ Aceptar', url: decideUrl(c, 'ok') }, { text: '❌ Rechazar', url: decideUrl(c, 'no') }],
     [{ text: '💬 WhatsApp a la clienta', url: waLink(c.telefono, `Hola ${c.nombre}, soy Bruna. He recibido tu solicitud de ${c.servicio} para el ${fmtDay(c.dia)} a las ${hm(c.inicio)}.`) }]]);
  emailBruna('Nueva solicitud: ' + c.nombre + ' · ' + fmtDay(c.dia) + ' ' + hm(c.inicio),
    `<p>${esc(resumen(c))}</p><p>${esc(c.nombre)} · ${esc(c.telefono)} ${esc(c.email)}<br>${esc(c.direccion)}<br>${esc(c.nota)}</p>
     <p><a href="${decideUrl(c, 'ok')}">✅ Aceptar</a> &nbsp; <a href="${decideUrl(c, 'no')}">❌ Rechazar</a></p>`);
}

/* ---------- emails a la clienta ---------- */
function emailClienta(c, asunto, intro) {
  if (!c.email) return;
  const cancelar = ScriptApp.getService().getUrl() + '?a=cancelar&id=' + encodeURIComponent(c.id) + '&t=' + c.token;
  const wa = P('STUDIO_WA') ? `<p><a href="https://wa.me/${digits(P('STUDIO_WA'))}">Escríbenos por WhatsApp</a></p>` : '';
  MailApp.sendEmail({ to: c.email, name: STUDIO.nombre, subject: asunto, htmlBody:
    `<div style="font:16px/1.6 Arial,sans-serif;color:#2b1d1a;max-width:520px">
     <h2 style="font:400 28px Georgia,serif">${esc(STUDIO.nombre)}</h2><p>${esc(intro)}</p>
     <p style="background:#f3e4df;padding:14px 18px;border-radius:12px"><b>${esc(c.servicio)}</b><br>${esc(fmtDay(c.dia))} · ${hm(c.inicio)}<br>
     ${c.direccion ? 'A domicilio: ' + esc(c.direccion) : `<a href="${STUDIO.mapa}">${esc(STUDIO.direccion)}</a>`}</p>
     ${wa}<p style="font-size:14px;color:#7d6560">¿No puedes venir? <a href="${cancelar}">Cancelar la cita</a></p></div>` });
}

/* ---------- reglas de reserva ---------- */
function validar(b) {
  const s = SERVICIOS[b.svc]; if (!s) return 'Servicio no válido';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.dia)) return 'Fecha no válida';
  const min = addDays(today(), s.lead || 0); if (b.dia < min) return 'Esa fecha ya no está disponible';
  if (b.dia > addDays(today(), 400)) return 'Fecha demasiado lejana';
  const tramos = HORARIO[parseDay(b.dia).getDay()] || [];
  const ini = +b.inicio, fin = ini + s.min;
  if (!tramos.some(([a, z]) => ini >= a && fin <= z) || ini % 15) return 'Hora fuera del horario';
  if (!b.nombre || String(b.nombre).trim().length < 2) return 'Falta el nombre';
  if (digits(b.telefono).length < 10) return 'Teléfono no válido';
  if (s.home && String(b.direccion || '').trim().length < 5) return 'Falta la dirección del evento';
  if (!b.rgpd) return 'Falta aceptar la política de datos';
  return '';
}
function ocupado(dia, ini, fin, salvoId) { return rows().some(r => r.dia === dia && ACTIVOS.includes(r.estado) && r.id !== salvoId && ini < r.fin && fin > r.inicio); }

/* ---------- API ---------- */
function doGet(e) {
  const p = e.parameter, a = p.a;
  if (a === 'huecos') {         // sin datos personales
    const desde = p.desde || today(), hasta = p.hasta || addDays(desde, 60);
    return json({ ok: true, ocupado: rows().filter(r => ACTIVOS.includes(r.estado) && r.dia >= desde && r.dia <= hasta).map(r => ({ dia: r.dia, inicio: r.inicio, fin: r.fin })) });
  }
  if (a === 'estado') {         // la clienta consulta sus citas con id+token
    const pares = String(p.q || '').split(',').map(x => x.split(':'));
    const todas = rows();
    return json({ ok: true, citas: pares.map(([id, t]) => todas.find(r => r.id === id && r.token === t)).filter(Boolean)
      .map(r => ({ id: r.id, estado: r.estado, dia: r.dia, inicio: r.inicio, fin: r.fin, servicio: r.servicio })) });
  }
  if (a === 'cancelar') {
    const c = find(p.id);
    if (!c || c.token !== p.t) return page('Enlace no válido', '<p>No encontramos esta cita.</p>');
    if (c.estado === 'cancelada') return page('Cita cancelada', '<p>Esta cita ya estaba cancelada.</p>');
    if (p.ok !== '1') return page('¿Cancelar la cita?', `<p>${esc(resumen(c))}</p><p><a style="display:inline-block;padding:12px 22px;background:#2b1d1a;color:#fff;border-radius:30px;text-decoration:none" href="?a=cancelar&id=${encodeURIComponent(c.id)}&t=${c.token}&ok=1">Sí, cancelar</a></p>`);
    cancelarCita(c, 'clienta');
    return page('Cita cancelada', '<p>Hemos liberado tu hueco. ¡Esperamos verte pronto!</p>');
  }
  if (a === 'decidir') {        // botones de Bruna en Telegram/email
    if (!isAdmin(p.k)) return page('Sin permiso', '<p>Enlace no válido.</p>');
    const c = find(p.id); if (!c) return page('No encontrada', '<p>La cita no existe.</p>');
    if (c.estado !== 'pendiente') return page('Ya gestionada', `<p>Esta cita está <b>${esc(c.estado)}</b>.</p>`);
    const r = p.d === 'ok' ? aceptar(c) : rechazar(c);
    return page(p.d === 'ok' ? 'Cita aceptada' : 'Cita rechazada', `<p>${esc(resumen(c))}<br>${esc(c.nombre)}</p>` +
      (r.wa ? `<p><a style="display:inline-block;padding:12px 22px;background:#1f8f5a;color:#fff;border-radius:30px;text-decoration:none" href="${r.wa}">Avisar por WhatsApp</a></p>` : ''));
  }
  if (a === 'panel') {
    if (!isAdmin(p.k)) return json({ ok: false, error: 'Clave incorrecta' });
    const desde = addDays(today(), -1);
    return json({ ok: true, citas: rows().filter(r => r.dia >= desde && r.estado !== 'cancelada' && r.estado !== 'rechazada')
      .map(r => { const o = Object.assign({}, r); delete o._row; delete o.token; return o; }) });
  }
  return json({ ok: true, servicio: STUDIO.nombre });
}

function doPost(e) {
  let b; try { b = JSON.parse(e.postData.contents); } catch (er) { return json({ ok: false, error: 'Petición no válida' }); }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (b.a === 'reservar') {
      if (b.web) return json({ ok: true });            // honeypot anti-spam
      const err = validar(b); if (err) return json({ ok: false, error: err });
      const s = SERVICIOS[b.svc], ini = +b.inicio, fin = ini + s.min;
      if (ocupado(b.dia, ini, fin)) return json({ ok: false, error: 'Esa hora se acaba de ocupar. Elige otra.' });
      const c = { id: b.dia + '-' + hm(ini).replace(':', '') + '-' + Utilities.getUuid().slice(0, 6), creada: new Date(), estado: 'pendiente',
        dia: b.dia, inicio: ini, fin, servicio: s.n, precio: b.precio || '', nombre: String(b.nombre).trim().slice(0, 80),
        telefono: String(b.telefono).trim().slice(0, 25), email: String(b.email || '').trim().slice(0, 120),
        direccion: String(b.direccion || '').trim().slice(0, 200), nota: String(b.nota || '').trim().slice(0, 500),
        token: Utilities.getUuid().replace(/-/g, ''), eventId: '', recordado: '' };
      sheet().getRange(sheet().getLastRow() + 1, 1, 1, COLS.length).setNumberFormat('@').setValues([COLS.map(k => k === 'creada' ? Utilities.formatDate(c.creada, TZ, 'yyyy-MM-dd HH:mm') : c[k])]);
      avisarSolicitud(c);
      emailClienta(c, 'Hemos recibido tu solicitud de cita', 'Gracias por reservar. Bruna revisará tu solicitud y te confirmará la cita en breve.');
      return json({ ok: true, id: c.id, token: c.token, estado: c.estado });
    }
    // ---- acciones del panel de Bruna ----
    if (!isAdmin(b.k)) return json({ ok: false, error: 'Clave incorrecta' });
    if (b.a === 'decidir') {
      const c = find(b.id); if (!c || c.estado !== 'pendiente') return json({ ok: false, error: 'La cita ya no está pendiente' });
      return json(Object.assign({ ok: true }, b.d === 'ok' ? aceptar(c) : rechazar(c)));
    }
    if (b.a === 'cancelar') { const c = find(b.id); if (c) cancelarCita(c, 'estudio'); return json({ ok: true }); }
    if (b.a === 'bloquear') {   // bloquear un tramo o un día entero (vacaciones, formación…)
      const ini = b.inicio != null ? +b.inicio : 0, fin = b.fin != null ? +b.fin : 1440;
      sheet().appendRow(COLS.map(k => ({ id: 'bloqueo-' + Utilities.getUuid().slice(0, 8), creada: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), estado: 'bloqueo',
        dia: b.dia, inicio: ini, fin, servicio: b.motivo || 'Bloqueado', nombre: 'Estudio' }[k] ?? '')));
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Acción desconocida' });
  } finally { lock.releaseLock(); }
}

/* ---------- acciones ---------- */
function calendario() { return P('CALENDAR_ID') ? CalendarApp.getCalendarById(P('CALENDAR_ID')) : CalendarApp.getDefaultCalendar(); }
function aceptar(c) {
  const d = parseDay(c.dia), ini = new Date(d), fin = new Date(d);
  ini.setHours(0, c.inicio); fin.setHours(0, c.fin);
  const opt = { description: `${c.nombre} · ${c.telefono}\n${c.email}\n${c.nota}\nWhatsApp: ${waLink(c.telefono, 'Hola ' + c.nombre + ',')}`,
                location: c.direccion || STUDIO.direccion };
  if (c.email) { opt.guests = c.email; opt.sendInvites = true; }
  const ev = calendario().createEvent(`${c.servicio} · ${c.nombre}`, ini, fin, opt);
  ev.addPopupReminder(60);
  setCols(c, { estado: 'confirmada', eventId: ev.getId() });
  emailClienta(c, 'Tu cita está confirmada ✨', '¡Tu cita está confirmada! Te esperamos.');
  const wa = waLink(c.telefono, `Hola ${c.nombre}, tu cita de ${c.servicio} el ${fmtDay(c.dia)} a las ${hm(c.inicio)} está confirmada. ${c.direccion ? '' : 'Te esperamos en ' + STUDIO.direccion + '. '}¡Gracias! Bruna`);
  return { estado: 'confirmada', wa };
}
function rechazar(c) {
  setCols(c, { estado: 'rechazada' });
  emailClienta(c, 'Sobre tu solicitud de cita', 'Lo sentimos, no podemos atenderte en ese horario. Elige otro hueco en la web o escríbenos y lo buscamos juntas.');
  return { estado: 'rechazada', wa: waLink(c.telefono, `Hola ${c.nombre}, soy Bruna. Lo siento, el ${fmtDay(c.dia)} a las ${hm(c.inicio)} no puedo atenderte. ¿Te viene bien otro día?`) };
}
function cancelarCita(c, quien) {
  if (c.eventId) { try { calendario().getEventById(c.eventId).deleteEvent(); } catch (er) {} }
  setCols(c, { estado: 'cancelada' });
  if (quien === 'clienta') {
    telegram(esc(`Cita cancelada por la clienta\n${resumen(c)}\n${c.nombre} · ${c.telefono}`));
    emailBruna('Cancelada: ' + c.nombre + ' · ' + fmtDay(c.dia), `<p>${esc(resumen(c))}<br>${esc(c.nombre)} · ${esc(c.telefono)}</p>`);
  } else emailClienta(c, 'Tu cita ha sido cancelada', 'Tu cita ha sido cancelada desde el estudio. Escríbenos para buscar otro hueco.');
}

/* ---------- tareas diarias (activador por tiempo, ver instalar()) ---------- */
function resumenDiario() {
  const manana = addDays(today(), 1);
  const citas = rows().filter(r => r.dia === manana && r.estado === 'confirmada').sort((a, b) => a.inicio - b.inicio);
  const pend = rows().filter(r => r.estado === 'pendiente' && r.dia >= today());
  citas.forEach(c => { if (!c.recordado) { emailClienta(c, 'Recordatorio: mañana tienes cita', 'Te recordamos tu cita de mañana.'); setCols(c, { recordado: 'sí' }); } });
  if (!citas.length && !pend.length) return;
  let t = `<b>Mañana · ${esc(fmtDay(manana))}</b>\n` + (citas.length ? citas.map(c => `${hm(c.inicio)} ${esc(c.servicio)} · ${esc(c.nombre)}`).join('\n') : 'Sin citas');
  if (pend.length) t += `\n\n⏳ ${pend.length} solicitud(es) pendiente(s) de aceptar`;
  telegram(t, citas.map(c => [{ text: `💬 Recordar a ${c.nombre}`, url: waLink(c.telefono, `Hola ${c.nombre}, te recuerdo tu cita de mañana a las ${hm(c.inicio)} (${c.servicio}). ¡Te espero! Bruna`) }]));
  emailBruna('Agenda de mañana', `<p>${citas.map(c => esc(hm(c.inicio) + ' ' + c.servicio + ' · ' + c.nombre + ' · ' + c.telefono)).join('<br>') || 'Sin citas'}</p>` +
    (pend.length ? `<p>${pend.length} solicitud(es) pendiente(s).</p>` : ''));
}

/** Ejecutar UNA vez desde el editor: crea la hoja y el activador diario de las 10:00. */
function instalar() {
  sheet();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'resumenDiario').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('resumenDiario').timeBased().atHour(10).everyDays(1).inTimezone(TZ).create();
  if (!P('ADMIN_KEY')) PropertiesService.getScriptProperties().setProperty('ADMIN_KEY', Utilities.getUuid().replace(/-/g, ''));
  Logger.log('Listo. ADMIN_KEY = ' + P('ADMIN_KEY'));
}

/** Prueba rápida del aviso a Bruna. */
function probarAviso() { telegram('✅ El bot de citas de Bruna Lima funciona.'); emailBruna('Prueba de avisos', '<p>Los avisos funcionan.</p>'); }
