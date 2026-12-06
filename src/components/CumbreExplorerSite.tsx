// ============================================================
// CumbreExplorerSite: contenido de la página /geo/cumbreexplorer.
// Línea EXPLORACIÓN & CAFÉ de CumbreGeo — CafinderCL es su primer
// producto (estado real: web v2.25.1 en línea en
// cafindercl.cumbregeo.cl). Componente de servidor (sin estado);
// estilos acotados a #ce-root con la misma paleta corporativa.
// Sin planes ni pagos por ahora: no se muestran botones de compra.
// ============================================================
import { CheckCircle2, Coffee } from "lucide-react";

const CSS = `
#ce-root{--verde:#14453d;--verde-osc:#0b2b26;--acento-n:#5a8f57;--acento:#e8a33d;--tierra:#b9a58c;--piedra:#f0ede6;--crema:#f6f4ef;--texto:#24312d;--gris:#6d7c76;--borde:#e3ded4;--blanco:#fff;--radio:16px;--sombra:0 8px 24px rgba(11,43,38,.10);color:var(--texto);background:var(--crema);line-height:1.6;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
#ce-root .contenedor{max-width:1100px;margin:0 auto;padding:0 24px}
#ce-root header{position:sticky;top:0;z-index:50;background:var(--blanco);border-bottom:1px solid var(--borde)}
#ce-root .header-inner{display:flex;align-items:center;justify-content:space-between;height:64px}
#ce-root .logo{display:flex;align-items:center;gap:10px;font-weight:800;color:var(--verde-osc);font-size:1.05rem;text-decoration:none}
#ce-root .logo svg{width:28px;height:28px}
#ce-root .volver{font-size:.85rem;font-weight:700;color:var(--verde);text-decoration:none}
#ce-root section{padding:60px 0}
#ce-root h2.seccion-titulo{font-size:1.7rem;color:var(--verde-osc);margin-bottom:.3rem}
#ce-root .seccion-kicker{display:inline-block;font-size:.75rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--acento-n);margin-bottom:.4rem}
#ce-root .seccion-sub{color:var(--gris);max-width:640px;margin-bottom:2rem}
#ce-root .hero{background:linear-gradient(160deg,var(--verde-osc) 0%,var(--verde) 74%);color:#fff;padding:80px 0}
#ce-root .hero h1{font-size:clamp(1.9rem,4vw,2.8rem);line-height:1.15;margin:0 0 1rem;max-width:700px}
#ce-root .hero p{color:#d5e6e1;font-size:1.02rem;max-width:600px;margin:0}
#ce-root .kicker{display:inline-block;font-size:.72rem;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#a9d6ab;border:1px solid rgba(169,214,171,.4);border-radius:999px;padding:6px 14px;margin-bottom:1.2rem}
#ce-root .btn{display:inline-block;border:none;border-radius:12px;padding:12px 22px;font-weight:700;text-decoration:none;transition:.2s;cursor:pointer;font:inherit}
#ce-root .btn-acento{background:var(--acento-n);color:#fff}
#ce-root .btn-acento:hover{filter:brightness(1.06)}
#ce-root .btn-secundario{background:transparent;border:2px solid var(--verde);color:var(--verde)}
#ce-root .btn-secundario:hover{background:var(--verde);color:#fff}
#ce-root .grid-2{display:grid;grid-template-columns:1fr 1fr;gap:20px}
#ce-root .tarjeta{background:var(--blanco);border:1px solid var(--borde);border-radius:var(--radio);padding:26px;box-shadow:var(--sombra)}
#ce-root .tarjeta h3{margin:0 0 .5rem;color:var(--verde-osc);font-size:1.05rem}
#ce-root .tarjeta p{margin:0;color:#42514b;font-size:.95rem}
#ce-root .producto{background:var(--blanco);border:1px solid var(--borde);border-radius:var(--radio);box-shadow:var(--sombra);overflow:hidden}
#ce-root .producto-head{display:flex;align-items:center;gap:14px;padding:18px 26px;background:var(--piedra)}
#ce-root .producto-head .icono{width:40px;height:40px;border-radius:12px;background:var(--acento);color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0}
#ce-root .producto-head h3{margin:0;font-size:1rem;color:var(--verde-osc);letter-spacing:.03em}
#ce-root .producto-cuerpo{display:grid;grid-template-columns:300px 1fr;gap:28px;padding:26px;align-items:center}
#ce-root .estado{display:inline-block;font-size:.72rem;font-weight:700;padding:4px 12px;border-radius:999px;margin-left:8px;vertical-align:middle;background:#f6ecdb;color:#8a6a2f;border:1px solid #ecd9b7}
#ce-root .estado.disponible{background:#e7f2e6;color:#2e5e2b;border:1px solid #cfe4cd}
#ce-root ul.dots{margin:14px 0 18px;padding:0;list-style:none;display:grid;gap:7px}
#ce-root ul.dots li{display:flex;gap:8px;align-items:flex-start;font-size:.92rem;color:#42514b}
#ce-root ul.dots li svg{flex-shrink:0;color:var(--acento-n);margin-top:2px}
#ce-root .nombre{font-size:1.5rem;font-weight:800;color:var(--verde-osc);margin:0}
#ce-root .cta-fila{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
#ce-root footer{background:var(--verde-osc);color:#9db8b1;text-align:center;padding:26px 0;font-size:.85rem}
#ce-root footer a{color:#c8d9d4;text-decoration:none}
#ce-root footer a:hover{color:#fff}
@media(max-width:800px){
  #ce-root .grid-2{grid-template-columns:1fr}
  #ce-root .producto-cuerpo{grid-template-columns:1fr}
  #ce-root section{padding:44px 0}
}
`;

