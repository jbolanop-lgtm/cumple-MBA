# Cumpleaños MBA IUB · PWA v2.0.0

## Archivos
| Archivo | Para qué sirve |
|---|---|
| `index.html` | La app (tablero, calendario, formulario con WhatsApp, botones Instalar / Actualizar / Notificaciones) |
| `manifest.json` | Hace la app instalable (nombre, ícono, colores) |
| `sw.js` | Service Worker: caché sin conexión, notificaciones push y revisión periódica |
| `icons/` | Íconos generados desde tu logo |
| `functions/` | Función programada que envía las push todos los días a las 7:00 a. m. (hora Colombia) |
| `firebase.json` | Configuración de Hosting y Functions |

## 1. Clave VAPID (obligatoria para push)
1. Consola Firebase → ⚙ Configuración del proyecto → **Cloud Messaging**.
2. En **Certificados push web**, pulsa **Generar par de claves**.
3. Copia la clave pública y pégala en `index.html`, en `const VAPID_KEY = '...'`.

## 2. Ajustes en `functions/index.js`
- `APP_URL`: la dirección donde quede publicada la app (por defecto `https://cumple-mba.web.app/`).
- `CLAVE_PRUEBA`: cambia `cambia-esta-clave` por una clave tuya.

## 3. Publicar (Cloud Shell o terminal con Firebase CLI)
```bash
cd ~ && rm -rf cumple-pwa && unzip -o cumple-pwa.zip && cd cumple-pwa
cd functions && npm install && cd ..
firebase deploy --project cumple-mba
```
- Las Functions programadas **requieren el plan Blaze** (pago por uso). Para un grupo pequeño el consumo queda normalmente dentro de la cuota gratuita, pero Google exige registrar una tarjeta.
- Si solo cambias la app: `firebase deploy --only hosting --project cumple-mba`.
- `rm -rf` borra cambios hechos a mano en esa carpeta de Cloud Shell.

## 4. Probar
1. Abre la app publicada → 🔔 → **Activar notificaciones**.
2. Cierra la app y abre: `https://us-central1-cumple-mba.cloudfunctions.net/probarAviso?clave=TU_CLAVE&forzar=1`
3. Debe llegar la notificación aunque la app esté cerrada.

## 5. Reglas de Firestore (revísalas)
La app escribe en `cumpleaños` y en `tokens` sin iniciar sesión. Si tus reglas están en "modo de prueba", vencen a los 30 días y la app dejará de guardar. Mínimo recomendado:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    match /cumpleaños/{id} { allow read, write: if true; }
    match /tokens/{token} { allow create, update: if request.resource.data.token == token; allow read, delete: if false; }
  }
}
```
Con estas reglas cualquiera que tenga el enlace puede editar o borrar registros. Si quieres limitarlo, el siguiente paso es agregar inicio de sesión con Google.

## Cada nueva entrega
Sube `VERSION` en `sw.js` y `APP_VERSION` en `index.html`. Así el botón ⟳ detecta la versión nueva.
