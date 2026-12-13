import { api, DEMO, money, esc, stockTotal } from "./data.js";

const CFG = window.TIENDA;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const CART_KEY = "gs_carrito";

let productos = [];
let filtro = { categoria: "Todo", texto: "", orden: "nuevo" };
let carrito = JSON.parse(localStorage.getItem(CART_KEY) || "[]");

// ------------------------------------------------------------- textos de la tienda
const unir = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} o ${a.at(-1)}` : a[0] || "");
const digitales = () => CFG.pagos.map((m) => m.metodo).filter((m) => !/efectivo/i.test(m));
function aplicarMarca() {
  $$("[data-pagos]").forEach((el) => (el.textContent = unir(digitales())));
  $$("[data-pagos-todos]").forEach((el) => (el.textContent = unir(CFG.pagos.map((m) => (/efectivo/i.test(m.metodo) ? m.metodo.toLowerCase() : m.metodo)))));
  document.title = `${CFG.nombre} — ${CFG.eslogan}`;
  $$("[data-nombre-logo]").forEach((el) => (el.innerHTML = `${esc(CFG.nombre)}<span>.</span>`));
  $("#footerEslogan").textContent = `${CFG.eslogan}. Prendas seleccionadas con cariño para mujer, hombre y niños.`;
  $("#demoBanner").hidden = !DEMO;
  const wa = `https://wa.me/${CFG.whatsapp}`;
  $("#waFloat").href = wa;
  $("#footerContacto").innerHTML = `
    <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>
    ${CFG.instagram ? `<a href="${esc(CFG.instagram)}" target="_blank" rel="noopener">Instagram</a>` : ""}
    ${CFG.facebook ? `<a href="${esc(CFG.facebook)}" target="_blank" rel="noopener">Facebook</a>` : ""}
    <a>${esc(CFG.direccionTienda)}</a>`;
  $("#copy").textContent = `© ${new Date().getFullYear()} ${CFG.nombre}. Todos los derechos reservados.`;

  const cats = ["Todo", ...CFG.categorias];
  $("#nav").innerHTML = CFG.categorias.slice(0, 5).map((c) => `<button data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  $("#chips").innerHTML = cats.map((c) => `<button class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  $("#footerCats").innerHTML = CFG.categorias.map((c) => `<a href="#catalogo" data-cat="${esc(c)}">${esc(c)}</a>`).join("");
}

// ------------------------------------------------------------- catálogo
const etiqueta = (p) => {
  const t = [];
  if (stockTotal(p) === 0) t.push(`<span class="tag tag-out">Agotado</span>`);
  else if (p.precio_anterior > p.precio) t.push(`<span class="tag tag-sale">-${Math.round((1 - p.precio / p.precio_anterior) * 100)}%</span>`);
  if (Date.now() - new Date(p.created_at) < 14 * 864e5 && stockTotal(p) > 0) t.push(`<span class="tag">Nuevo</span>`);
  return t.join("");
};
const precioHTML = (p) =>
  `<span class="price">${money(p.precio)}${p.precio_anterior > p.precio ? `<s>${money(p.precio_anterior)}</s>` : ""}</span>`;

function pintarCatalogo() {
  const txt = filtro.texto.trim().toLowerCase();
  let lista = productos.filter((p) =>
    (filtro.categoria === "Todo" || p.categoria === filtro.categoria) &&
    (!txt || `${p.nombre} ${p.descripcion} ${p.categoria}`.toLowerCase().includes(txt)));
  if (filtro.orden === "menor") lista.sort((a, b) => a.precio - b.precio);
  else if (filtro.orden === "mayor") lista.sort((a, b) => b.precio - a.precio);
  else lista.sort((a, b) => (stockTotal(b) > 0) - (stockTotal(a) > 0) || b.created_at.localeCompare(a.created_at));

  $("#tituloCatalogo").textContent = filtro.categoria === "Todo" ? "Novedades" : filtro.categoria;
  $$("[data-cat]").forEach((b) => b.classList.toggle("active", b.dataset.cat === filtro.categoria));

  $("#grid").innerHTML = lista.length
    ? lista.map((p) => `
      <button class="card ${stockTotal(p) === 0 ? "agotado" : ""}" data-id="${p.id}">
        <div class="card-img">
          <img src="${esc(p.imagenes[0] || "")}" alt="${esc(p.nombre)}" loading="lazy" />
          <div class="card-tags">${etiqueta(p)}</div>
          <div class="card-quick">${stockTotal(p) ? "Ver tallas" : "Agotado"}</div>
        </div>
        <div class="card-body">
          <div class="card-cat">${esc(p.categoria)}</div>
          <div class="card-name">${esc(p.nombre)}</div>
          ${precioHTML(p)}
        </div>
      </button>`).join("")
    : `<div class="empty" style="grid-column:1/-1">No encontramos prendas con esos filtros.</div>`;
}