// Mockup de la interfaz de CafinderCL (mismo del home, tamaño mayor).
function MockupCafinder() {
  return (
    <svg
      className="mockup"
      viewBox="0 0 360 240"
      role="img"
      aria-label="Mockup de la interfaz de CafinderCL, aplicación web de CumbreExplorer"
      style={{ display: "block", width: "100%", height: "auto" }}
    >
      {/* Chrome de navegador (CafinderCL es una PWA web) */}
      <rect width="360" height="240" rx="10" fill="#f0ede6" />
      <rect x="0" y="0" width="360" height="26" rx="10" fill="#e3ded4" />
      <rect x="0" y="16" width="360" height="10" fill="#e3ded4" />
      <circle cx="16" cy="13" r="3.5" fill="#e8a33d" />
      <circle cx="29" cy="13" r="3.5" fill="#b9a58c" />
      <path d="M44 9 l-5 4 5 4" stroke="#6d7c76" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M52 9 l5 4 -5 4" stroke="#c9c4ba" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="64" y="4" width="200" height="18" rx="9" fill="#fff" stroke="#d8d3c8" />
      <circle cx="76" cy="13" r="3" fill="#c98f2e" />
      <text x="84" y="16.5" fontSize="9" fill="#6d7c76">cafindercl.cumbregeo.cl</text>
      {/* Cabecera de la app: café oscuro + logo dorado + buscador */}
      <rect x="12" y="34" width="336" height="24" rx="8" fill="#2e1f16" />
      <circle cx="26" cy="46" r="6.5" fill="#c98f2e" />
      <path d="M23.5 49.5 v-5.5 a2.5 2.5 0 0 1 5 0 V49.5 M23.5 44 h5" stroke="#fff" strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <path d="M29 45.5 h2 a1.6 1.6 0 0 1 0 3.2 h-2" stroke="#fff" strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <text x="38" y="49.5" fontSize="11" fontWeight="800" fill="#f7f3ea">CafinderCL</text>
      <rect x="130" y="39" width="212" height="14" rx="7" fill="#f7f3ea" />
      <circle cx="139" cy="46" r="3" fill="none" stroke="#6d7c76" strokeWidth="1.2" />
      <path d="M141.5 48.5 l2.5 2.5" stroke="#6d7c76" strokeWidth="1.2" strokeLinecap="round" />
      <text x="148" y="49" fontSize="7.5" fill="#6d7c76">Buscar cafeterías…</text>
      {/* Mapa con calles y pines por ranking */}
      <rect x="12" y="66" width="214" height="126" rx="8" fill="#e9eee6" />
      <path d="M12 100 H226 M12 140 H226 M64 66 V192 M128 66 V192 M186 66 V192" stroke="#d6ded4" strokeWidth="2" />
      <path d="M12 120 H226" stroke="#e0e6da" strokeWidth="5" />
      <path d="M64 140 C90 128, 110 122, 128 112 S170 96, 186 92" stroke="#5a8f57" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.65" />
      {/* Pin ranking mundial: dorado con corona de 3 estrellas */}
      <path d="M110 88 c-5.5 0 -10 4.5 -10 10 0 7.5 10 17 10 17 s10 -9.5 10 -17 c0 -5.5 -4.5 -10 -10 -10z" fill="#c98f2e" stroke="#f7f3ea" strokeWidth="1.4" />
      <circle cx="110" cy="98" r="3" fill="#f7f3ea" />
      <path d="M106 80.5 l1.8 1.4 M110 79 l0 2.2 M114 80.5 l-1.8 1.4" stroke="#002b5c" strokeWidth="1.3" strokeLinecap="round" />
      {/* Pin ranking nacional: dorado con 1 estrella */}
      <path d="M158 108 c-5.5 0 -10 4.5 -10 10 0 7.5 10 17 10 17 s10 -9.5 10 -17 c0 -5.5 -4.5 -10 -10 -10z" fill="#c98f2e" stroke="#f7f3ea" strokeWidth="1.4" />
      <circle cx="158" cy="118" r="3" fill="#f7f3ea" />
      <path d="M158 100.5 l0.6 1.9 2 0 -1.6 1.3 0.6 2 -1.6 -1.2 -1.6 1.2 0.6 -2 -1.6 -1.3 2 0z" fill="#c8102e" />
      {/* Pin normal: café oscuro */}
      <path d="M84 132 c-5 0 -9 4 -9 9 0 6.8 9 15.5 9 15.5 s9 -8.7 9 -15.5 c0 -5 -4 -9 -9 -9z" fill="#2e1f16" stroke="#f7f3ea" strokeWidth="1.4" />
      <circle cx="84" cy="141" r="2.8" fill="#f7f3ea" />
      {/* Pin seleccionado: oliva con halo */}
      <circle cx="196" cy="160" r="8" fill="#6f7f62" opacity="0.25" />
      <path d="M196 150 c-5 0 -9 4 -9 9 0 6.8 9 15.5 9 15.5 s9 -8.7 9 -15.5 c0 -5 -4 -9 -9 -9z" fill="#6f7f62" stroke="#f7f3ea" strokeWidth="1.4" />
      <circle cx="196" cy="159" r="2.8" fill="#f7f3ea" />
      {/* Tarjeta de cafetería seleccionada */}
      <rect x="236" y="66" width="112" height="126" rx="8" fill="#fff" stroke="#e3ded4" />
      <rect x="236" y="66" width="112" height="34" rx="8" fill="#2e1f16" />
      <rect x="236" y="88" width="112" height="12" fill="#2e1f16" />
      <circle cx="252" cy="83" r="8" fill="#c98f2e" />
      <path d="M249.8 86.8 v-6 a2.8 2.8 0 0 1 5.6 0 V86.8 M249.8 80.8 h5.6" stroke="#fff" strokeWidth="1" fill="none" strokeLinecap="round" />
      <text x="266" y="80" fontSize="9.5" fontWeight="800" fill="#f7f3ea">Eco Mapu</text>
      <text x="266" y="90" fontSize="7" fill="#c8d9d4">Villarrica · Cafetería</text>
      <text x="244" y="114" fontSize="8" fontWeight="700" fill="#2e1f16">4.8</text>
      <path d="M254 110.5 l1 2 2.2 0.2 -1.7 1.5 0.5 2.2 -2 -1.2 -2 1.2 0.5 -2.2 -1.7 -1.5 2.2 -0.2z" fill="#c98f2e" />
      <path d="M266 110.5 l1 2 2.2 0.2 -1.7 1.5 0.5 2.2 -2 -1.2 -2 1.2 0.5 -2.2 -1.7 -1.5 2.2 -0.2z" fill="#c98f2e" />
      <path d="M278 110.5 l1 2 2.2 0.2 -1.7 1.5 0.5 2.2 -2 -1.2 -2 1.2 0.5 -2.2 -1.7 -1.5 2.2 -0.2z" fill="#c98f2e" />
      <rect x="296" y="105" width="44" height="12" rx="6" fill="#002b5c" />
      <text x="318" y="113.5" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#fff">Top mundial</text>
      <path d="M244 126 h96" stroke="#f0ede6" strokeWidth="1" />
      <circle cx="248" cy="137" r="2.5" fill="#2e5e2b" />
      <text x="254" y="140" fontSize="7.5" fill="#42514b">Abierto · hasta 20:00</text>
      <circle cx="248" cy="150" r="2.5" fill="#c98f2e" />
      <text x="254" y="153" fontSize="7.5" fill="#42514b">Sello n°4 de 8 en tu tarjeta</text>
      <rect x="244" y="162" width="96" height="22" rx="7" fill="#14453d" />
      <text x="292" y="176" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">Cómo llegar</text>
      {/* Barra inferior de navegación */}
      <rect x="12" y="200" width="336" height="26" rx="8" fill="#fff" stroke="#e3ded4" />
      <circle cx="60" cy="209" r="3.5" fill="#c98f2e" />
      <text x="60" y="221.5" textAnchor="middle" fontSize="7" fontWeight="700" fill="#2e1f16">Mapa</text>
      <circle cx="140" cy="209" r="3.5" fill="none" stroke="#6d7c76" strokeWidth="1.2" />
      <text x="140" y="221.5" textAnchor="middle" fontSize="7" fill="#6d7c76">Favoritos</text>
      <circle cx="220" cy="209" r="3.5" fill="none" stroke="#6d7c76" strokeWidth="1.2" />
      <text x="220" y="221.5" textAnchor="middle" fontSize="7" fill="#6d7c76">Rutas</text>
      <circle cx="300" cy="209" r="3.5" fill="none" stroke="#6d7c76" strokeWidth="1.2" />
      <text x="300" y="221.5" textAnchor="middle" fontSize="7" fill="#6d7c76">Perfil</text>
    </svg>
  );
}

