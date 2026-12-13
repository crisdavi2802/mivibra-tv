/* Configuración de la cuenta MiVibra.
   En el repositorio oficial este archivo se rellena al compilar con los secretos
   MV_FIREBASE, MV_ADMIN_EMAIL, MV_GOOGLE_WEB_CLIENT, MV_GOOGLE_TV_CLIENT y
   MV_GOOGLE_TV_SECRET. Aquí se mantiene con placeholders para no publicar
   credenciales; si queda vacío, la app funciona sin inicio de sesión.
   Los instaladores del release linux-1.0.680 ya incluyen la configuración
   oficial extraída de la interfaz 1.0.680. */
window.MV_CONFIG = { firebase: null, admin: '', webClientId: '', tvClientId: '', tvClientSecret: '' };
