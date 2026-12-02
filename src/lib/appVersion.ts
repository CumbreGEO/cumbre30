// ============================================================
// Fuente ÚNICA de la versión de Cumbre30.
// La UI (Configuración → Acerca de) y el endpoint /api/apk leen de
// aquí, así que nunca puede quedar una versión vieja hardcodeada
// en pantalla ni en la descarga. Al hacer release: actualizar este
// archivo + android/app/build.gradle (versionCode/versionName).
// ============================================================

export const APP_VERSION = "1.29.39";
export const APP_VERSION_CODE = 98;
export const APK_FILE_NAME = "cumbre30-v1.29.38-code98.apk";
export const APK_SIZE_MB = 56;