// Alcance definido del producto CafinderCL: solo lo que la app
// ofrece hoy — nada inventado ni integraciones prometidas.
const ALCANCE_CAFINDER = [
  "Mapa interactivo para descubrir cafeterías de especialidad en Chile",
  "Fichas con reseñas, fotos y rankings verificados: Top Chile, Sudamérica y mundial",
  "Rutas cafeteras: arma tu recorrido con paradas numeradas",
  "Tarjeta de fidelización digital con sellos y canjes",
  "Amigos cafeteros: comparte tu ID cafetera y sigue su actividad",
  "PWA instalable: favoritos y rutas siempre a mano",
];

export default function CumbreExplorerSite() {
  return (
    <main id="ce-root" className="min-h-dvh w-full">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      <header>
        <div className="contenedor header-inner">
          <a className="logo" href="/geo">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M3 19L10 6l4 7 2-3 5 9H3z" fill="#14453d" />
              <circle cx="18" cy="5" r="2" fill="#e8a33d" />
            </svg>
            CUMBRE GEO
          </a>
          <a className="volver" href="/geo">← Volver al inicio</a>
        </div>
      </header>

      {/* Hero de la línea */}
      <div className="hero">
        <div className="contenedor">
          <span className="kicker">CumbreExplorer</span>
          <h1>Tu próxima cafetería, en el mapa.</h1>
          <p>
            CumbreExplorer es la línea de CumbreGeo para descubrir lugares. Su primer producto es CafinderCL: el mapa
            vivo de las cafeterías de especialidad de Chile, con reseñas, rankings verificados y rutas cafeteras.
          </p>
        </div>
      </div>

      {/* Presentación + propósito + filosofía */}
      <section id="linea">
        <div className="contenedor">
          <span className="seccion-kicker">La línea</span>
          <h2 className="seccion-titulo">Una línea para descubrir lugares</h2>
          <p className="seccion-sub">
            CumbreExplorer agrupa las aplicaciones de CumbreGeo dedicadas a explorar lo que hay cerca. Nace de una
            necesidad real: encontrar cafeterías de especialidad con información confiable, sin depender de listados
            desactualizados ni de plataformas que no distinguen el café de especialidad.
          </p>
          <div className="grid-2">
            <div className="tarjeta">
              <h3>Propósito</h3>
              <p>
                Hacer fácil descubrir y visitar: un mapa con fichas completas por cafetería, rankings que reflejan
                apariciones reales en listas y guías reconocidas, y herramientas para convertir el descubrimiento en
                recorrido: rutas cafeteras, fidelización y una comunidad de amigos cafeteros.
              </p>
            </div>
            <div className="tarjeta">
              <h3>Filosofía de desarrollo</h3>
              <p>
                La misma del estudio: información verificada en vez de relleno, productos funcionales que resuelven el
                ciclo completo (descubrir, visitar, volver) y desarrollo continuo con la comunidad cafetera, sin
                publicidad.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Productos: CafinderCL destacado */}
      <section id="cafinder" style={{ background: "var(--piedra)" }}>
        <div className="contenedor">
          <span className="seccion-kicker">Productos disponibles y futuros</span>
          <h2 className="seccion-titulo">El primer producto: CafinderCL</h2>
          <p className="seccion-sub">
            CafinderCL es el primer producto de CumbreExplorer y define el rumbo de la línea. La línea seguirá creciendo
            con nuevas formas de explorar; aquí se anunciarán cuando estén en camino.
          </p>
          <div className="producto">
            <div className="producto-head">
              <span className="icono">
                <Coffee style={{ width: 20, height: 20 }} aria-hidden />
              </span>
              <div>
                <h3>CumbreExplorer</h3>
              </div>
            </div>
            <div className="producto-cuerpo">
              <div style={{ border: "1px solid var(--borde)", borderRadius: 12, background: "var(--blanco)", padding: 10 }}>
                <MockupCafinder />
                <p style={{ margin: "8px 0 0", fontSize: ".78rem", color: "var(--gris)", textAlign: "center" }}>
                  Interfaz de CafinderCL 2.25.1 · en línea en cafindercl.cumbregeo.cl
                </p>
              </div>
              <div>
                <h4 className="nombre">
                  CafinderCL
                  <span className="estado disponible">Disponible · v2.25.1</span>
                </h4>
                <p style={{ color: "#42514b", fontSize: ".95rem", margin: "8px 0 0" }}>
                  Mapa y guía de cafeterías de especialidad de Chile: descubre, organiza tu recorrido y comparte
                  hallazgos.
                </p>
                <ul className="dots">
                  {ALCANCE_CAFINDER.map((c) => (
                    <li key={c}>
                      <CheckCircle2 style={{ width: 15, height: 15 }} aria-hidden /> {c}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section id="contacto-linea">
        <div className="contenedor" style={{ textAlign: "center" }}>
          <h2 className="seccion-titulo">¿Consulta sobre CumbreExplorer o CafinderCL?</h2>
          <p className="seccion-sub" style={{ margin: "0 auto 1.4rem" }}>
            Abre la aplicación y empieza a explorar, o usa el formulario de contacto del sitio: respondemos consultas
            comerciales y de soporte.
          </p>
          <div className="cta-fila">
            <a className="btn btn-acento" href="https://cafindercl.cumbregeo.cl" target="_blank" rel="noreferrer">
              Abrir CafinderCL
            </a>
            <a className="btn btn-secundario" href="/geo#contacto">Ir al formulario de contacto</a>
          </div>
        </div>
      </section>

      <footer>
        © {new Date().getFullYear()} CumbreGeo · Todos los derechos reservados ·{" "}
        <a href="/geo">cumbregeo.cl</a>
      </footer>
    </main>
  );
}
