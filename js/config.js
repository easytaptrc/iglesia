// Configuración de la App Iglesia
// La apiKey de Firebase para apps web es pública por diseño: la seguridad real
// la dan las reglas de Firestore (archivo firestore.rules), que solo permiten
// leer y escribir al administrador.
window.APP_CONFIG = {
  firebase: {
    apiKey: "AIzaSyArSkMLmLDAnOyt7ALObNZlSJJqOgWMgRc",
    authDomain: "iglesia-ed30e.firebaseapp.com",
    projectId: "iglesia-ed30e",
    storageBucket: "iglesia-ed30e.firebasestorage.app",
    messagingSenderId: "431977677017",
    appId: "1:431977677017:web:663fe401906dea4613bec8",
    measurementId: "G-VGQH0NKNH0"
  },
  // El usuario "Israel" inicia sesión internamente con este correo.
  // Si lo cambias, cámbialo también en firestore.rules.
  emailDomain: "iglesia-ed30e.app",
  adminEmail: "israel@iglesia-ed30e.app",
  // Contraseña inicial. Al entrar con ella, la app obliga a cambiarla.
  defaultPassword: "Israel123"
};