function pintarHero() {
  const dest = productos.filter((p) => p.destacado && p.imagenes[0]).concat(productos.filter((p) => p.imagenes[0])).slice(0, 2);
  $("#heroArt").innerHTML = dest.map((p) => `<div class="tile"><img src="${esc(p.imagenes[0])}" alt="${esc(p.nombre)}"></div>`).join("");
}

// ------------------------------------------------------------- modales
function abrir(el) { el.classList.add("open"); $("#overlay").classList.add("open"); document.body.style.overflow = "hidden"; }
function cerrarTodo() {
  $$(".modal.open, .drawer.open").forEach((e) => e.classList.remove("open"));
  $("#overlay").classList.remove("open"); document.body.style.overflow = "";
}

function abrirProducto(id) {
  const p = productos.find((x) => x.id === id); if (!p) return;
  let talla = null, img = 0, cant = 1;
  const enCarrito = (t) => carrito.filter((c) => c.id === p.id && c.talla === t).reduce((a, c) => a + c.cantidad, 0);
  const disp = (t) => Math.max(0, (Number(p.tallas[t]) || 0) - enCarrito(t));

  const pintar = () => {
    const tallas = Object.keys(p.tallas);
    $("#productoDetalle").innerHTML = `
      <div class="pd">
        <div class="pd-gallery">
          <div class="pd-main"><img src="${esc(p.imagenes[img] || "")}" alt="${esc(p.nombre)}"></div>
          ${p.imagenes.length > 1 ? `<div class="pd-thumbs">${p.imagenes.map((u, i) =>
            `<button data-img="${i}" class="${i === img ? "active" : ""}"><img src="${esc(u)}" alt=""></button>`).join("")}</div>` : ""}
        </div>
        <div class="pd-info">
          <div class="card-cat">${esc(p.categoria)}</div>
          <h2>${esc(p.nombre)}</h2>
          ${precioHTML(p)}
          <p class="pd-desc">${esc(p.descripcion)}</p>
          <div>
            <span class="label">Talla</span>
            <div class="sizes">${tallas.map((t) =>
              `<button class="size ${t === talla ? "active" : ""}" data-talla="${esc(t)}" ${disp(t) ? "" : "disabled"}>${esc(t)}</button>`).join("")}</div>
            <p class="hint ${talla && disp(talla) <= 2 ? "warn" : ""}" style="margin:8px 0 0">${
              !stockTotal(p) ? "Esta prenda está agotada por ahora." :
              talla ? (disp(talla) <= 2 ? `¡Solo quedan ${disp(talla)}!` : `${disp(talla)} disponibles`) : "Elige una talla"}</p>
          </div>
          <div class="row-between" style="justify-content:flex-start">
            <div class="qty"><button data-q="-1" aria-label="Menos">−</button><span>${cant}</span><button data-q="1" aria-label="Más">+</button></div>
          </div>
          <button class="btn btn-accent btn-block" id="btnAgregar" ${talla && disp(talla) ? "" : "disabled"}>Agregar al carrito · ${money(p.precio * cant)}</button>
          <button class="btn btn-wa btn-block" id="btnWaDirecto" ${talla && disp(talla) ? "" : "disabled"}>Comprar por WhatsApp</button>
          ${stockTotal(p) ? "" : `<a class="btn btn-ghost btn-block" target="_blank" rel="noopener"
             href="https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(`Hola, ¿volverá a llegar esta prenda? ${p.nombre}\n${linkProducto(p)}`)}">Preguntar si vuelve a llegar</a>`}
        </div>
      </div>`;
  };
  pintar();
  $("#productoDetalle").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.img) { img = +b.dataset.img; pintar(); }
    else if (b.dataset.talla) { talla = b.dataset.talla; cant = Math.min(cant, disp(talla)) || 1; pintar(); }
    else if (b.dataset.q) { const max = Math.min(10, talla ? disp(talla) : 10); cant = Math.max(1, Math.min(max, cant + +b.dataset.q)); pintar(); }
    else if (b.id === "btnAgregar") {
      const ex = carrito.find((c) => c.id === p.id && c.talla === talla);
      if (ex) ex.cantidad = Math.min(10, ex.cantidad + cant); else carrito.push({ id: p.id, talla, cantidad: cant });
      guardarCarrito(); cerrarTodo(); toast(`${p.nombre} (${talla}) agregado`); abrirCarrito();
    }
    else if (b.id === "btnWaDirecto") {
      abrirWhatsApp([{ p, talla, cantidad: cant }]);
    }
  };
  abrir($("#modalProducto"));
}

// ------------------------------------------------------------- carrito
function guardarCarrito() { localStorage.setItem(CART_KEY, JSON.stringify(carrito)); pintarCarrito(); }

function lineasCarrito() {
  return carrito.map((c) => ({ ...c, p: productos.find((x) => x.id === c.id) })).filter((c) => c.p);
}

