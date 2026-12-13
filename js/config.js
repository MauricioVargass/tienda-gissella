// =====================================================================
//  CONFIGURACIÓN DE LA TIENDA — edita solo este archivo
// =====================================================================
window.TIENDA = {
  nombre: "Gissell Store",
  eslogan: "Moda para toda la familia",
  moneda: "S/",

  // WhatsApp de la tienda: código de país + número, sin espacios ni "+"
  // Ejemplo Perú: "51987654321"
  whatsapp: "51975489186",

  // Datos de pago que verá el cliente al terminar su pedido
  pagos: [
    { metodo: "Yape", detalle: "975 489 186 — a nombre de Gissella Álvarez" },
    { metodo: "Plin", detalle: "975 489 186 — a nombre de Gissella Álvarez" },
    // { metodo: "Transferencia", detalle: "BCP Cta. 000-00000000-0-00" },
    { metodo: "Efectivo al recoger", detalle: "Pagas cuando recoges tu prenda" },
  ],

  horasReserva: 48, // debe coincidir con horas_reserva en supabase/schema.sql
  direccionTienda: "Lima, Perú",
  instagram: "", // ej. "https://instagram.com/tutienda"
  facebook: "",

  categorias: ["Mujer", "Hombre", "Niña", "Niño", "Bebé", "Accesorios"],

  // Conexión con Supabase (ver README.md). Si se dejan vacíos, la web
  // funciona en MODO DEMO guardando todo solo en este navegador.
  supabaseUrl: "https://jcngorlevrsdpropfkjk.supabase.co",
  supabaseAnonKey: "sb_publishable_PCsQ8Cb8IPI-G9i-Tb-N9g_gSQDYqLu",
};
