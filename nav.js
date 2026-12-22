// nav.js — menú hamburguesa en celular
(function () {
  const btn = document.querySelector(".tw-burger");
  const panel = document.querySelector(".tw-nav-panel");
  const backdrop = document.querySelector(".tw-nav-backdrop");
  if (!btn || !panel) return;
  const close = panel.querySelector(".tw-nav-close");

  const abrir = () => { panel.classList.add("open"); if (backdrop) backdrop.classList.add("open"); };
  const cerrar = () => { panel.classList.remove("open"); if (backdrop) backdrop.classList.remove("open"); };

  btn.addEventListener("click", abrir);
  close.addEventListener("click", cerrar);
  if (backdrop) backdrop.addEventListener("click", cerrar);
  panel.querySelectorAll("a").forEach((a) => a.addEventListener("click", cerrar));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
})();

// Fondo del buscador: aparece con el panel y lo cierra al tocarlo
(function () {
  const panel = document.querySelector(".tw-search-panel");
  const backdrop = document.querySelector(".tw-search-backdrop");
  const close = document.querySelector(".tw-search-close");
  if (!panel || !backdrop || !close) return;
  const sync = () => backdrop.classList.toggle("open", panel.classList.contains("open"));
  new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ["class"] });
  backdrop.addEventListener("click", () => close.click());
})();
