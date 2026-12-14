import { api, esc } from "./data.js";
import { aplicarComunes, titular } from "./legal.js";

const CFG = window.TIENDA;
const $ = (s) => document.querySelector(s);
aplicarComunes();

$("#proveedor").innerHTML = `
  <div><small>Proveedor</small><b>${esc(titular())}</b></div>
  <div><small>RUC</small><b>${esc(CFG.ruc || "En trámite")}</b></div>
  <div><small>Domicilio</small><b>${esc(CFG.domicilioFiscal || CFG.direccionTienda)}</b></div>
  <div><small>Fecha</small><b>${new Date().toLocaleDateString("es-PE")}</b></div>`;

const f = $("#formReclamo");
f.menor_de_edad.onchange = () => { $("#campoApoderado").hidden = !f.menor_de_edad.checked; };

f.addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("#errorReclamo"), btn = $("#btnEnviarReclamo");
  const fallo = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: "center" }); };
  const d = Object.fromEntries(new FormData(f));
  d.menor_de_edad = f.menor_de_edad.checked;
  for (const [k, n] of [["nombre", "tu nombre"], ["numero_documento", "tu número de documento"], ["domicilio", "tu domicilio"],
    ["bien_descripcion", "la descripción del producto o servicio"], ["detalle", "el detalle del reclamo"]])
    if ((d[k] || "").trim().length < 2) return fallo(`Escribe ${n}.`);
  if (!d.email.trim() && d.telefono.replace(/\D/g, "").length < 6) return fallo("Deja un correo o un teléfono para responderte.");
  if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) return fallo("Revisa el correo electrónico.");
  if (d.menor_de_edad && (d.apoderado || "").trim().length < 2) return fallo("Escribe el nombre de tu padre, madre o apoderado.");
  if (!f.acepto.checked) return fallo("Marca la casilla de declaración para continuar.");
  delete d.acepto;
  if (!d.menor_de_edad) d.apoderado = "";

  err.hidden = true; btn.disabled = true; btn.textContent = "Enviando…";
  try {
    const res = await api.registrarReclamo(d);
    mostrarConstancia(res, d);
  } catch (ex) {
    fallo(ex.message || "No se pudo enviar. Inténtalo otra vez.");
    btn.disabled = false; btn.textContent = "Enviar reclamo";
  }
});

function mostrarConstancia(res, d) {
  const fecha = new Date(res.fecha).toLocaleString("es-PE", { dateStyle: "long", timeStyle: "short" });
  const fila = (k, v) => (v ? `<tr><th>${k}</th><td>${esc(v)}</td></tr>` : "");
  f.hidden = true;
  const c = $("#constancia");
  c.hidden = false;
  c.innerHTML = `
    <div class="form-card constancia">
      <div class="success" style="padding:10px 0 0">
        <div class="check"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m5 12 5 5 9-10"/></svg></div>
        <h2>${d.tipo === "queja" ? "Queja registrada" : "Reclamo registrado"}</h2>
        <div class="code">N.° ${esc(res.codigo)}</div>
        <p class="hint" style="margin:0">Registrado el ${esc(fecha)}<br>Te responderemos en un plazo máximo de 15 días hábiles.</p>
      </div>
      <h3>Constancia</h3>
      <table class="tabla-constancia">
        ${fila("Proveedor", `${titular()}${CFG.ruc ? ` — RUC ${CFG.ruc}` : ""}`)}
        ${fila("Nombre", d.nombre)}
        ${fila("Documento", `${d.tipo_documento} ${d.numero_documento}`)}
        ${fila("Domicilio", d.domicilio)}
        ${fila("Teléfono", d.telefono)}
        ${fila("Correo", d.email)}
        ${fila("Padre/madre o apoderado", d.apoderado)}
        ${fila("Bien contratado", `${d.bien_tipo === "servicio" ? "Servicio" : "Producto"}: ${d.bien_descripcion}`)}
        ${fila("Monto reclamado", d.monto ? `S/ ${Number(d.monto).toFixed(2)}` : "")}
        ${fila("Tipo", d.tipo === "queja" ? "Queja" : "Reclamo")}
        ${fila("Detalle", d.detalle)}
        ${fila("Pedido", d.pedido)}
      </table>
      <p class="hint">Guarda esta constancia: puedes imprimirla o guardarla como PDF.</p>
      <div class="acciones-constancia">
        <button class="btn" id="btnImprimir">Imprimir / guardar PDF</button>
        <a class="btn btn-ghost" href="./">Volver a la tienda</a>
      </div>
    </div>`;
  $("#btnImprimir").onclick = () => print();
  c.scrollIntoView({ block: "start" });
}
