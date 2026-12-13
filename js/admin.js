import { api, DEMO, money, esc, stockTotal } from "./data.js";

const CFG = window.TIENDA;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

let productos = [];
let ventas = [];
let editando = null;           // producto en edición
let fotos = [];                // urls de fotos del producto en edición
let subiendo = 0;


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
  try { [productos, ventas] = await Promise.all([api.productos({ todos: true }), api.ventas()]); }
  catch (e) { toast("Error: " + e.message); return; }
  pintarStats(); pintarProductos(); pintarVentas();
}

// ------------------------------------------------------------- pestañas
$$(".a-tabs button").forEach((b) => b.onclick = () => {
  $$(".a-tabs button").forEach((x) => x.classList.toggle("active", x === b));
  $("#tabProductos").hidden = b.dataset.tab !== "productos";
  $("#tabVentas").hidden = b.dataset.tab !== "ventas";
});

function pintarStats() {
  const mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
  const delMes = ventas.filter((v) => v.estado === "vigente" && new Date(v.created_at) >= mes);
  const monto = delMes.reduce((a, v) => a + Number(v.total), 0);
  const prendas = delMes.reduce((a, v) => a + v.items.reduce((x, it) => x + it.cantidad, 0), 0);
  const agotados = productos.filter((p) => p.visible && stockTotal(p) === 0).length;
  $("#stats").innerHTML = `
    <div class="stat"><small>Ventas de este mes</small><b>${money(monto)}</b></div>
    <div class="stat"><small>Prendas vendidas este mes</small><b>${prendas}</b></div>
    <div class="stat"><small>Productos publicados</small><b>${productos.filter((p) => p.visible).length}</b></div>
    <div class="stat"><small>Productos agotados</small><b>${agotados}</b></div>`;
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
      <div style="display:flex;gap:6px">
        <button class="btn btn-sm" data-vender="${p.id}" ${s ? "" : "disabled"}>Vender</button>
        <button class="btn btn-ghost btn-sm" data-editar="${p.id}">Editar</button>
      </div>
    </div>`;
  }).join("") : `<div class="empty">Aún no hay productos. Toca “+ Nuevo producto” para subir el primero.</div>`;
}
$("#listaProductos").onclick = (e) => {
  const ed = e.target.closest("[data-editar]"); if (ed) abrirEditor(productos.find((p) => p.id === ed.dataset.editar));
  const ve = e.target.closest("[data-vender]"); if (ve) abrirVenta(ve.dataset.vender);
};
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
function cerrarEditor() { $$(".drawer.open").forEach((d) => d.classList.remove("open")); $("#overlay").classList.remove("open"); }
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

// ------------------------------------------------------------- ventas
const conStock = () => productos.filter((p) => stockTotal(p) > 0).sort((a, b) => a.nombre.localeCompare(b.nombre));

function abrirVenta(productoId) {
  const f = $("#formVenta"); f.reset();
  $("#errorVenta").hidden = true;
  $("#selPago").innerHTML = [...CFG.pagos.map((m) => m.metodo), "Otro"].map((m) => `<option>${esc(m)}</option>`).join("");
  $("#lineasVenta").innerHTML = "";
  agregarLinea(productoId);
  calcularTotal();
  $("#editorVenta").classList.add("open"); $("#overlay").classList.add("open");
  setTimeout(() => f.cliente_nombre.focus(), 250);
}
$("#btnNuevaVenta").onclick = () => abrirVenta();
$("#btnAddLinea").onclick = () => { agregarLinea(); calcularTotal(); };

function agregarLinea(productoId) {
  const lista = conStock();
  if (!lista.length) { toast("No hay productos con stock"); return; }
  const row = document.createElement("div");
  row.className = "sale-line";
  row.innerHTML = `
    <select class="full" data-f="producto">${lista.map((p) =>
      `<option value="${p.id}" ${p.id === productoId ? "selected" : ""}>${esc(p.nombre)} — ${money(p.precio)}</option>`).join("")}</select>
    <div class="mini">
      <label>Talla<select data-f="talla"></select></label>
      <label>Cantidad<input class="input" data-f="cantidad" type="number" min="1" value="1"></label>
      <label>Precio c/u<input class="input" data-f="precio" type="number" min="0" step="0.1"></label>
    </div>
    <button type="button" class="quitar" aria-label="Quitar">×</button>`;
  const sel = row.querySelector('[data-f="producto"]');
  const prepararTallas = () => {
    const p = productos.find((x) => x.id === sel.value);
    row.querySelector('[data-f="talla"]').innerHTML = Object.entries(p.tallas).filter(([, n]) => n > 0)
      .map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (quedan ${n})</option>`).join("");
    row.querySelector('[data-f="precio"]').value = p.precio;
    calcularTotal();
  };
  sel.onchange = prepararTallas;
  row.querySelector(".quitar").onclick = () => { if ($$("#lineasVenta .sale-line").length > 1) { row.remove(); calcularTotal(); } };
  row.oninput = calcularTotal;
  $("#lineasVenta").append(row);
  prepararTallas();
}

function leerLineas() {
  return $$("#lineasVenta .sale-line").map((r) => ({
    producto_id: r.querySelector('[data-f="producto"]').value,
    talla: r.querySelector('[data-f="talla"]').value,
    cantidad: parseInt(r.querySelector('[data-f="cantidad"]').value, 10) || 0,
    precio: parseFloat(r.querySelector('[data-f="precio"]').value),
  }));
}
function calcularTotal() {
  $("#totalVenta").textContent = money(leerLineas().reduce((a, l) => a + (l.precio || 0) * l.cantidad, 0));
}

