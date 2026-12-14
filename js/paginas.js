import { aplicarComunes } from "./legal.js";
aplicarComunes();
const CFG = window.TIENDA;
document.querySelectorAll("[data-ruc-texto]").forEach((el) => (el.textContent = CFG.ruc ? `, con RUC ${CFG.ruc}` : ""));
