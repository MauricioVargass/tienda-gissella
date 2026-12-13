// Pestaña "Resumen": números y recomendaciones para decidir qué comprar.
import { money, esc, stockTotal } from "./data.js";

const DIA = 864e5;
const $ = (s, el = document) => el.querySelector(s);
const dias = (d) => Math.floor((Date.now() - new Date(d)) / DIA);
const plural = (n, s, p = s + "s") => `${n} ${n === 1 ? s : p}`;

let opciones = { periodo: 90, estancado: 45 };
let ultimo = null; // { productos, ventas, acciones }

export function pintarResumen(productos, ventas, acciones) {
  ultimo = { productos, ventas, acciones };
  const raiz = $("#tabResumen");
  const vig = ventas.filter((v) => v.estado === "vigente");
  const P = opciones.periodo;
  const desde = Date.now() - P * DIA, desdeAnt = desde - P * DIA;
  const enPeriodo = vig.filter((v) => new Date(v.created_at) >= desde);
  const periodoAnt = vig.filter((v) => { const t = new Date(v.created_at); return t >= desdeAnt && t < desde; });

  // ---------- agregados por producto
  const porProd = new Map(); // id -> {unid, monto, ultima}
  for (const v of vig) for (const it of v.items) {
    const r = porProd.get(it.producto_id) || { unid: 0, unidAll: 0, monto: 0, ultima: null, tallas: {} };
    r.unidAll += it.cantidad;
    if (!r.ultima || v.created_at > r.ultima) r.ultima = v.created_at;
    if (new Date(v.created_at) >= desde) {
      r.unid += it.cantidad; r.monto += it.precio * it.cantidad;
      r.tallas[it.talla] = (r.tallas[it.talla] || 0) + it.cantidad;
    }
    porProd.set(it.producto_id, r);
  }
  const info = (p) => porProd.get(p.id) || { unid: 0, unidAll: 0, monto: 0, ultima: null, tallas: {} };

  // ---------- KPIs
  const suma = (arr) => arr.reduce((a, v) => a + Number(v.total), 0);
  const prendas = (arr) => arr.reduce((a, v) => a + v.items.reduce((x, it) => x + it.cantidad, 0), 0);
  const monto = suma(enPeriodo), montoAnt = suma(periodoAnt);
  const cambio = montoAnt > 0 ? Math.round(((monto - montoAnt) / montoAnt) * 100) : null;
  const clientes = new Map();
  for (const v of enPeriodo) {
    const k = (v.cliente_telefono || "").replace(/\D/g, "") || v.cliente_nombre.trim().toLowerCase();
    const c = clientes.get(k) || { nombre: v.cliente_nombre, tel: v.cliente_telefono, compras: 0, total: 0 };
    c.compras++; c.total += Number(v.total); clientes.set(k, c);
  }
  const repiten = [...clientes.values()].filter((c) => c.compras > 1).length;
  const enStock = productos.filter((p) => p.visible);
  const dineroStock = enStock.reduce((a, p) => a + stockTotal(p) * p.precio, 0);
  const unidStock = enStock.reduce((a, p) => a + stockTotal(p), 0);

  // ---------- decisiones
  const ritmo = (p) => info(p).unid / (P / 30); // prendas por mes
  // tallas que se vendieron en el periodo y ya no tienen stock
  const tallasSinStock = (p) => Object.keys(info(p).tallas).filter((t) => !(Number(p.tallas[t]) > 0));
  const reponer = enStock
    .filter((p) => info(p).unid >= 2 && dias(info(p).ultima) < opciones.estancado &&
      (stockTotal(p) <= Math.max(2, Math.ceil(ritmo(p) * 1.5)) || tallasSinStock(p).length))
    .sort((a, b) => info(b).unid - info(a).unid).slice(0, 6);
  const estancados = enStock
    .filter((p) => stockTotal(p) > 0)
    .map((p) => ({ p, sin: dias(info(p).ultima || p.created_at), nunca: !info(p).ultima }))
    .filter((x) => x.sin >= opciones.estancado)
    .sort((a, b) => b.sin * stockTotal(b.p) * b.p.precio - a.sin * stockTotal(a.p) * a.p.precio);
  const dineroParado = estancados.reduce((a, x) => a + stockTotal(x.p) * x.p.precio, 0);
  const top = productos.filter((p) => info(p).unid > 0).sort((a, b) => info(b).unid - info(a).unid || info(b).monto - info(a).monto).slice(0, 5);

  // ---------- categorías y tallas
  const cats = new Map();
  for (const p of productos) {
    const c = cats.get(p.categoria) || { vendidas: 0, stock: 0 };
    c.vendidas += info(p).unid; if (p.visible) c.stock += stockTotal(p); cats.set(p.categoria, c);
  }
  const listaCats = [...cats.entries()].filter(([, c]) => c.vendidas || c.stock).sort((a, b) => b[1].vendidas - a[1].vendidas);
  const tallas = new Map();
  for (const p of productos) for (const [t, n] of Object.entries(info(p).tallas)) tallas.set(t, (tallas.get(t) || 0) + n);
  const listaTallas = [...tallas.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const mejores = [...clientes.values()].sort((a, b) => b.total - a.total).slice(0, 5);

  // ---------- meses (últimos 6)
  const meses = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - i);
    const fin = new Date(d); fin.setMonth(fin.getMonth() + 1);
    const vs = vig.filter((v) => { const t = new Date(v.created_at); return t >= d && t < fin; });
    meses.push({ etiqueta: d.toLocaleDateString("es-PE", { month: "short" }).replace(".", ""), largo: d.toLocaleDateString("es-PE", { month: "long", year: "numeric" }),
      monto: suma(vs), ventas: vs.length, prendas: prendas(vs), actual: i === 0 });
  }

  const hayVentas = vig.length > 0;
  const periodoTxt = `últimos ${P} días`;

  raiz.innerHTML = `
    <div class="section-head">
      <h2>Resumen</h2>
      <div class="toolbar">
        <label class="hint">Mirar los
          <select class="select" id="selPeriodo">${[30, 90, 180, 365].map((d) =>
            `<option value="${d}" ${d === P ? "selected" : ""}>últimos ${d} días</option>`).join("")}</select></label>
      </div>
    </div>

    ${hayVentas ? "" : `<div class="note" style="margin-bottom:20px">Todavía no hay ventas registradas. Cuando registres ventas en la pestaña <b>Ventas</b>, aquí verás qué se vende, qué no y qué te conviene volver a comprar.</div>`}

    <div class="stats">
      <div class="stat"><small>Vendido (${periodoTxt})</small><b>${money(monto)}</b>
        ${cambio === null ? `<span class="hint">—</span>` :
          `<span class="trend ${cambio >= 0 ? "up" : "down"}">${cambio >= 0 ? "▲" : "▼"} ${Math.abs(cambio)}% vs. los ${P} días anteriores</span>`}</div>
      <div class="stat"><small>Prendas vendidas</small><b>${prendas(enPeriodo)}</b><span class="hint">${plural(enPeriodo.length, "venta")}</span></div>
      <div class="stat"><small>Clientes</small><b>${clientes.size}</b><span class="hint">${plural(repiten, "volvió a comprar", "volvieron a comprar")}</span></div>
      <div class="stat"><small>Mercadería en tienda</small><b>${money(dineroStock)}</b><span class="hint">${plural(unidStock, "prenda")} a precio de venta</span></div>
    </div>

    <div class="dash-card">
      <div class="dash-head"><h3>Ventas por mes</h3><span class="hint">últimos 6 meses · el más oscuro es el mes en curso</span></div>
      ${graficoMeses(meses)}
    </div>

    <div class="dash-grid">
      <div class="dash-card">
        <div class="dash-head"><h3><span class="dot ok"></span>Vuelve a comprar</h3><span class="hint">se venden bien y queda poco</span></div>
        ${reponer.length ? `<ul class="dash-list">${reponer.map((p) => {
          const s = stockTotal(p), r = ritmo(p);
          return `<li>${miniatura(p)}<div><b>${esc(p.nombre)}</b>
            <span class="hint">Vendiste ${plural(info(p).unid, "prenda")} · ${s ? `quedan ${s}` : "<b class='txt-bad'>agotado</b>"}${r >= 1 ? ` · se vende ~${Math.round(r)} al mes` : ""}</span>
            ${tallasSinStock(p).length && s ? `<span class="hint txt-bad">Agotada en talla ${tallasSinStock(p).map(esc).join(", ")}</span>` : ""}
            ${tallasTop(info(p).tallas)}</div></li>`; }).join("")}</ul>`
          : vacio(hayVentas ? "Nada urgente: lo que se vende todavía tiene stock." : "Aparecerá cuando haya ventas.")}
      </div>

      <div class="dash-card">
        <div class="dash-head"><h3><span class="dot bad"></span>No compres más de esto</h3>
          <label class="hint">sin vender hace
            <select class="select select-sm" id="selEstancado">${[30, 45, 60, 90].map((d) =>
              `<option value="${d}" ${d === opciones.estancado ? "selected" : ""}>${d}+ días</option>`).join("")}</select></label></div>
        ${estancados.length ? `
          <p class="hint" style="margin:0 0 10px">Tienes <b>${money(dineroParado)}</b> en ropa que no se mueve. Prueba ponerla en oferta, sacarle nuevas fotos o publicarla en tu estado de WhatsApp.</p>
          <ul class="dash-list">${estancados.slice(0, 6).map(({ p, sin, nunca }) => `
            <li>${miniatura(p)}<div><b>${esc(p.nombre)}</b>
              <span class="hint">${nunca ? `Nunca se vendió · publicada hace ${sin} días` : `Última venta hace ${sin} días`} · ${plural(stockTotal(p), "prenda")} (${money(stockTotal(p) * p.precio)})</span></div>
              <button class="btn btn-ghost btn-sm" data-oferta="${p.id}">${p.precio_anterior > p.precio ? "Editar oferta" : "Poner oferta"}</button></li>`).join("")}</ul>
          ${estancados.length > 6 ? `<p class="hint" style="margin:8px 0 0">…y ${estancados.length - 6} más.</p>` : ""}`
          : vacio(hayVentas ? `¡Bien! Ninguna prenda lleva más de ${opciones.estancado} días sin venderse.` : "Aparecerá cuando haya ventas o cuando una prenda pase un tiempo sin venderse.")}
      </div>

      <div class="dash-card">
        <div class="dash-head"><h3>Lo más vendido</h3><span class="hint">${periodoTxt}</span></div>
        ${top.length ? barras(top.map((p) => ({ etiqueta: p.nombre, valor: info(p).unid, extra: money(info(p).monto) })), "prendas")
          : vacio("Sin ventas en este periodo.")}
      </div>

      <div class="dash-card">
        <div class="dash-head"><h3>Por categoría</h3><span class="hint">vendidas (${periodoTxt}) vs. lo que tienes</span></div>
        ${listaCats.length ? `<table class="dash-table"><thead><tr><th>Categoría</th><th>Vendidas</th><th>En tienda</th><th></th></tr></thead><tbody>
          ${listaCats.map(([c, d]) => `<tr><td>${esc(c)}</td><td>${d.vendidas}</td><td>${d.stock}</td><td>${consejoCategoria(d, P)}</td></tr>`).join("")}
          </tbody></table>` : vacio("Aún no hay productos.")}
      </div>

      <div class="dash-card">
        <div class="dash-head"><h3>Tallas que más salen</h3><span class="hint">${periodoTxt}</span></div>
        ${listaTallas.length ? barras(listaTallas.map(([t, n]) => ({ etiqueta: `Talla ${t}`, valor: n })), "prendas")
          + `<p class="hint" style="margin:10px 0 0">Cuando compres, lleva más de estas tallas.</p>`
          : vacio("Sin ventas en este periodo.")}
      </div>

      <div class="dash-card">
        <div class="dash-head"><h3>Mejores clientes</h3><span class="hint">${periodoTxt}</span></div>
        ${mejores.length ? `<ul class="dash-list">${mejores.map((c) => {
          const tel = String(c.tel || "").replace(/\D/g, ""), wa = tel.length === 9 ? "51" + tel : tel;
          return `<li><div class="avatar">${esc(c.nombre.trim()[0] || "?")}</div><div><b>${esc(c.nombre)}</b>
            <span class="hint">${plural(c.compras, "compra")} · ${money(c.total)}</span></div>
            ${tel ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/${wa}">WhatsApp</a>` : ""}</li>`; }).join("")}</ul>
          <p class="hint" style="margin:10px 0 0">Avísales primero cuando llegue mercadería nueva.</p>`
          : vacio("Sin ventas en este periodo.")}
      </div>
    </div>`;

  $("#selPeriodo").onchange = (e) => { opciones.periodo = +e.target.value; repintar(); };
  $("#selEstancado").onchange = (e) => { opciones.estancado = +e.target.value; repintar(); };
  raiz.querySelectorAll("[data-oferta]").forEach((b) => (b.onclick = () => acciones.editar(b.dataset.oferta)));
  activarTooltip(raiz);
}

function repintar() { if (ultimo) pintarResumen(ultimo.productos, ultimo.ventas, ultimo.acciones); }
let rz, anchoPrevio = innerWidth;
addEventListener("resize", () => {
  clearTimeout(rz);
  rz = setTimeout(() => { if (Math.abs(innerWidth - anchoPrevio) > 40 && !$("#tabResumen").hidden) { anchoPrevio = innerWidth; repintar(); } }, 250);
});

// ---------- piezas
const vacio = (t) => `<p class="hint dash-empty">${t}</p>`;
const miniatura = (p) => `<img class="thumb" src="${esc(p.imagenes[0] || "")}" alt="">`;
function tallasTop(t) {
  const arr = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return arr.length ? `<span class="hint">Más pedidas: ${arr.map(([k, n]) => `${esc(k)} (${n})`).join(", ")}</span>` : "";
}
function consejoCategoria(d, P) {
  const mensual = d.vendidas / (P / 30);
  if (d.vendidas === 0 && d.stock > 0) return `<span class="pill-s bad">Sin ventas</span>`;
  if (d.stock === 0 && d.vendidas > 0) return `<span class="pill-s ok">Comprar</span>`;
  if (mensual > 0 && d.stock / mensual > 4) return `<span class="pill-s warn">Te sobra</span>`;
  if (mensual > 0 && d.stock / mensual < 1) return `<span class="pill-s ok">Comprar</span>`;
  return `<span class="hint">Bien</span>`;
}

// Barras horizontales de una sola serie (un color), con el valor escrito
function barras(filas, unidad) {
  const max = Math.max(...filas.map((f) => f.valor), 1);
  return `<div class="hbars">${filas.map((f) => `
    <div class="hbar" data-tip="${esc(f.etiqueta)}: ${f.valor} ${unidad}${f.extra ? ` · ${esc(f.extra)}` : ""}">
      <span class="hbar-label">${esc(f.etiqueta)}</span>
      <span class="hbar-track"><span class="hbar-fill" style="width:${Math.max(3, (f.valor / max) * 100)}%"></span></span>
      <span class="hbar-val">${f.valor}</span>
    </div>`).join("")}</div>`;
}

// Columnas por mes (SVG), una sola serie; etiqueta solo en el mes mayor y el actual
function graficoMeses(meses) {
  const ancho0 = ($("#tabResumen")?.clientWidth || 900) - 44;
  const W = Math.round(Math.max(280, Math.min(900, ancho0))), H = W < 500 ? 190 : 220, m = { t: 24, r: 8, b: 28, l: 8 };
  const max = Math.max(...meses.map((x) => x.monto), 1);
  const paso = (W - m.l - m.r) / meses.length, ancho = Math.min(56, paso * 0.56);
  const y = (v) => H - m.b - (v / max) * (H - m.t - m.b);
  const iMax = meses.reduce((bi, x, i) => (x.monto > meses[bi].monto ? i : bi), 0);
  const corto = (v) => money(Math.round(v)).replace(/\.00$/, "");
  const r = 4;
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ventas por mes">
    <line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" class="axis"/>
    ${meses.map((x, i) => {
      const cx = m.l + paso * i + paso / 2, x0 = cx - ancho / 2, y0 = y(x.monto), h = H - m.b - y0;
      const barra = h > 0 ? `<path class="bar ${x.actual ? "bar-now" : ""}" d="M${x0},${H - m.b} V${y0 + Math.min(r, h)} q0,-${Math.min(r, h)} ${r},-${Math.min(r, h)} H${x0 + ancho - r} q${r},0 ${r},${Math.min(r, h)} V${H - m.b} Z"/>` : "";
      const lbl = (i === iMax || x.actual) && x.monto > 0 ? `<text x="${cx}" y="${y0 - 7}" class="val">${corto(x.monto)}</text>` : "";
      return `<g class="col" data-tip="${esc(x.largo)}: ${money(x.monto)} · ${plural(x.ventas, "venta")} · ${plural(x.prendas, "prenda")}${x.actual ? " (mes en curso)" : ""}">
        <rect x="${cx - paso / 2}" y="0" width="${paso}" height="${H}" fill="transparent"/>
        ${barra}${lbl}
        <text x="${cx}" y="${H - 9}" class="mes">${esc(x.etiqueta)}</text></g>`;
    }).join("")}
  </svg></div>
  <details class="hint" style="margin-top:6px"><summary>Ver como tabla</summary>
    <table class="dash-table"><thead><tr><th>Mes</th><th>Vendido</th><th>Ventas</th><th>Prendas</th></tr></thead>
    <tbody>${meses.map((x) => `<tr><td>${esc(x.largo)}</td><td>${money(x.monto)}</td><td>${x.ventas}</td><td>${x.prendas}</td></tr>`).join("")}</tbody></table></details>`;
}

// Tooltip compartido
function activarTooltip(raiz) {
  let tip = document.getElementById("dashTip");
  if (!tip) { tip = document.createElement("div"); tip.id = "dashTip"; tip.className = "dash-tip"; document.body.append(tip); }
  raiz.querySelectorAll("[data-tip]").forEach((el) => {
    el.onmousemove = (e) => {
      tip.textContent = el.dataset.tip; tip.style.opacity = 1;
      const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8);
      tip.style.transform = `translate(${x}px, ${e.clientY - tip.offsetHeight - 12}px)`;
      el.classList.add("hover");
    };
    el.onmouseleave = () => { tip.style.opacity = 0; el.classList.remove("hover"); };
  });
}
