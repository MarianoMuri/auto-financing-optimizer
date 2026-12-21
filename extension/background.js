// Busca las ofertas de un CUIL en BNA +Autos y en Banco Provincia.
// El vendedor tiene que estar logueado en los dos portales en este Chrome.
const BNA = "https://masautos.bna.com.ar/";
const PCIA = "https://www.bancoprovincia.com.ar/comercializacionexterna/";

chrome.runtime.onMessage.addListener((m, sender, send) => {
  if (m.type !== "buscar") return;
  buscar(m.cuil, sender.tab && sender.tab.id).then(send, (e) => send({ error: String(e) }));
  return true;
});

async function buscar(cuil, desde) {
  const aviso = (texto) => desde && chrome.tabs.sendMessage(desde, { type: "progreso", texto }).catch(() => {});
  if (!/^\d{11}$/.test(cuil)) return { error: "El CUIL tiene que tener 11 números" };
  aviso("Buscando en Banco Nación...");
  let bna = await enPestana(BNA + "Prestamo/Identificacion", BNA, bnaBuscar, [cuil]).catch((e) => ({ error: String(e) }));
  if (!bna || bna.error) bna = await enPestana(BNA + "Prestamo/Identificacion", BNA, bnaBuscar, [cuil]).catch((e) => ({ error: String(e) }));
  aviso("Buscando en Banco Provincia, cuotas fijas...");
  const fija = await enPestana(PCIA + "solicitud", PCIA, pciaLinea, [cuil, "PRESTAMO A DISTANCIA - AUTOS"]).catch((e) => ({ error: String(e) }));
  aviso("Buscando en Banco Provincia, UVA...");
  const uva = await enPestana(PCIA + "solicitud", PCIA, pciaLinea, [cuil, "PRESTAMO A DISTANCIA - AUTOS UVA"]).catch((e) => ({ error: String(e) }));
  return { cuil, bna, pcia: { fija, uva } };
}

// Abre (o reutiliza) una pestaña del portal, la lleva a la página indicada y corre la búsqueda ahí.
async function enPestana(url, prefijo, func, args) {
  let [tab] = await chrome.tabs.query({ url: prefijo + "*" });
  if (tab) await chrome.tabs.update(tab.id, { url });
  else tab = await chrome.tabs.create({ url, active: false });
  await esperarCarga(tab.id);
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "MAIN", func, args });
  return r && r.result;
}

function esperarCarga(id) {
  // Espera a que la pestaña empiece a cargar la página nueva y que termine.
  return new Promise((ok) => {
    let vioCarga = false;
    const t0 = Date.now();
    const ver = async () => {
      const t = await chrome.tabs.get(id);
      if (t.status === "loading") vioCarga = true;
      if (t.status === "complete" && (vioCarga || Date.now() - t0 > 4000)) setTimeout(ok, 1500);
      else setTimeout(ver, 200);
    };
    ver();
  });
}

// ---------- BNA +Autos (se ejecuta dentro del portal) ----------
async function bnaBuscar(cuil) {
  const P = new DOMParser();
  const leer = async (r) => P.parseFromString(await r.text(), "text/html");
  const post = async (u, datos) => leer(await fetch(u, { method: "POST", credentials: "include", body: new URLSearchParams(datos) }));
  const campos = (f) => Object.fromEntries([...f.querySelectorAll("input[name]")].filter((i) => i.type !== "submit").map((i) => [i.name, i.value]));
  const token = (d) => (d.querySelector("[name=__RequestVerificationToken]") || {}).value;
  // Paso 1, cargar el CUIL y leer las ofertas (cuota fija y UVA)
  const ofertasDoc = async () => {
    const ini = await leer(await fetch("/Prestamo/Identificacion", { credentials: "include" }));
    if (!ini.querySelector("[name=Cuil]")) return null;
    const d = await post("/Prestamo/Identificacion", { Cuil: cuil, __RequestVerificationToken: token(ini) });
    return [...d.querySelectorAll('form[action*="SeleccionarOferta"]')].map(campos);
  };
  // Pasos 2 y 3, elegir la oferta, pedir un monto y leer los plazos que habilita el banco
  const plazosPara = async (i, monto) => {
    const lista = await ofertasDoc();
    const d2 = await post("/Prestamo/SeleccionarOferta", lista[i]);
    const f2 = d2.querySelector('form[action*="CargarMontosDisponibles"]');
    if (!f2) return [];
    const c = campos(f2);
    c.Cuil = cuil;
    c.MontoSolicitadoFormateado = Math.floor(monto).toLocaleString("es-AR");
    const d3 = await post("/Prestamo/CargarMontosDisponibles", c);
    return [...d3.querySelectorAll("#Plazo option, select[name=Plazo] option")].map((x) => +x.value).filter(Boolean);
  };
  const lista = await ofertasDoc();
  if (lista === null) return { error: "login" };
  if (!lista.length) return { sinOferta: true, mensaje: "Sin oferta disponible" };
  const ofertas = [];
  for (let i = 0; i < lista.length; i++) {
    const o = lista[i];
    const plazos = await plazosPara(i, +o.MontoMinimo);
    const plazosAlMax = await plazosPara(i, +o.MontoMaximo);
    ofertas.push({ uva: /UVA/i.test(o.Bonificacion || ""), max: +o.MontoMaximo, min: +o.MontoMinimo, tna: +o.TNA, plazos, plazosAlMax });
  }
  return { ofertas };
}

// ---------- Banco Provincia (se ejecuta dentro del portal) ----------
// Usa la misma pantalla que el vendedor: carga el CUIL, elige la línea y lee la oferta que devuelve el banco.
async function pciaLinea(cuil, linea) {
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const hasta = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await esperar(250); } return null; };
  if (/login/i.test(location.pathname)) return { error: "login" };
  const capturas = [];
  const guardar = (url, texto) => { if (/\/Ofertas$/i.test(String(url))) { try { capturas.push(JSON.parse(texto)); } catch (e) {} } };
  const of = window.fetch;
  window.fetch = async (...a) => { const r = await of(...a); r.clone().text().then((t) => guardar(a[0] && a[0].url ? a[0].url : a[0], t)).catch(() => {}); return r; };
  const op = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { this.addEventListener("load", () => guardar(u, this.responseText)); return op.apply(this, arguments); };

  const boton = (txt) => [...document.querySelectorAll("button, [role=button]")].find((b) => b.innerText.replace(/\s+/g, " ").trim().toUpperCase() === txt.toUpperCase());
  const input = await hasta(() => document.querySelector('input[placeholder="CUIT"]'));
  if (!input) return { error: "No encontré la pantalla de nueva solicitud" };
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(input, cuil);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  (await hasta(() => boton("Buscar"))).click();
  await esperar(1500);
  const b = await hasta(() => boton(linea));
  if (!b) return { error: "No encontré la línea " + linea };
  b.click();
  await esperar(400);
  const cont = await hasta(() => { const c = boton("Continuar"); return c && !c.disabled && c; });
  if (!cont) return { error: "El botón Continuar no se habilitó" };
  cont.click();
  const res = await hasta(() => capturas[0]);
  if (!res) return { error: "El banco no respondió" };
  if (res.error || !res.contenido) return { sinOferta: true, mensaje: res.descripcionError || "Sin oferta disponible" };
  const c = res.contenido;
  return { monto: c.monto, cuota: c.cuota, tasa: c.tasa, plazos: c.plazos, cft: c.cfteav };
}
