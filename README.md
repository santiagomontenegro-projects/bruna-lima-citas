# Bruna Lima · Citas

App web (instalable en el móvil) para reservar citas en **Bruna Lima**, estudio de manicura y maquillaje en Calle 3 de Noviembre, 24 · Santander.

**Coste: 0 €.** La web está en GitHub Pages, con despliegue por GitHub Actions. Las reservas, los avisos y el calendario van con Google Apps Script, Google Sheets, Google Calendar y Gmail.

## Cómo funciona

```
Clienta                         Sistema (Apps Script)                 Bruna
───────                         ─────────────────────                 ─────
Elige servicio, día y hora  →   Guarda la solicitud (pendiente)
                                y aparta el hueco
Email «solicitud recibida»  ←                                    →   Email (y Telegram) con
                                                                      [Aceptar] [Rechazar]
                                                                      Pulsa Aceptar
                                Crea el evento en su Calendar   ←
Email «cita confirmada» +   ←   y avisa a la clienta             →   Botón «Avisar por WhatsApp»
invitación de calendario                                              (mensaje ya escrito)
Día antes: email recordatorio ← Activador diario 10:00           →   Resumen de mañana + botones
                                                                      «Recordar por WhatsApp»
Enlace «Cancelar»           →   Libera el hueco y borra el evento →   Aviso de cancelación
```

- **Clientas:** `https://<usuario>.github.io/<repo>/`
- **Bruna (panel):** `https://<usuario>.github.io/<repo>/admin.html`. Ahí ve las solicitudes pendientes y su agenda, y puede aceptar, rechazar, cancelar, bloquear días y escribir por WhatsApp.
- **Datos:** quedan en la hoja de Google «Citas», en la cuenta del estudio. En el repositorio no hay ningún dato de clientas.

## Puesta en marcha (unos 15 minutos)

### 1. Backend en Google (con la cuenta de Gmail del estudio)
1. Crea una hoja de cálculo en Google Sheets llamada «Citas Bruna Lima».
2. Abre **Extensiones → Apps Script**. Pega el contenido de `apps-script/Code.gs`. En **Configuración del proyecto**, marca «Mostrar el archivo de manifiesto» y pega `apps-script/appsscript.json`.
3. Elige la función `instalar` y pulsa **Ejecutar**. Acepta los permisos (hoja, calendario, correo). En el registro aparece la **ADMIN_KEY**: es la clave del panel de Bruna, guárdala.
4. En **Configuración del proyecto → Propiedades del script**, añade:
   | Propiedad | Valor |
   |---|---|
   | `BRUNA_EMAIL` | correo donde Bruna recibe las solicitudes |
   | `STUDIO_WA` | WhatsApp del estudio, p. ej. `34600000000` (opcional) |
   | `TELEGRAM_TOKEN` / `TELEGRAM_CHAT` | opcional: bot de @BotFather y chat_id de Bruna |
   | `CALENDAR_ID` | opcional: si no, se usa el calendario principal |
5. Pulsa **Implementar → Nueva implementación → Aplicación web**, con «Ejecutar como: yo» y «Acceso: cualquier usuario». Copia la URL que termina en `/exec`.
6. Ejecuta `probarAviso` para comprobar que llega el correo (y el Telegram, si lo configuraste).

### 2. Web en GitHub Pages
1. En el repositorio, ve a **Settings → Pages → Source: GitHub Actions**.
2. En **Settings → Secrets and variables → Actions → Variables**, añade:
   - `API_URL`: la URL `/exec` del paso 1.5
   - `STUDIO_WA`: el WhatsApp del estudio (opcional)
3. En **Actions**, abre «Publicar web en GitHub Pages» y pulsa **Run workflow**. Cada push a `web/` vuelve a publicar la web.

### 3. (Opcional) Desplegar el backend también desde GitHub Actions
Ejecuta `npx @google/clasp@2.4.2 login` en tu PC y guarda el contenido de `~/.clasprc.json` como secreto `CLASPRC_JSON`. Añade las variables `SCRIPT_ID` (id del proyecto Apps Script) y `DEPLOYMENT_ID` (id del despliegue web). A partir de ahí, cada cambio en `apps-script/` se publica solo y la URL no cambia.

## Prueba real
1. Abre la web desde el móvil y reserva con **tu** email y tu teléfono.
2. Te llega el email «Hemos recibido tu solicitud». Al `BRUNA_EMAIL` le llega la solicitud con los botones.
3. Pulsa **Aceptar**. La cita aparece en el Google Calendar del estudio y te llega «Tu cita está confirmada ✨», con la invitación de calendario.
4. En la página de aceptación, **Avisar por WhatsApp** abre el chat con tu número y el mensaje de confirmación ya escrito.
5. Prueba **Cancelar la cita** desde el email: el hueco vuelve a quedar libre y Bruna recibe el aviso.

## Personalizar
- **Servicios, precios, duraciones y horario:** `web/config.js`. Los ids y duraciones de `SERVICIOS` y el `HORARIO` de `apps-script/Code.gs` deben coincidir con los de la web.
- **Textos de los emails:** funciones `emailClienta`, `aceptar` y `rechazar` en `Code.gs`.

## Límites gratuitos (cuenta Gmail normal)
- Unos 100 emails al día desde Apps Script, que dan para unas 30–50 citas al día.
- WhatsApp funciona con enlaces de un toque: se abre el chat con el mensaje escrito y se pulsa enviar. Los mensajes automáticos de WhatsApp Business son de pago.

## Privacidad (RGPD)
Antes de abrir la web al público, añade el aviso de privacidad del estudio (responsable, finalidad, plazo de conservación) y enlázalo junto a la casilla de aceptación. Borra las citas antiguas de la hoja de forma periódica.
