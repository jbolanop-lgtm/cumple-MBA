/**
 * Cumpleaños MBA IUB · Notificaciones push programadas
 * Corre todos los días a las 7:00 a. m. (hora de Colombia), busca quién cumple hoy
 * y quién cumple mañana, y envía la notificación a todos los equipos registrados
 * en la colección "tokens". Requiere el plan Blaze de Firebase.
 */
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();
const TZ = "America/Bogota";
// Cambia esto por la URL donde publiques la app (Firebase Hosting, GitHub Pages, etc.)
const APP_URL = "https://cumple-mba.web.app/";

function fechaColombia(sumarDias = 0) {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(Date.now() + sumarDias * 864e5)).split("-").map(Number);
  return { month: partes[1] - 1, day: partes[2] }; // month 0-11 como lo guarda la app
}

async function cumplenEn(f) {
  const snap = await db.collection("cumpleaños").where("month", "==", f.month).where("day", "==", f.day).get();
  return snap.docs.map((d) => d.data().name).filter(Boolean);
}

async function enviarATodos(title, body, link) {
  const snap = await db.collection("tokens").get();
  const tokens = snap.docs.map((d) => d.id);
  if (!tokens.length) { logger.info("No hay equipos registrados"); return { enviados: 0 }; }
  let enviados = 0;
  for (let i = 0; i < tokens.length; i += 500) {
    const lote = tokens.slice(i, i + 500);
    const res = await admin.messaging().sendEachForMulticast({
      tokens: lote,
      notification: { title, body },
      webpush: {
        notification: { icon: "icons/icon-192.png", badge: "icons/badge.png", tag: "cumple-" + new Date().toISOString().slice(0, 10) },
        fcmOptions: { link }
      }
    });
    enviados += res.successCount;
    // Borra los equipos que desinstalaron la app o revocaron el permiso
    const borrar = [];
    res.responses.forEach((r, idx) => {
      const code = r.error?.code || "";
      if (code.includes("registration-token-not-registered") || code.includes("invalid-registration-token") || code.includes("invalid-argument")) {
        borrar.push(db.collection("tokens").doc(lote[idx]).delete());
      }
    });
    await Promise.all(borrar);
  }
  return { enviados, total: tokens.length };
}

async function procesar() {
  const hoy = await cumplenEn(fechaColombia(0));
  const manana = await cumplenEn(fechaColombia(1));
  const out = {};
  if (hoy.length) {
    out.hoy = await enviarATodos(
      "🎂 ¡Hoy hay cumpleaños en el MBA!",
      `${hoy.join(", ")} ${hoy.length > 1 ? "cumplen" : "cumple"} años hoy. Toca para felicitar en el grupo de WhatsApp.`,
      APP_URL + "?felicitar=1");
  }
  if (manana.length) {
    out.manana = await enviarATodos(
      "🎈 Mañana es el cumpleaños de…",
      `${manana.join(", ")}. ¡Ve preparando la felicitación!`,
      APP_URL);
  }
  logger.info("Resultado", { hoy, manana, out });
  return { hoy, manana, out };
}

exports.avisoCumpleanos = onSchedule({ schedule: "0 7 * * *", timeZone: TZ, region: "us-central1" }, async () => { await procesar(); });

// Prueba manual: abre https://<región>-cumple-mba.cloudfunctions.net/probarAviso?clave=TU_CLAVE
// Cambia la clave antes de desplegar para que nadie más pueda disparar envíos.
const CLAVE_PRUEBA = "cambia-esta-clave";
exports.probarAviso = onRequest({ region: "us-central1" }, async (req, res) => {
  if (req.query.clave !== CLAVE_PRUEBA) { res.status(403).send("Clave incorrecta"); return; }
  if (req.query.forzar) {
    res.json(await enviarATodos("🔔 Prueba · Cumpleaños MBA", "Si ves esto con la app cerrada, las notificaciones push funcionan.", APP_URL));
    return;
  }
  res.json(await procesar());
});
