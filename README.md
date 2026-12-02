# De Mano en Mano

Mercado digital para que compradores y productores agrícolas y de mariscos de la
República Dominicana publiquen productos, coordinen entregas y administren pedidos.
Incluye interfaz web adaptable y empaquetado Android con Capacitor.

## Desarrollo local

**Requisitos:** Node.js 22.12 o posterior y npm.

```powershell
npm install
npm run dev
```

La aplicación local se sirve en `http://localhost:3000`. Sin `DATABASE_URL`, el
modo de desarrollo conserva el estado local en `.data/realtime_state.json`, pero
no permite registrar cuentas compartidas ni autenticar llamadas protegidas. Para
probar el backend conectado, configura PostgreSQL en un `.env` local basándote en
[.env.example](./.env.example). El servidor crea las tablas desde
[db/schema.sql](./db/schema.sql) al arrancar.

## Validación

```powershell
npm run lint
npm run build
npm run test:auth
```

Para compilar Android, primero configura `VITE_API_BASE_URL` con el origen HTTPS
real de una API desplegada y sigue [ANDROID_BUILD.md](ANDROID_BUILD.md). El build
Android falla intencionalmente si falta esa configuración para evitar generar un
APK que no pueda sincronizar pedidos ni mensajes.

## Backend conectado y límites

- Los pagos se coordinan entre comprador y productor; no hay pasarela, cobro con
  tarjeta ni verificación automática de transferencias.
- Con `DATABASE_URL`, registro/inicio de sesión, sesiones revocables y el estado
  compartido de pedidos, catálogo, inventario, chats y reclamos usan PostgreSQL.
  Las llamadas REST y WebSocket requieren autenticación; las operaciones se
  limitan por identidad y rol.
- El estado funcional está actualmente en una fila JSONB y los eventos WebSocket
  se difunden en memoria. Despliega **una sola instancia de API**; no escales
  horizontalmente sin migrar a tablas por entidad y añadir un bus de eventos.
- Las cuentas locales creadas en teléfonos no se pueden migrar automáticamente.
  Cada usuario debe registrarse de nuevo en el backend. Las cuentas temporales
  solo son para demostración y no sincronizan.
- El acceso Google conserva Firebase Authentication, pero el servidor también
  verifica el ID token. Configura `FIREBASE_PROJECT_ID` y
  `GOOGLE_APPLICATION_CREDENTIALS` en el entorno privado del servidor; nunca
  subas el archivo de cuenta de servicio ni lo incluyas en el APK.
- No hay integración activa con Gemini ni pruebas automatizadas de los flujos
  completos; la prueba automatizada actual cubre utilidades de autenticación.

Para que dos teléfonos compartan datos hay que desplegar esta API con HTTPS y
PostgreSQL, configurar los secretos fuera del repositorio y compilar Android con
`VITE_API_BASE_URL` apuntando al origen real. El APK demo no sincroniza.
