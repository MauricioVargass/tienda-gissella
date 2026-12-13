import { api, DEMO, money, esc, stockTotal } from "./data.js";

const CFG = window.TIENDA;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

let productos = [];
let pedidos = [];
let editando = null;           // producto en edición
let fotos = [];                // urls de fotos del producto en edición
let subiendo = 0;
let filtroEstado = "pendiente";

$$("[data-nombre-logo]").forEach((el) => (el.innerHTML = `${esc(CFG.nombre)}<span>.</span>`));
document.title = `Panel — ${CFG.nombre}`;
$("#demoBanner").hidden = !DEMO;

// ------------------------------------------------------------- sesión
async function iniciar() {
  const user = await api.usuario();
  if (!user) return mostrarLogin();
  if (!(await api.esAdmin())) {
    await api.salir();
    return mostrarLogin("Esta cuenta no tiene permiso de administradora.");
  }
  $("#usuarioEmail").textContent = user.email;
  $("#vistaLogin").hidden = true; $("#vistaPanel").hidden = false;
  await recargar();
}
function mostrarLogin(msg) {
  $("#vistaPanel").hidden = true; $("#vistaLogin").hidden = false;
  if (msg) { $("#errorLogin").textContent = msg; $("#errorLogin").hidden = false; }
}
$("#formLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const b = e.target.querySelector("button"); b.disabled = true;
  try { await api.entrar(d.email.trim(), d.password); $("#errorLogin").hidden = true; await iniciar(); }
  catch (ex) { $("#errorLogin").textContent = ex.message; $("#errorLogin").hidden = false; }
  b.disabled = false;
});
$("#btnSalir").onclick = async () => { await api.salir(); location.reload(); };

async function recargar() {
  try { [productos, pedidos] = await Promise.all([api.productos({ todos: true }), api.pedidos()]); }
  catch (e) { toast("Error: " + e.message); return; }
  pintarStats(); pintarProductos(); pintarPedidos();
}

// ------------------------------------------------------------- pestañas
$$(".a-tabs button").forEach((b) => b.onclick = () => {
  $$(".a-tabs button").forEach((x) => x.classList.toggle("active", x === b));
  $("#tabProductos").hidden = b.dataset.tab !== "productos";
  $("#tabPedidos").hidden = b.dataset.tab !== "pedidos";
});

function pintarStats() {
  const pend = pedidos.filter((p) => p.estado === "pendiente");
  const mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
  const ventas = pedidos.filter((p) => ["pagado", "entregado"].includes(p.estado) && new Date(p.created_at) >= mes)
    .reduce((a, p) => a + Number(p.total), 0);
  const agotados = productos.filter((p) => p.visible && stockTotal(p) === 0).length;
  $("#stats").innerHTML = `
    <div class="stat"><small>Productos publicados</small><b>${productos.filter((p) => p.visible).length}</b></div>
    <div class="stat"><small>Pedidos por atender</small><b>${pend.length}</b></div>
    <div class="stat"><small>Ventas de este mes</small><b>${money(ventas)}</b></div>
    <div class="stat"><small>Productos agotados</small><b>${agotados}</b></div>`;
  $("#pendCount").hidden = !pend.length; $("#pendCount").textContent = pend.length;
}

// ------------------------------------------------------------- productos
$("#filtroCat").innerHTML = ["Todas", ...CFG.categorias].map((c) => `<option>${esc(c)}</option>`).join("");
$("#selCategoria").innerHTML = CFG.categorias.map((c) => `<option>${esc(c)}</option>`).join("");
$("#filtroCat").onchange = pintarProductos;
$("#buscarProd").oninput = pintarProductos;

function pintarProductos() {
  const cat = $("#filtroCat").value, txt = $("#buscarProd").value.toLowerCase();
  const lista = productos.filter((p) => (cat === "Todas" || p.categoria === cat) && p.nombre.toLowerCase().includes(txt));
  $("#listaProductos").innerHTML = lista.length ? lista.map((p) => {
    const s = stockTotal(p);
    return `
    <div class="a-item">
      <img src="${esc(p.imagenes[0] || "")}" alt="">
      <div>
        <div class="name">${esc(p.nombre)}</div>
        <div class="sub">${esc(p.categoria)} · ${Object.entries(p.tallas).map(([t, n]) => `${esc(t)}: ${n}`).join(" · ") || "sin tallas"}</div>
        ${p.visible ? "" : `<div class="hidden-pill">Oculto en la tienda</div>`}
      </div>
      <div class="c-price price">${money(p.precio)}</div>
      <div class="c-stock"><span class="stock-pill ${s === 0 ? "none" : s <= 3 ? "low" : ""}">${s === 0 ? "Agotado" : `${s} en stock`}</span></div>
      <button class="btn btn-ghost btn-sm" data-editar="${p.id}">Editar</button>
    </div>`;
  }).join("") : `<div class="empty">Aún no hay productos. Toca “+ Nuevo producto” para subir el primero.</div>`;
}
$("#listaProductos").onclick = (e) => { const b = e.target.closest("[data-editar]"); if (b) abrirEditor(productos.find((p) => p.id === b.dataset.editar)); };
$("#btnNuevo").onclick = () => abrirEditor(null);

