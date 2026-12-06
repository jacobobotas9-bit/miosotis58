// Secuencia de fotogramas que avanza con el scroll (intro + despiece) y viviendas clicables sobre ella.
// Los fotogramas los renderiza animacion_despiece.py; los contornos por fotograma vienen en generado/despiece_<formato>.json.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// incluir(vid): solo esas viviendas tienen botón, resalte y clic (Jacobo: solo las que tienen renders)
// alejar: al final del despiece el fotograma se aleja hasta ese tamaño y baja bajo la cabecera (`arriba`, px), para que se
// vea lo alto del edificio (Jacobo, 2026-12-05: «la parte de la azotea casi no se ve»). destacar(vid): color de un brillo
// suave y fijo al final (las zonas comunes, al aire libre, salen oscuras en los fotogramas de noche)
// automatico: en pantallas táctiles la animación no va con el dedo (Jacobo, 2026-12-06: «en el móvil queda peor y poco
// fluido»): la sección mide una pantalla, el primer gesto hacia abajo la reproduce entera sola en `duracion` segundos
// (el scroll queda parado mientras tanto) y después la página baja con normalidad. En escritorio, con el ratón, sigue el scroll.
export async function iniciarSecuencia({ seccion, info, base, colorDe, alPulsar, rotular, etiquetar, incluir = () => true, activarDesde = 0.86,
  alejar = 0.86, alejarDesde = 0.8, arriba = 64, destacar = () => null, colorLuz = () => null,
  automatico = matchMedia("(hover: none) and (pointer: coarse)").matches, duracion = 8 }) {
  const lienzo = seccion.querySelector(".lienzo");
  const resalte = seccion.querySelector(".resalte");
  const intro = seccion.querySelector(".intro");
  const leyenda = seccion.querySelector(".leyenda");
  const rotulo = seccion.querySelector(".rotulo-vivienda");
  // un botón por vivienda sobre el edificio despiezado (Jacobo, 2026-12-05: con los colores solos no basta)
  const capaBotones = document.createElement("div");
  capaBotones.className = "botones-vivienda";
  seccion.querySelector(".pegajoso").insertBefore(capaBotones, rotulo);
  const botones = {};
  const ctx = lienzo.getContext("2d");
  const ctr = resalte.getContext("2d");
  const N = info.fotogramas;
  const ruta = (n) => base + info.patron.replace("{n:04d}", String(n).padStart(4, "0"));
  const imgs = new Array(N + 1);

  // carga: el primero, luego uno de cada 10 (el scroll ya tiene algo que enseñar), luego el resto
  const cargar = (n) => {
    if (imgs[n]) return imgs[n].lista;
    const im = new Image();
    im.decoding = "async";
    im.lista = new Promise((ok) => { im.onload = () => { im.cargada = true; ok(im); }; im.onerror = () => ok(null); });
    im.src = ruta(n);
    imgs[n] = im;
    return im.lista;
  };
  await cargar(1);
  const orden = [];
  for (let n = 1; n <= N; n += 10) orden.push(n);
  orden.push(N);
  for (let n = 1; n <= N; n++) if (!orden.includes(n)) orden.push(n);
  (async () => { for (let i = 0; i < orden.length; i += 6) await Promise.all(orden.slice(i, i + 6).map(cargar)); })();

  const cercana = (n) => {
    for (let d = 0; d < N; d++) {
      for (const m of [n - d, n + d]) if (m >= 1 && m <= N && imgs[m] && imgs[m].cargada) return imgs[m];
    }
    return null;
  };

  // encaje tipo "cover": el fotograma llena la pantalla; se guarda la transformación para los clics
  let enc = { x: 0, y: 0, w: 1, h: 1 }, cubre = 1;
  const suave = (a, b, t) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
  // encaje del fotograma n: "cover" y, en el último tramo, más pequeño y con lo alto a la vista bajo la cabecera
  const encajar = (n) => {
    const W = lienzo.width, H = lienzo.height, dpr = W / (lienzo.clientWidth || 1);
    const s_ = suave(alejarDesde, 1, (n - 1) / (N - 1)), k = 1 - (1 - alejar) * s_;
    const w = info.ancho * cubre * k, h = info.alto * cubre * k, yc = (H - h) / 2;
    const meta = h <= H ? Math.min(arriba * dpr, H - h) : 0;
    return { w, h, x: (W - w) / 2, y: yc + (meta - yc) * s_, k };
  };
  const medir = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [lienzo, resalte]) {
      c.width = Math.round(c.clientWidth * dpr);
      c.height = Math.round(c.clientHeight * dpr);
    }
    cubre = Math.max(lienzo.width / info.ancho, lienzo.height / info.alto);
    enc = encajar(Math.round(actual));
    pintado = -1;
    if (typeof pintarResalte === "function") pintarResalte();
  };

  let actual = 1, objetivo = 1, pintado = -1, encima = null;
  const fondo = getComputedStyle(document.body).backgroundColor || "rgb(22, 19, 17)";
  const fondoTransparente = fondo.replace(/^rgba?\(([^,]+),([^,]+),([^,)]+).*$/, "rgba($1,$2,$3, 0)");
  const progreso = () => {
    if (automatico) return auto.p;
    const r = seccion.getBoundingClientRect();
    return clamp(-r.top / (r.height - window.innerHeight));
  };
  // reproducción automática (táctil): 0 = esperando el gesto, 1 = reproduciendo, 2 = terminada
  const auto = { estado: 0, p: 0, t: 0, y0: null };
  if (automatico) {
    seccion.style.height = "100vh"; seccion.style.height = "100svh";
    if (window.scrollY > seccion.offsetTop + 10) { auto.estado = 2; auto.p = 1; }    // se entra ya más abajo (recarga, enlace)
    const parar = (e) => { if (auto.estado === 1) e.preventDefault(); };
    const empezar = () => { if (auto.estado === 0) { auto.estado = 1; auto.t = performance.now(); window.scrollTo(0, seccion.offsetTop); } };
    window.addEventListener("touchstart", (e) => { auto.y0 = e.touches[0].clientY; }, { passive: true });
    window.addEventListener("touchmove", (e) => {
      if (auto.estado === 0 && auto.y0 !== null && auto.y0 - e.touches[0].clientY > 8 && window.scrollY <= seccion.offsetTop + 10) {
        e.preventDefault(); empezar();
      }
      parar(e);
    }, { passive: false });
    window.addEventListener("wheel", (e) => { if (auto.estado === 0 && e.deltaY > 0 && window.scrollY <= seccion.offsetTop + 10) { e.preventDefault(); empezar(); } parar(e); }, { passive: false });
    window.addEventListener("scroll", () => {            // por si el navegador ya movió la página antes del gesto
      if (auto.estado === 0 && window.scrollY > seccion.offsetTop + 10 && window.scrollY < seccion.offsetTop + window.innerHeight) empezar();
      if (auto.estado === 1) window.scrollTo(0, seccion.offsetTop);
    });
  }
  const avanzarAuto = (ahora) => {
    if (auto.estado !== 1) return;
    const dt = Math.min(0.1, (ahora - auto.t) / 1000); auto.t = ahora;
    const p = Math.min(1, auto.p + dt / duracion), n = Math.round(1 + p * (N - 1));
    if (imgs[n] && imgs[n].cargada) auto.p = p; else cargar(n);       // espera al fotograma: lento, pero sin saltos
    if (auto.p >= 1) auto.estado = 2;
  };

  const pintar = () => {
    const n = Math.round(actual);
    if (n === pintado) return;
    const im = cercana(n);
    if (!im) return;
    enc = encajar(n);
    if (enc.k < 0.999) {             // alejado: fondo de la página alrededor y bordes fundidos con él
      const W = lienzo.width, H = lienzo.height, f = Math.round(Math.min(enc.w, enc.h) * 0.07);
      ctx.fillStyle = fondo; ctx.fillRect(0, 0, W, H);
      ctx.drawImage(im, enc.x, enc.y, enc.w, enc.h);
      for (const [x0, y0, x1, y1] of [[enc.x, 0, enc.x + f, 0], [enc.x + enc.w, 0, enc.x + enc.w - f, 0],
        [0, enc.y, 0, enc.y + f], [0, enc.y + enc.h, 0, enc.y + enc.h - f]]) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, fondo); g.addColorStop(1, fondoTransparente);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    } else ctx.drawImage(im, enc.x, enc.y, enc.w, enc.h);
    pintado = im.cargada && im === imgs[n] ? n : -1;
    pintarResalte();
  };

  const contornosDe = (n) => {
    const cs = (info.contornos && info.contornos[String(n)]) || {};
    return Object.fromEntries(Object.entries(cs).filter(([vid]) => incluir(vid)));
  };
  const aPantalla = ([u, v]) => [enc.x + u * enc.w, enc.y + v * enc.h];

  // la vivienda bajo el ratón (o bajo su botón) se marca con su color; los contornos de todas a la vez se cruzan
  // entre plantas y ensucian, así que lo que separa las viviendas son los botones
  function pintarResalte() {
    ctr.clearRect(0, 0, resalte.width, resalte.height);
    const cs = contornosDe(Math.round(actual));
    const activa = actual >= activarDesde * N;
    const dpr = lienzo.width / (lienzo.clientWidth || 1);
    if (activa)                       // las zonas comunes con brillo fijo, para que se lean sin pasar el ratón
      for (const vid of Object.keys(cs)) {
        const luz = destacar(vid);
        if (!luz || vid === encima) continue;
        ctr.save(); ctr.beginPath();
        cs[vid].forEach((p, i) => { const [x, y] = aPantalla(p); i ? ctr.lineTo(x, y) : ctr.moveTo(x, y); });
        ctr.closePath(); ctr.shadowColor = luz; ctr.shadowBlur = 40 * dpr; ctr.fillStyle = luz; ctr.fill(); ctr.restore();
      }
    // luces de la web (info.luces: el agua del swim-spa), encendidas sobre el despiece
    const ls = (activa && info.luces && info.luces[String(Math.round(actual))]) || {};
    for (const [id, pl] of Object.entries(ls)) {
      const c = colorLuz(id);
      if (!c) continue;
      ctr.save(); ctr.beginPath();
      pl.forEach((p, i) => { const [x, y] = aPantalla(p); i ? ctr.lineTo(x, y) : ctr.moveTo(x, y); });
      ctr.closePath();
      // luz, no pegatina: más clara en el centro, apagándose hacia el borde, y un halo alrededor
      const [cx, cy] = aPantalla(centro(pl));
      const rad = Math.max(...pl.map((p) => { const [x, y] = aPantalla(p); return Math.hypot(x - cx, y - cy); }));
      const g = ctr.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, c.replace(/[\d.]+\)$/, "0.62)")); g.addColorStop(1, c.replace(/[\d.]+\)$/, "0.12)"));
      ctr.shadowColor = c; ctr.shadowBlur = 26 * dpr; ctr.fillStyle = g; ctr.fill(); ctr.restore();
    }
    const poly = encima && cs[encima];
    if (poly) {
      ctr.beginPath();
      poly.forEach((p, i) => { const [x, y] = aPantalla(p); i ? ctr.lineTo(x, y) : ctr.moveTo(x, y); });
      ctr.closePath();
      const c = colorDe(encima);
      ctr.fillStyle = c + "66"; ctr.fill();
      ctr.lineWidth = 3 * dpr; ctr.strokeStyle = c; ctr.stroke();
    }
    colocarBotones(cs, activa, dpr);
  }

  const centro = (poly) => {
    let a = 0, cx = 0, cy = 0;
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length], k = p[0] * q[1] - q[0] * p[1];
      a += k; cx += (p[0] + q[0]) * k; cy += (p[1] + q[1]) * k;
    });
    return a ? [cx / (3 * a), cy / (3 * a)] : poly[0];
  };
  function colocarBotones(cs, activa, dpr) {
    capaBotones.classList.toggle("visible", activa);
    for (const vid of Object.keys(cs)) {
      let b = botones[vid];
      if (!b) {
        const e = etiquetar ? etiquetar(vid) : { texto: vid };
        b = botones[vid] = document.createElement("button");
        b.type = "button";
        b.className = "boton-vivienda" + (e.destacada ? " destacada" : "");
        b.style.setProperty("--color", colorDe(vid));
        b.innerHTML = `<i></i>${e.texto}`;
        b.addEventListener("click", () => alPulsar(vid));
        b.addEventListener("pointerenter", () => { encima = vid; pintarResalte(); });
        b.addEventListener("pointerleave", () => { encima = null; pintarResalte(); });
        capaBotones.append(b);
      }
      // dentro del marco y por debajo de la cabecera, aunque el contorno toque el borde del fotograma; `bajar` (0-1)
      // lo acerca al borde de abajo de su contorno (la azotea: el rótulo, sobre el suelo y no en el cielo)
      const e = etiquetar ? etiquetar(vid) : {};
      let [x, y] = aPantalla(centro(cs[vid]));
      if (e.bajar) y += (Math.max(...cs[vid].map((p) => aPantalla(p)[1])) - y) * e.bajar;
      const cw = lienzo.clientWidth, ch = lienzo.clientHeight;
      x = clamp(x / dpr, 70, cw - 70); y = clamp(y / dpr, arriba + 24, ch - 110);
      b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      b.tabIndex = activa ? 0 : -1;
    }
  }

  const dentro = (p, poly) => {
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) d = !d;
    }
    return d;
  };
  const area = (poly) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

  const viviendaEn = (ev) => {
    if (actual < activarDesde * N) return null;
    const r = lienzo.getBoundingClientRect(), dpr = lienzo.width / r.width;
    const u = ((ev.clientX - r.left) * dpr - enc.x) / enc.w, v = ((ev.clientY - r.top) * dpr - enc.y) / enc.h;
    const cs = contornosDe(Math.round(actual));
    const dentroDe = Object.keys(cs).filter((k) => dentro([u, v], cs[k]));
    dentroDe.sort((a, b) => area(cs[a]) - area(cs[b]));   // la más pequeña: la que de verdad está bajo el dedo
    return dentroDe[0] || null;
  };

  resalte.addEventListener("pointermove", (ev) => {
    const v = viviendaEn(ev);
    if (v !== encima) {
      encima = v;
      resalte.style.cursor = v ? "pointer" : "";
      rotulo.hidden = !v;
      if (v) rotulo.innerHTML = rotular(v);
      pintarResalte();
    }
    if (v) { rotulo.style.left = ev.clientX + "px"; rotulo.style.top = ev.clientY + "px"; }
  });
  resalte.addEventListener("pointerleave", () => { encima = null; rotulo.hidden = true; pintarResalte(); });
  resalte.addEventListener("click", (ev) => { const v = viviendaEn(ev); if (v) alPulsar(v); });

  const bucle = (ahora) => {
    if (automatico) avanzarAuto(ahora || performance.now());
    const p = progreso();
    objetivo = 1 + p * (N - 1);
    actual += (objetivo - actual) * 0.18;               // suave: el fotograma alcanza al scroll sin saltos
    if (Math.abs(objetivo - actual) < 0.05) actual = objetivo;
    intro.style.opacity = String(clamp(1 - p / 0.06));
    intro.style.transform = `translateY(${-p * 60}px)`;
    intro.style.visibility = p > 0.06 ? "hidden" : "visible";     // los botones de la portada no se pulsan ocultos
    const activa = actual >= activarDesde * N;
    leyenda.hidden = !activa;
    if (activa !== seccion.classList.contains("activa")) { seccion.classList.toggle("activa", activa); pintarResalte(); }
    if (!activa && encima) { encima = null; rotulo.hidden = true; }
    pintar();
    requestAnimationFrame(bucle);
  };
  window.addEventListener("resize", medir);
  medir();
  requestAnimationFrame(bucle);
}
