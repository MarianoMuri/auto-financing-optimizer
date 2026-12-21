// Puente entre el calculador (página) y la extensión.
window.addEventListener("message", (e) => {
  if (e.source !== window || !e.data || e.data.type !== "AFO_BUSCAR") return;
  chrome.runtime.sendMessage({ type: "buscar", cuil: String(e.data.cuil) }, (res) => {
    window.postMessage({ type: "AFO_RESULTADO", res: res || { error: "Sin respuesta de la extensión" } }, "*");
  });
});
chrome.runtime.onMessage.addListener((m) => {
  if (m.type === "progreso") window.postMessage({ type: "AFO_PROGRESO", texto: m.texto }, "*");
});
window.postMessage({ type: "AFO_LISTO" }, "*");