// ------------------------------------------------------------- editor
function abrirEditor(p) {
  editando = p; fotos = p ? [...p.imagenes] : [];
  const f = $("#formProducto"); f.reset();
  $("#editorTitulo").textContent = p ? "Editar producto" : "Nuevo producto";
  $("#btnEliminar").hidden = !p;
  $("#errorProducto").hidden = true;
  if (p) {
    f.nombre.value = p.nombre; f.descripcion.value = p.descripcion; f.categoria.value = p.categoria;
    f.precio.value = p.precio; f.precio_anterior.value = p.precio_anterior ?? "";
    f.visible.checked = p.visible; f.destacado.checked = p.destacado;
  }
  $("#tallas").innerHTML = "";
  const entradas = p ? Object.entries(p.tallas) : [];
  entradas.forEach(([t, n]) => agregarTalla(t, n));
  if (!entradas.length) agregarTalla("", "");
  pintarFotos();
  $("#editor").classList.add("open"); $("#overlay").classList.add("open");
  $("#editor .drawer-body").scrollTop = 0;
}
function cerrarEditor() { $("#editor").classList.remove("open"); $("#overlay").classList.remove("open"); }
$$("[data-cerrar]").forEach((b) => (b.onclick = cerrarEditor));
$("#overlay").onclick = cerrarEditor;
document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarEditor(); });

function agregarTalla(t = "", n = "") {
  const row = document.createElement("div");
  row.className = "size-row";
  row.innerHTML = `<input class="input" placeholder="Talla" value="${esc(t)}" maxlength="12">
    <input class="input" type="number" min="0" step="1" placeholder="Cant." value="${esc(n)}">
    <button type="button" aria-label="Quitar talla">×</button>`;
  row.querySelector("button").onclick = () => row.remove();
  $("#tallas").append(row);
}
$("#btnAddTalla").onclick = () => agregarTalla();
$$("[data-preset]").forEach((b) => b.onclick = () => {
  const actuales = Object.fromEntries(leerTallas());
  $("#tallas").innerHTML = "";
  b.dataset.preset.split(",").forEach((t) => agregarTalla(t, actuales[t] ?? ""));
});
function leerTallas() {
  return $$("#tallas .size-row").map((r) => {
    const [t, n] = r.querySelectorAll("input");
    return [t.value.trim(), Math.max(0, parseInt(n.value, 10) || 0)];
  }).filter(([t]) => t);
}

function pintarFotos() {
  $("#fotos").innerHTML = fotos.map((u, i) => `
    <div class="photo">
      <img src="${esc(u)}" alt="">
      ${i === 0 ? `<span class="main-tag">Principal</span>` : ""}
      <div class="ph-actions">
        ${i > 0 ? `<button type="button" data-principal="${i}" title="Hacer principal">★</button>` : "<span></span>"}
        <button type="button" data-quitar="${i}" title="Quitar">✕</button>
      </div>
    </div>`).join("") + Array.from({ length: subiendo }, () => `<div class="photo loading"></div>`).join("");
}
$("#fotos").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.quitar) fotos.splice(+b.dataset.quitar, 1);
  if (b.dataset.principal) fotos.unshift(...fotos.splice(+b.dataset.principal, 1));
  pintarFotos();
};
$("#inputFotos").onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = "";
  subiendo += files.length; pintarFotos();
  for (const f of files) {
    try { fotos.push(await api.subirImagen(f)); }
    catch (ex) { toast("No se pudo subir una foto: " + ex.message); }
    subiendo--; pintarFotos();
  }
};

$("#btnGuardar").onclick = async () => {
  const f = $("#formProducto"), err = $("#errorProducto");
  const fallo = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: "center" }); };
  if (subiendo) return fallo("Espera a que terminen de subir las fotos.");
  if (!f.nombre.value.trim()) return fallo("Escribe el nombre del producto.");
  const precio = parseFloat(f.precio.value);
  if (!(precio >= 0)) return fallo("Escribe el precio.");
  const tallas = leerTallas();
  if (!tallas.length) return fallo("Agrega al menos una talla con su cantidad.");
  if (!fotos.length) return fallo("Sube al menos una foto.");
  const ant = parseFloat(f.precio_anterior.value);
  const btn = $("#btnGuardar"); btn.disabled = true; btn.textContent = "Guardando…";
  try {
    await api.guardarProducto({
      id: editando?.id, nombre: f.nombre.value.trim(), descripcion: f.descripcion.value.trim(),
      categoria: f.categoria.value, precio, precio_anterior: ant > 0 ? ant : null,
      imagenes: fotos, tallas: Object.fromEntries(tallas),
      visible: f.visible.checked, destacado: f.destacado.checked,
    });
    cerrarEditor(); toast("Producto guardado"); await recargar();
  } catch (ex) { fallo(ex.message); }
  btn.disabled = false; btn.textContent = "Guardar";
};

