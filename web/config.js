// Ajustes del estudio. GitHub Actions sustituye __API_URL__ y __STUDIO_WA__ al publicar
// (variables del repositorio API_URL y STUDIO_WA). También puedes escribirlos aquí a mano.
window.BL_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxyhvtKOeVTx62qgHhXsC_2KZ4j4gb_-4wFEWfbbqwNC5deD_UAbUqkkfyg2-capDSZ/exec',      // URL /exec del despliegue de Apps Script
  STUDIO_WA: '__STUDIO_WA__',  // WhatsApp del estudio, p. ej. 34600000000
  // Servicios: los ids deben coincidir con SERVICIOS en apps-script/Code.gs
  SERVICIOS: [
    { id: 'exp',    cat: 'unas',  n: 'Manicura express',          d: 'Limado, cutículas y esmalte tradicional',   min: 30,  p: 15 },
    { id: 'semi',   cat: 'unas',  n: 'Semipermanente',            d: 'Brillo de 2–3 semanas, retirada incluida',  min: 60,  p: 25 },
    { id: 'gel',    cat: 'unas',  n: 'Esculpidas en gel',         d: 'Forma y largo a medida',                    min: 90,  p: 40 },
    { id: 'art',    cat: 'unas',  n: 'Nail art de autor',         d: 'Diseño personalizado, trae tu referencia',  min: 105, p: 50 },
    { id: 'soc',    cat: 'maq',   n: 'Maquillaje social',         d: 'Eventos, fotos y celebraciones',            min: 60,  p: 50 },
    { id: 'inv',    cat: 'maq',   n: 'Invitadas y madrinas',      d: 'Look elegante y de larga duración',         min: 60,  p: 55 },
    { id: 'pest',   cat: 'maq',   n: 'Pestañas postizas',         d: 'Como extra o servicio único',               min: 20,  p: 15 },
    { id: 'prueba', cat: 'novia', n: 'Prueba de novia',           d: 'Diseñamos juntas tu look en el estudio',    min: 90,  p: 80 },
    { id: 'diab',   cat: 'novia', n: 'Maquillaje día B',          d: 'A domicilio · te acompaña hasta las fotos', min: 120, p: 200, lead: 30, home: true },
    { id: 'info',   cat: 'curso', n: 'Cita informativa de cursos', d: 'Programa, fechas 2027 y plazas',            min: 30,  p: 0 }
  ],
  // Día de la semana (0 = domingo) -> tramos [inicio, fin] en horas
  HORARIO: { 1: [[10, 14], [16, 20]], 2: [[10, 14], [16, 20]], 3: [[10, 14], [16, 20]], 4: [[10, 14], [16, 20]], 5: [[10, 14], [16, 20]], 6: [[10, 14]] }
};