function pintarCarrito() {
  // quitar productos que ya no existen
  if (productos.length) carrito = carrito.filter((c) => productos.some((p) => p.id === c.id));
  const n = carrito.reduce((a, c) => a + c.cantidad, 0);
  $("#carritoCount").hidden = !n; $("#carritoCount").textContent = n;
  const lineas = lineasCarrito();
  const total = lineas.reduce((a, c) => a + c.p.precio * c.cantidad, 0);
  $("#carritoTotal").textContent = money(total);
  $("#carritoFoot").hidden = !lineas.length;
  $("#carritoItems").innerHTML = lineas.length ? lineas.map((c, i) => `
    <div class="line">
      <img src="${esc(c.p.imagenes[0] || "")}" alt="">
      <div>
        <div class="line-name">${esc(c.p.nombre)}</div>
        <div class="line-meta">Talla ${esc(c.talla)} · ${money(c.p.precio)}</div>
        <div class="qty"><button data-i="${i}" data-d="-1">−</button><span>${c.cantidad}</span><button data-i="${i}" data-d="1">+</button></div>
      </div>
      <div style="text-align:right">
        <div class="price">${money(c.p.precio * c.cantidad)}</div>
        <button class="link-btn" data-quitar="${i}">Quitar</button>
      </div>
    </div>`).join("")
    : `<div class="empty" style="margin-top:20px">Tu carrito está vacío.<br><br><button class="btn btn-sm" data-cerrar>Ver prendas</button></div>`;
}
function abrirCarrito() { pintarCarrito(); abrir($("#drawer")); }

$("#carritoItems").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.quitar) { carrito.splice(+b.dataset.quitar, 1); guardarCarrito(); }
  if (b.dataset.d) {
    const c = carrito[+b.dataset.i]; const p = productos.find((x) => x.id === c.id);
    const max = Math.min(10, Number(p.tallas[c.talla]) || 0);
    c.cantidad += +b.dataset.d;
    if (c.cantidad > max) { c.cantidad = max; toast(`Solo hay ${max} en talla ${c.talla}`); }
    if (c.cantidad < 1) carrito.splice(+b.dataset.i, 1);
    guardarCarrito();
  }
});

// ------------------------------------------------------------- pedido por WhatsApp
function linkProducto(p) { return `${location.origin}${location.pathname}?p=${p.id}`; }

function abrirWhatsApp(lineas) {
  if (!lineas.length) return;
  const total = lineas.reduce((a, c) => a + c.p.precio * c.cantidad, 0);
  const msg = [
    `Hola ${CFG.nombre}, quiero pedir:`,
    "",
    ...lineas.map((c) => `• ${c.cantidad} × ${c.p.nombre} (talla ${c.talla}) — ${money(c.p.precio * c.cantidad)}\n   ${linkProducto(c.p)}`),
    "",
    `*Total: ${money(total)}*`,
    "¿Está disponible?",
  ].join("\n");
  window.open(`https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
}

// ------------------------------------------------------------- utilidades
let tt;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2200); }

async function cargar() {
  try { productos = await api.productos(); }
  catch (e) { $("#grid").innerHTML = `<div class="empty" style="grid-column:1/-1">No se pudo cargar el catálogo. ${esc(e.message)}</div>`; return; }
  pintarCatalogo(); pintarHero(); pintarCarrito();
  const enlace = new URLSearchParams(location.search).get("p");
  if (enlace && !abiertoEnlace) { abiertoEnlace = true; abrirProducto(enlace); }
}
let abiertoEnlace = false;

// ------------------------------------------------------------- eventos
document.addEventListener("click", (e) => {
  const t = e.target;
  const cat = t.closest("[data-cat]");
  if (cat) { filtro.categoria = cat.dataset.cat; pintarCatalogo(); if (!cat.classList.contains("chip")) $("#catalogo").scrollIntoView(); }
  const card = t.closest(".card[data-id]"); if (card) abrirProducto(card.dataset.id);
  if (t.closest("[data-cerrar]") || t.id === "overlay" || t.classList.contains("modal")) cerrarTodo();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarTodo(); });
$("#btnCarrito").onclick = abrirCarrito;
$("#btnCheckout").onclick = () => abrirWhatsApp(lineasCarrito());
$("#btnVaciar").onclick = () => { if (confirm("¿Vaciar el carrito?")) { carrito = []; guardarCarrito(); } };
$("#btnBuscar").onclick = () => { $("#catalogo").scrollIntoView(); setTimeout(() => $("#busqueda").focus(), 300); };
$("#busqueda").oninput = (e) => { filtro.texto = e.target.value; pintarCatalogo(); };
$("#orden").onchange = (e) => { filtro.orden = e.target.value; pintarCatalogo(); };

aplicarMarca();
cargar();