$("#btnEliminar").onclick = async () => {
  if (!editando || !confirm(`¿Eliminar "${editando.nombre}"? Esta acción no se puede deshacer.\n\nSi solo quieres esconderlo, desactiva "Visible en la tienda".`)) return;
  try { await api.eliminarProducto(editando.id); cerrarEditor(); toast("Producto eliminado"); await recargar(); }
  catch (ex) { toast("Error: " + ex.message); }
};

// ------------------------------------------------------------- pedidos
const ESTADOS = [
  ["pendiente", "Por atender"], ["pagado", "Pagados"], ["entregado", "Entregados"],
  ["cancelado", "Cancelados"], ["vencido", "Vencidos"], ["todos", "Todos"],
];
function pintarPedidos() {
  $("#filtroEstado").innerHTML = ESTADOS.map(([k, l]) => {
    const n = k === "todos" ? pedidos.length : pedidos.filter((p) => p.estado === k).length;
    return `<button class="chip ${k === filtroEstado ? "active" : ""}" data-estado="${k}">${l} (${n})</button>`;
  }).join("");
  const lista = pedidos.filter((p) => filtroEstado === "todos" || p.estado === filtroEstado);
  const fecha = (d) => new Date(d).toLocaleString("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  $("#listaPedidos").innerHTML = lista.length ? lista.map((p) => {
    const tel = String(p.cliente_telefono).replace(/\D/g, "");
    const telWa = tel.length <= 9 ? CFG.whatsapp.slice(0, CFG.whatsapp.length - 9) + tel : tel;
    const horas = p.expira_en ? Math.max(0, Math.round((new Date(p.expira_en) - Date.now()) / 36e5)) : null;
    const msg = `Hola ${p.cliente_nombre}, te escribo de ${CFG.nombre} por tu pedido ${p.codigo}.`;
    return `
    <article class="order">
      <div class="order-head">
        <span class="order-code">#${esc(p.codigo)}</span>
        <span class="estado ${p.estado}">${esc(p.estado)}</span>
        <span class="tag" style="background:var(--accent-soft)">${p.tipo === "compra" ? "Compra" : "Separación"}</span>
        <span class="hint">${fecha(p.created_at)}</span>
        ${p.estado === "pendiente" && horas !== null ? `<span class="hint ${horas < 6 ? "warn" : ""}">Vence en ${horas} h</span>` : ""}
        <b style="margin-left:auto">${money(p.total)}</b>
      </div>
      <div class="order-grid">
        <div class="order-items">${p.items.map((it) =>
          `<div><span>${it.cantidad} × ${esc(it.nombre)} <span class="hint">(${esc(it.talla)})</span></span><span>${money(it.precio * it.cantidad)}</span></div>`).join("")}</div>
        <div>
          <div><b>${esc(p.cliente_nombre)}</b> · ${esc(p.cliente_telefono)}</div>
          <div class="hint">${p.entrega === "delivery" ? `Delivery: ${esc(p.direccion)}` : "Recojo en tienda"} · Pago: ${esc(p.metodo_pago)}</div>
          ${p.nota ? `<div class="hint">Nota: ${esc(p.nota)}</div>` : ""}
        </div>
      </div>
      <div class="order-actions">
        <a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="https://wa.me/${telWa}?text=${encodeURIComponent(msg)}">WhatsApp al cliente</a>
        ${p.estado === "pendiente" ? `<button class="btn btn-sm" data-accion="pagado" data-id="${p.id}">Marcar pagado</button>` : ""}
        ${["pendiente", "pagado"].includes(p.estado) ? `<button class="btn btn-ghost btn-sm" data-accion="entregado" data-id="${p.id}">Marcar entregado</button>` : ""}
        ${["pendiente", "pagado"].includes(p.estado) ? `<button class="btn btn-danger btn-sm" data-accion="cancelado" data-id="${p.id}">Cancelar y devolver stock</button>` : ""}
      </div>
    </article>`;
  }).join("") : `<div class="empty">No hay pedidos en esta lista.</div>`;
}
$("#filtroEstado").onclick = (e) => { const b = e.target.closest("[data-estado]"); if (b) { filtroEstado = b.dataset.estado; pintarPedidos(); } };
$("#listaPedidos").onclick = async (e) => {
  const b = e.target.closest("[data-accion]"); if (!b) return;
  if (b.dataset.accion === "cancelado" && !confirm("¿Cancelar este pedido? Las prendas vuelven a estar disponibles en la tienda.")) return;
  b.disabled = true;
  try { await api.cambiarEstado(b.dataset.id, b.dataset.accion); toast("Pedido actualizado"); await recargar(); }
  catch (ex) { toast("Error: " + ex.message); b.disabled = false; }
};

let tt;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2600); }

iniciar();
setInterval(() => { if (!$("#vistaPanel").hidden && !$("#editor").classList.contains("open")) recargar(); }, 60000);
