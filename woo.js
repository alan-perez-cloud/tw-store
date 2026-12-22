// woo.js — lectura del catálogo de WooCommerce (Store API pública, sin claves)

(function () {
  // En tw2ism.com se usa el mismo dominio; en local apunta a la tienda real
  const BASE = location.hostname.endsWith("tw2ism.com")
    ? ""
    : (window.TW_API_BASE || "https://tw2ism.com");

  const API = BASE + "/wp-json/wc/store/v1";

  // Entorno:
  //   hosting (tw2ism.com)          -> WooCommerce real
  //   localhost                      -> datos-local.json (tus productos y fotos de prueba)
  //   localhost/...?fuente=tienda    -> WooCommerce real, vía woo-local.php
  const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname) && !window.TW_API_BASE;
  const FUENTE_TIENDA = new URLSearchParams(location.search).get("fuente") === "tienda";
  const DATOS_LOCALES = LOCAL && !FUENTE_TIENDA;
  const url = (path) => LOCAL ? "woo-local.php?path=" + encodeURIComponent(path) : API + path;

  let locales = null;
  async function datosLocales() {
    if (!locales) {
      const res = await fetch("datos-local.json", { cache: "no-store" });
      if (!res.ok) throw new Error("No se encontró datos-local.json");
      locales = await res.json();
    }
    return locales;
  }

  // Responde como la Store API, pero desde datos-local.json
  async function getLocal(path) {
    const d = await datosLocales();
    if (path.startsWith("/products/categories")) return d.categories;
    const q = new URLSearchParams(path.split("?")[1] || "");
    if (Number(q.get("page") || 1) > 1) return [];
    let lista = d.products;
    if (q.get("category")) lista = lista.filter((p) => p.categories.some((c) => String(c.id) === q.get("category")));
    if (q.get("search")) {
      const vistos = new Set();
      lista = lista.filter((p) => p.name.toLowerCase().includes(q.get("search").toLowerCase()))
        .filter((p) => !vistos.has(p.name) && vistos.add(p.name));
    }
    return lista;
  }

  // Categorías que no se muestran en el select
  const OCULTAS = ["sin-categorizar", "uncategorized"];

  // Slug de la categoría Coming Soon en WooCommerce
  const COMING_SOON = "coming-soon";

  // ---- Logs: errores y avisos van a log.php (logs/tw-store.log en el hosting)
  const LOG_URL = window.TW_LOG_URL || "log.php";
  let enviados = 0;

  function log(nivel, evento, datos = {}) {
    const entrada = { nivel, evento, datos, pagina: location.pathname + location.search };
    (nivel === "error" ? console.error : console.warn)("[tw]", evento, datos);
    if (enviados >= 30) return; // tope por visita, para no inundar el archivo
    enviados++;
    try {
      const body = JSON.stringify(entrada);
      if (!(navigator.sendBeacon && navigator.sendBeacon(LOG_URL, new Blob([body], { type: "application/json" })))) {
        fetch(LOG_URL, { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
      }
    } catch (e) { /* el log nunca debe romper la página */ }
  }

  window.addEventListener("error", (e) => {
    if (e.target && e.target !== window && e.target.tagName === "IMG") {
      log("warn", "imagen_no_carga", { src: e.target.currentSrc || e.target.src });
    } else if (e.message) {
      log("error", "js_error", { msg: e.message, archivo: e.filename, linea: e.lineno });
    }
  }, true);

  window.addEventListener("unhandledrejection", (e) => {
    log("error", "promesa_rechazada", { msg: String(e.reason && e.reason.message || e.reason) });
  });

  async function get(path) {
    if (DATOS_LOCALES) return getLocal(path);
    // Marca de tiempo por minuto: la caché del hosting nunca entrega datos de más de 1 minuto
    path += (path.includes("?") ? "&" : "?") + "_t=" + Math.floor(Date.now() / 60000);
    const t0 = performance.now();
    let res;
    try {
      res = await fetch(url(path), { headers: { Accept: "application/json" } });
    } catch (e) {
      log("error", "api_sin_conexion", { path, msg: e.message });
      throw e;
    }
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) {
      log("error", "api_error", { path, status: res.status, ms });
      throw new Error("WooCommerce " + res.status + " en " + path);
    }
    if (ms > 3000) log("warn", "api_lenta", { path, ms });
    return res.json();
  }

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  // Los nombres de WooCommerce vienen con entidades HTML (&amp;, &#8211;...)
  function texto(html) {
    const t = document.createElement("textarea");
    t.innerHTML = html ?? "";
    return t.value;
  }

  function precio(p) {
    const pr = p.prices || {};
    if (!pr.price) return "";
    const n = Number(pr.price) / Math.pow(10, pr.currency_minor_unit ?? 2);
    return (pr.currency_prefix || "") + n.toFixed(pr.currency_minor_unit ?? 2) + (pr.currency_suffix || "");
  }

  // Convierte un producto de WooCommerce al formato que usan las cards
  function normalizar(p) {
    const img = (p.images && p.images[0]) || null;
    const cats = (p.categories || []).map((c) => c.slug);
    const comingSoon = cats.includes(COMING_SOON);
    return {
      id: p.id,
      item: p.sku ? p.sku : "Item " + String(p.id).padStart(3, "0"),
      nombre: texto(p.name),
      precio: precio(p),
      imagen: img ? img.src : "",
      srcset: img ? (img.srcset || "") : "",
      miniatura: img ? (img.thumbnail || img.src) : "",
      status: comingSoon ? "Coming soon" : (p.is_in_stock ? "" : "Sold out"),
      comingSoon,
      cats,
      link: p.permalink || "#"
    };
  }

  async function categorias() {
    const cats = await get("/products/categories");
    return cats
      .filter((c) => !OCULTAS.includes(c.slug))
      .map((c) => ({ id: c.id, slug: c.slug, nombre: texto(c.name), count: c.count }));
  }

  async function productos(params = {}) {
    // La API entrega máximo 100 por página; se piden más páginas si hace falta
    const porPagina = Number(params.per_page || 100);
    const todos = [];
    for (let page = 1; page <= 10; page++) {
      const q = new URLSearchParams({ per_page: String(porPagina), ...params, page: String(page) });
      const data = await get("/products?" + q.toString());
      todos.push(...data);
      if (data.length < porPagina || params.per_page) break;
    }
    return todos.map(normalizar);
  }

  window.TWWoo = { categorias, productos, esc, log, COMING_SOON, entorno: DATOS_LOCALES ? "local" : "tienda" };
})();