$("#btnGuardarVenta").onclick = async () => {
  const f = $("#formVenta"), err = $("#errorVenta");
  const fallo = (m) => { err.textContent = m; err.hidden = false; };
  const lineas = leerLineas();
  if (f.cliente_nombre.value.trim().length < 2) return fallo("Escribe el nombre del cliente.");
  if (lineas.some((l) => !l.talla)) return fallo("Elige la talla de cada prenda.");
  if (lineas.some((l) => l.cantidad < 1)) return fallo("La cantidad debe ser al menos 1.");
  if (lineas.some((l) => !(l.precio >= 0))) return fallo("Revisa los precios.");
  // juntar líneas repetidas (misma prenda y talla)
  const unidas = [];
  for (const l of lineas) {
    const ex = unidas.find((u) => u.producto_id === l.producto_id && u.talla === l.talla && u.precio === l.precio);
    if (ex) ex.cantidad += l.cantidad; else unidas.push({ ...l });
  }
  const btn = $("#btnGuardarVenta"); btn.disabled = true; btn.textContent = "Guardando…";
  try {
    await api.registrarVenta({
      cliente_nombre: f.cliente_nombre.value.trim(), cliente_telefono: f.cliente_telefono.value.trim(),
      metodo_pago: f.metodo_pago.value, nota: f.nota.value.trim(), items: unidas,
    });
    cerrarEditor(); toast("Venta registrada y stock actualizado"); await recargar();
  } catch (ex) { fallo(ex.message); }
  btn.disabled = false; btn.textContent = "Guardar venta";
};

// ---- historial
const MESES = () => {
  const set = new Map();
  for (const v of ventas) {
    const d = new Date(v.created_at), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    set.set(k, d.toLocaleDateString("es-PE", { month: "long", year: "numeric" }));
  }
  return [...set];
};
function pintarVentas() {
  const sel = $("#filtroMes"), actual = sel.value || "todos";
  sel.innerHTML = `<option value="todos">Todos los meses</option>` +
    MESES().map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("");
  sel.value = [...sel.options].some((o) => o.value === actual) ? actual : "todos";

  const txt = $("#buscarVenta").value.trim().toLowerCase();
  const lista = ventas.filter((v) => {
    const d = new Date(v.created_at), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return (sel.value === "todos" || k === sel.value) &&
      (!txt || `${v.cliente_nombre} ${v.cliente_telefono}`.toLowerCase().includes(txt));
  });
  const vig = lista.filter((v) => v.estado === "vigente");
  $("#resumenVentas").textContent = lista.length
    ? `${vig.length} venta${vig.length === 1 ? "" : "s"} · ${money(vig.reduce((a, v) => a + Number(v.total), 0))}` : "";

  const fecha = (d) => new Date(d).toLocaleString("es-PE", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  $("#listaVentas").innerHTML = lista.length ? lista.map((v) => {
    const tel = String(v.cliente_telefono || "").replace(/\D/g, "");
    const telWa = tel.length === 9 ? "51" + tel : tel;
    return `
    <article class="order ${v.estado}">
      <div class="order-head">
        <b>${esc(v.cliente_nombre)}</b>
        ${tel ? `<a class="hint" href="https://wa.me/${telWa}" target="_blank" rel="noopener">${esc(v.cliente_telefono)}</a>` : ""}
        ${v.estado === "anulada" ? `<span class="estado cancelado">Anulada</span>` : ""}
        <span class="hint">${fecha(v.created_at)}</span>
        <b style="margin-left:auto">${money(v.total)}</b>
      </div>
      <div class="order-grid">
        <div class="order-items">${v.items.map((it) =>
          `<div><span class="it">${it.imagen ? `<img src="${esc(it.imagen)}" alt="">` : ""}${it.cantidad} × ${esc(it.nombre)} <span class="hint">&nbsp;(${esc(it.talla)})</span></span><span>${money(it.precio * it.cantidad)}</span></div>`).join("")}</div>
        <div class="hint">
          ${v.metodo_pago ? `Pagó con: ${esc(v.metodo_pago)}<br>` : ""}
          ${v.nota ? `Nota: ${esc(v.nota)}` : ""}
        </div>
      </div>
      ${v.estado === "vigente" ? `<div class="order-actions">
        <button class="btn btn-danger btn-sm" data-anular="${v.id}">Anular venta (devuelve el stock)</button>
      </div>` : ""}
    </article>`;
  }).join("") : `<div class="empty">${ventas.length ? "No hay ventas con ese filtro." : "Aún no registras ventas. Cuando vendas algo por WhatsApp, toca “+ Registrar venta” o el botón “Vender” del producto."}</div>`;
}
$("#buscarVenta").oninput = pintarVentas;
$("#filtroMes").onchange = pintarVentas;
$("#listaVentas").onclick = async (e) => {
  const b = e.target.closest("[data-anular]"); if (!b) return;
  if (!confirm("¿Anular esta venta? Las prendas vuelven a estar disponibles en la tienda.")) return;
  b.disabled = true;
  try { await api.anularVenta(b.dataset.anular); toast("Venta anulada"); await recargar(); }
  catch (ex) { toast("Error: " + ex.message); b.disabled = false; }
};

let tt;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2600); }

iniciar();
setInterval(() => { if (!$("#vistaPanel").hidden && !$(".drawer.open")) recargar(); }, 60000);
