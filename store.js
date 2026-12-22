// store.js — select de categorías y grid de productos desde WooCommerce

(function () {
  const select = document.getElementById("store-select");
  const grid = document.getElementById("store-grid");
  const titulo = document.getElementById("store-title");
  const { esc } = window.TWWoo;

  // Las 3 secciones del diseño original, con sus mismos nombres y valores de URL.
  // Cada una muestra la categoría de WooCommerce que tenga ese slug o ese nombre.
  const SECCIONES = [
    { slug: "colecciones",  nombre: "Colecciones",  titulo: "ONE ON TWOISM", buscar: ["colecciones"] },
    { slug: "new-arrivals", nombre: "New Arrivals", titulo: "NEW ARRIVALS",  buscar: ["new-arrivals", "new arrivals"] },
    { slug: "tshirts",      nombre: "T-Shirts",     titulo: "T-SHIRTS",      buscar: ["tshirts", "t-shirts", "t-shirt"] }
  ];
  let cats = [];
  const cache = {};

  function card(p) {
    const img = p.imagen
      ? `<img src="${esc(p.imagen)}"${p.srcset ? ` srcset="${esc(p.srcset)}" sizes="(max-width: 600px) 50vw, (max-width: 1024px) 33vw, 25vw"` : ""} alt="${esc(p.nombre)}" loading="lazy" />`
      : `<span class="tw-store-item-noimg"></span>`;
    return `
      <a class="tw-store-item" href="${esc(p.link)}">
        ${img}
        <span class="tw-store-item-line">
          <span class="tw-store-item-number">${esc(p.item)}</span>
          <span class="tw-store-item-name">${esc(p.nombre)}</span>
          <span class="tw-store-item-status">${esc(p.status)}</span>
        </span>
      </a>`;
  }

  function mensaje(txt) {
    grid.innerHTML = `<p class="tw-store-msg">${esc(txt)}</p>`;
  }

  async function renderSeccion(slug) {
    const cat = cats.find((c) => c.slug === slug) || cats[0];

    titulo.textContent = cat.titulo;
    select.value = cat.slug;

    if (!cache[cat.slug]) {
      if (!cat.id) {
        window.TWWoo.log("warn", "categoria_no_existe", { seccion: cat.slug });
        return mensaje("No hay productos en esta categoría.");
      }
      grid.setAttribute("aria-busy", "true");
      try {
        const params = { category: String(cat.id) };
        const lista = await window.TWWoo.productos(params);
        cache[cat.slug] = lista;
      } catch (e) {
        console.error(e);
        grid.removeAttribute("aria-busy");
        return mensaje("No se pudieron cargar los productos.");
      }
      grid.removeAttribute("aria-busy");
    }

    // Si el usuario cambió de categoría mientras cargaba, no pisar la nueva
    if (select.value !== cat.slug) return;

    const lista = cache[cat.slug];
    if (!lista.length) return mensaje("No hay productos en esta categoría.");
    grid.innerHTML = lista.map(card).join("");
  }

  // Si una foto no carga, se cambia por el recuadro gris (el aviso va al log)
  grid.addEventListener("error", (e) => {
    if (e.target.tagName !== "IMG") return;
    const box = document.createElement("span");
    box.className = "tw-store-item-noimg";
    e.target.replaceWith(box);
  }, true);

  async function init() {
    try {
      const woo = await window.TWWoo.categorias();
      // Une cada sección fija con su categoría de WooCommerce
      cats = SECCIONES.map((s) => {
        const c = woo.find((w) => s.buscar.includes(w.slug) || s.buscar.includes(w.nombre.toLowerCase()));
        return { ...s, id: c ? c.id : null };
      });
    } catch (e) {
      console.error(e);
      return mensaje("No se pudo conectar con la tienda.");
    }

    select.innerHTML = cats
      .map((c) => `<option value="${esc(c.slug)}">${esc(c.nombre)}</option>`)
      .join("");

    const inicial = new URLSearchParams(location.search).get("seccion");
    renderSeccion(inicial);

    select.addEventListener("change", function () {
      // Cambia solo "seccion" y conserva el resto de la URL (p. ej. fuente=tienda)
      const q = new URLSearchParams(location.search);
      q.set("seccion", this.value);
      history.pushState({}, "", "?" + q.toString());
      renderSeccion(this.value);
    });

    window.addEventListener("popstate", () => {
      renderSeccion(new URLSearchParams(location.search).get("seccion"));
    });
  }

  init();
})();
