// Datos legales compartidos por las páginas (pie de página, proveedor, etc.)
const CFG = window.TIENDA;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const titular = () => CFG.razonSocial || CFG.nombre;
export const contacto = () =>
  [CFG.correo && `correo <a href="mailto:${esc(CFG.correo)}">${esc(CFG.correo)}</a>`,
   CFG.whatsapp && `WhatsApp <a href="https://wa.me/${esc(CFG.whatsapp)}" target="_blank" rel="noopener">+${esc(CFG.whatsapp.replace(/^51/, "51 "))}</a>`]
    .filter(Boolean).join(" o ");

// Línea legal del pie de página (RUC + razón social + enlaces)
export function pieLegal() {
  const datos = [
    CFG.razonSocial && esc(CFG.razonSocial),
    CFG.ruc && `RUC ${esc(CFG.ruc)}`,
    CFG.domicilioFiscal && esc(CFG.domicilioFiscal),
  ].filter(Boolean).join(" · ");
  return `
    <div class="legal-links">
      <a href="libro-reclamaciones.html" class="libro-link">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H19v16H5.5A1.5 1.5 0 0 0 4 20.5v-16Z"/><path d="M4 20.5A1.5 1.5 0 0 1 5.5 19H19v2H5.5A1.5 1.5 0 0 1 4 20.5Z"/></svg>
        Libro de Reclamaciones</a>
      <a href="cambios.html">Cambios y devoluciones</a>
      <a href="privacidad.html">Política de privacidad</a>
    </div>
    <div>© ${new Date().getFullYear()} ${esc(CFG.nombre)}${datos ? ` · ${datos}` : ""}</div>`;
}

export function aplicarComunes() {
  document.querySelectorAll("[data-nombre-logo]").forEach((el) => (el.innerHTML = `${esc(CFG.nombre)}<span>.</span>`));
  document.querySelectorAll("[data-cfg]").forEach((el) => {
    const k = el.dataset.cfg;
    const v = k === "titular" ? titular() : k === "contacto" ? contacto() : CFG[k];
    if (k === "contacto") el.innerHTML = v; else el.textContent = v ?? "";
  });
  const pie = document.getElementById("pieLegal");
  if (pie) pie.innerHTML = pieLegal();
}
