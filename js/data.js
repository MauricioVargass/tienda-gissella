// Capa de datos: usa Supabase si está configurado; si no, MODO DEMO
// (todo se guarda en localStorage de este navegador).
const CFG = window.TIENDA;
export const DEMO = !(CFG.supabaseUrl && CFG.supabaseAnonKey);

let sb = null;
if (!DEMO) {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
}

// ---------------------------------------------------------------- utilidades
export const money = (n) =>
  `${CFG.moneda} ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const stockTotal = (p) => Object.values(p.tallas || {}).reduce((a, b) => a + (Number(b) || 0), 0);

// Reduce la foto antes de subirla (más rápida para el cliente y ocupa menos)
export async function comprimirImagen(file, max = 1400, calidad = 0.82) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/webp", calidad));
}

// ---------------------------------------------------------------- modo demo
const LS = { prod: "gs_demo_productos", ped: "gs_demo_pedidos", user: "gs_demo_user" };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function placeholder(texto, c1, c2) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 1000'>
  <defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></linearGradient></defs>
  <rect width='800' height='1000' fill='url(#g)'/>
  <path d='M300 260 L360 230 Q400 270 440 230 L500 260 L590 340 L545 400 L500 370 L500 740 L300 740 L300 370 L255 400 L210 340 Z' fill='rgba(255,255,255,.55)'/>
  <text x='400' y='860' font-family='Georgia,serif' font-size='44' fill='rgba(255,255,255,.9)' text-anchor='middle'>${texto}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function semilla() {
  const d = (n, desc, cat, precio, ant, tallas, c1, c2, dest = false) => ({
    id: uid(), nombre: n, descripcion: desc, categoria: cat, precio, precio_anterior: ant,
    imagenes: [placeholder(n, c1, c2)], tallas, destacado: dest, visible: true,
    created_at: new Date(Date.now() - Math.random() * 9e8).toISOString(),
  });
  return [
    d("Blusa de lino", "Blusa fresca de lino con botones de nácar. Ideal para el día a día.", "Mujer", 59.9, 79.9, { S: 2, M: 3, L: 1 }, "#c9a58b", "#8c6a55", true),
    d("Vestido floral midi", "Vestido largo con estampado floral y cintura ajustable.", "Mujer", 89.9, null, { S: 1, M: 2, L: 0 }, "#d8b4a6", "#a26f62", true),
    d("Camisa Oxford", "Camisa clásica de algodón Oxford, corte regular.", "Hombre", 69.9, null, { M: 4, L: 2, XL: 1 }, "#9fb3c8", "#5d7590"),
    d("Polo básico algodón", "Polo 100% algodón peinado, cuello redondo.", "Hombre", 29.9, 35, { S: 5, M: 6, L: 3, XL: 2 }, "#b7b7a4", "#6b705c"),
    d("Conjunto deportivo niño", "Casaca y pantalón de buzo, tela suave.", "Niño", 54.9, null, { "4": 2, "6": 2, "8": 1, "10": 0 }, "#a3c4bc", "#4f7f75", true),
    d("Vestido de tul niña", "Vestido de fiesta con falda de tul y lazo.", "Niña", 64.9, 74.9, { "2": 1, "4": 2, "6": 1 }, "#e8c5d0", "#b9879a"),
    d("Body para bebé (pack x3)", "Pack de 3 bodies de algodón pima.", "Bebé", 45, null, { "0-3m": 3, "3-6m": 2, "6-12m": 2 }, "#f1dcc0", "#c9a77c"),
    d("Jean mom fit", "Jean de tiro alto, corte holgado.", "Mujer", 79.9, null, { "26": 1, "28": 2, "30": 2, "32": 0 }, "#8fa3bf", "#3f5578"),
    d("Bolso tejido", "Bolso de mano tejido, ideal para verano.", "Accesorios", 49.9, null, { "Única": 3 }, "#d9c3a0", "#9c7f52"),
  ];
}

function demoProductos() {
  let p = read(LS.prod, null);
  if (!p) { p = semilla(); write(LS.prod, p); }
  return p;
}

function demoLiberarVencidas() {
  const peds = read(LS.ped, []);
  const prods = demoProductos();
  let cambio = false;
  for (const ped of peds) {
    if (ped.estado === "pendiente" && ped.expira_en && new Date(ped.expira_en) < new Date()) {
      devolver(prods, ped.items); ped.estado = "vencido"; cambio = true;
    }
  }
  if (cambio) { write(LS.prod, prods); write(LS.ped, peds); }
}
function devolver(prods, items) {
  for (const it of items) {
    const p = prods.find((x) => x.id === it.producto_id);
    if (p) p.tallas[it.talla] = (Number(p.tallas[it.talla]) || 0) + it.cantidad;
  }
}

const fileToDataURL = (blob) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });

// ---------------------------------------------------------------- API
const fail = (error) => { if (error) throw new Error(error.message || String(error)); };

export const api = {
  async productos({ todos = false } = {}) {
    if (DEMO) {
      demoLiberarVencidas();
      return demoProductos().filter((p) => todos || p.visible)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    await sb.rpc("liberar_reservas_vencidas");
    let q = sb.from("productos").select("*").order("created_at", { ascending: false });
    if (!todos) q = q.eq("visible", true);
    const { data, error } = await q; fail(error);
    return data.map((p) => ({ ...p, precio: Number(p.precio), precio_anterior: p.precio_anterior == null ? null : Number(p.precio_anterior) }));
  },

  async guardarProducto(p) {
    const fila = {
      nombre: p.nombre, descripcion: p.descripcion, categoria: p.categoria,
      precio: p.precio, precio_anterior: p.precio_anterior || null, imagenes: p.imagenes,
      tallas: p.tallas, destacado: !!p.destacado, visible: !!p.visible,
    };
    if (DEMO) {
      const prods = demoProductos();
      if (p.id) Object.assign(prods.find((x) => x.id === p.id), fila);
      else prods.push({ ...fila, id: uid(), created_at: new Date().toISOString() });
      try { write(LS.prod, prods); } catch { throw new Error("El modo demo se quedó sin espacio para fotos. Conecta Supabase para guardar sin límite."); }
      return;
    }
    const { error } = p.id
      ? await sb.from("productos").update(fila).eq("id", p.id)
      : await sb.from("productos").insert(fila);
    fail(error);
  },

  async eliminarProducto(id) {
    if (DEMO) { write(LS.prod, demoProductos().filter((p) => p.id !== id)); return; }
    const { error } = await sb.from("productos").delete().eq("id", id); fail(error);
  },

  async subirImagen(file) {
    if (DEMO) return fileToDataURL(await comprimirImagen(file, 700, 0.7));
    const blob = await comprimirImagen(file);
    const ruta = `${new Date().getFullYear()}/${uid()}.webp`;
    const { error } = await sb.storage.from("productos").upload(ruta, blob, { contentType: "image/webp", cacheControl: "31536000" });
    fail(error);
    return sb.storage.from("productos").getPublicUrl(ruta).data.publicUrl;
  },

  async crearPedido(pedido) {
    if (DEMO) {
      demoLiberarVencidas();
      const prods = demoProductos();
      const items = []; let total = 0;
      for (const it of pedido.items) {
        const p = prods.find((x) => x.id === it.producto_id && x.visible);
        if (!p) throw new Error("Un producto de tu carrito ya no está disponible");
        const disp = Number(p.tallas[it.talla]) || 0;
        if (disp < it.cantidad) throw new Error(`Stock insuficiente: ${p.nombre} (talla ${it.talla}). Disponibles: ${disp}`);
        p.tallas[it.talla] = disp - it.cantidad;
        total += p.precio * it.cantidad;
        items.push({ producto_id: p.id, nombre: p.nombre, talla: it.talla, cantidad: it.cantidad, precio: p.precio, imagen: p.imagenes[0] || "" });
      }
      const res = {
        id: uid(), codigo: Math.random().toString(36).slice(2, 8).toUpperCase(),
        ...pedido, items, total, estado: "pendiente",
        expira_en: new Date(Date.now() + CFG.horasReserva * 3600e3).toISOString(),
        created_at: new Date().toISOString(),
      };
      write(LS.prod, prods);
      write(LS.ped, [res, ...read(LS.ped, [])]);
      return res;
    }
    const { data, error } = await sb.rpc("crear_pedido", { p: pedido }); fail(error);
    return data;
  },

  async pedidos() {
    if (DEMO) { demoLiberarVencidas(); return read(LS.ped, []); }
    await sb.rpc("liberar_reservas_vencidas");
    const { data, error } = await sb.from("pedidos").select("*").order("created_at", { ascending: false }).limit(500);
    fail(error);
    return data.map((p) => ({ ...p, total: Number(p.total) }));
  },

  async cambiarEstado(id, estado) {
    if (DEMO) {
      const peds = read(LS.ped, []); const ped = peds.find((p) => p.id === id);
      if (["cancelado", "vencido"].includes(ped.estado)) throw new Error("Este pedido ya fue anulado y su stock devuelto");
      if (estado === "cancelado") { const prods = demoProductos(); devolver(prods, ped.items); write(LS.prod, prods); }
      ped.estado = estado; if (estado !== "pendiente") ped.expira_en = null;
      write(LS.ped, peds); return;
    }
    const { error } = await sb.rpc("cambiar_estado_pedido", { p_id: id, p_estado: estado }); fail(error);
  },

  // ------------- sesión de la administradora
  async usuario() {
    if (DEMO) return read(LS.user, null);
    const { data } = await sb.auth.getSession();
    return data.session?.user ?? null;
  },
  async esAdmin() {
    if (DEMO) return !!read(LS.user, null);
    const { data, error } = await sb.rpc("es_admin"); fail(error); return !!data;
  },
  async entrar(email, password) {
    if (DEMO) {
      if (password !== "demo") throw new Error("En modo demo la contraseña es: demo");
      write(LS.user, { email }); return;
    }
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error("Correo o contraseña incorrectos");
  },
  async salir() {
    if (DEMO) { localStorage.removeItem(LS.user); return; }
    await sb.auth.signOut();
  },
};
