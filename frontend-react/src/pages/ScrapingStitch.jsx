import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const CLAVE_TOKEN = 'pp-scraper-token';

const CHIPS = [
  { icon: 'smart_toy', label: 'Recolector real', texto: 'Ejecuta scripts/run_collector.py en el servidor' },
  { icon: 'terminal', label: 'Logs en vivo', texto: 'Cada línea del proceso, tal cual sale' },
  { icon: 'table_chart', label: 'Resultados', texto: 'Ofertas nuevas con su URL de origen' },
];

function Chip({ icon, label, texto }) {
  return (
    <div className="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-surface border border-black/10">
      <span className="material-symbols-outlined text-primary text-lg mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="font-headline-s text-body-s font-bold text-ink">{label}</p>
        <p className="font-body-s text-body-s text-ink-secondary-light leading-snug">{texto}</p>
      </div>
    </div>
  );
}

function ChipEstado({ estado }) {
  const map = {
    published: ['bg-primary-container text-on-primary-container', 'publicada'],
    pending: ['bg-accent-container-light text-on-accent-container', 'pendiente'],
    repetida: ['bg-surface-container text-ink-secondary-light', 'repetida (dedupe)'],
  };
  const [cls, txt] = map[estado] || map.published;
  return (
    <span className={`px-2.5 py-0.5 rounded-full font-body-s text-body-s font-bold shrink-0 ${cls}`}>
      {txt}
    </span>
  );
}

export default function ScrapingStitch() {
  const [query, setQuery] = useState('practicante piura');
  const [limit, setLimit] = useState(8);
  const [token, setToken] = useState(localStorage.getItem(CLAVE_TOKEN) || '');
  const [job, setJob] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [habilitado, setHabilitado] = useState(true);
  const logRef = useRef(null);

  const desplazar = useCallback(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, []);

  useEffect(desplazar, [desplazar, job?.lines?.length]);

  // Sondeo: mientras el trabajo no termine, pedimos su estado cada 600 ms.
  useEffect(() => {
    if (!job || job.done) return undefined;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/scraping/jobs/${job.id}`);
        if (!r.ok) return;
        const data = await r.json();
        setJob(data);
        if (data.done) setCargando(false);
      } catch { /* reintenta en el próximo tick */ }
    }, 600);
    return () => clearInterval(t);
  }, [job?.id, job?.done]);

  useEffect(() => {
    // Bootstrap del token: si llega en una cookie efímera (solo en demo local),
    // se copia a localStorage y la cookie se borra en el mismo render.
    if (!localStorage.getItem(CLAVE_TOKEN)) {
      const m = document.cookie.match(/(?:^|; )pp-tk=([^;]+)/);
      if (m) {
        localStorage.setItem(CLAVE_TOKEN, decodeURIComponent(m[1]));
        document.cookie = 'pp-tk=; Max-Age=0; path=/; secure';
      }
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    // Un enlace ?job=<id> retoma un trabajo ya lanzado (útil para compartir).
    const fromUrl = new URLSearchParams(window.location.search).get("job");
    fetch('/scraping/status')
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return;
        if (typeof d.habilitado === 'boolean') setHabilitado(d.habilitado);
        if (fromUrl) {
          setJob({ id: fromUrl, lines: [], done: false, results: [] });
          setCargando(true);
        } else if (d.ultimo?.done) {
          setJob(d.ultimo);
        }
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);

  const ejecutar = async () => {
    setError('');
    if (!token) {
      setError('Pega el token de scraping (se guarda solo en este navegador).');
      return;
    }
    localStorage.setItem(CLAVE_TOKEN, token);
    setCargando(true);
    try {
      const r = await fetch('/scraping/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-scraper-token': token },
        body: JSON.stringify({ query, limit }),
      });
      const data = await r.json();
      if (!r.ok) { setError(data.detail || JSON.stringify(data)); setCargando(false); return; }
      setJob({ id: data.job_id, query: data.query, lines: [], done: false, results: [] });
    } catch (e) {
      setError(String(e));
      setCargando(false);
    }
  };

  const resultados = job?.results || [];
  const publicadas = resultados.filter((x) => x.estado === 'published').length;
  const nuevas = resultados.filter((x) => x.nueva).length;
  const repetidas = resultados.length - nuevas;

  return (
    <div className="stitch-root" style={{ background: '#FAF9F4', minHeight: '100vh' }}>
      <header className="sticky top-0 z-30 px-4 sm:px-8 py-4 border-b border-black/10 bg-bg/95 backdrop-blur-sm flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5">
          <span className="material-symbols-outlined text-primary text-xl">smart_toy</span>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-base sm:text-lg text-ink truncate">Panel de scraping</h1>
            <p className="font-body-s text-body-s text-ink-secondary-light truncate">PrácticaPE · demostración del recolector</p>
          </div>
        </div>
        <Link to="/" className="font-body-m text-body-m font-bold text-primary hover:text-violet shrink-0">
          ← Volver
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-6 flex flex-col gap-5">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {CHIPS.map((c) => <Chip key={c.label} {...c} />)}
        </section>

        <section className="rounded-3xl bg-surface border border-black/10 p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-xl">rocket_launch</span>
            <h2 className="font-headline-m text-title-m font-bold text-ink">Ejecutar scraping en vivo</h2>
          </div>

          {!habilitado && (
            <p className="font-body-m text-body-m text-error">
              El panel no está habilitado en este despliegue: falta la variable SCRAPER_TOKEN en el
              servicio.
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <label className="md:col-span-5 flex flex-col gap-1.5">
              <span className="font-label text-label uppercase text-ink-secondary-light font-bold text-[10px]">Búsqueda</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-11 px-3.5 rounded-xl bg-bg border border-black/10 font-body-m text-body-m text-ink outline-none focus:border-primary"
              />
            </label>
            <label className="md:col-span-2 flex flex-col gap-1.5">
              <span className="font-label text-label uppercase text-ink-secondary-light font-bold text-[10px]">Límite</span>
              <input
                type="number" min={1} max={25} value={limit}
                onChange={(e) => setLimit(Number(e.target.value) || 8)}
                className="h-11 px-3.5 rounded-xl bg-bg border border-black/10 font-body-m text-body-m text-ink outline-none focus:border-primary"
              />
            </label>
            <label className="md:col-span-5 flex flex-col gap-1.5">
              <span className="font-label text-label uppercase text-ink-secondary-light font-bold text-[10px]">Token</span>
              <input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="SCRAPER_TOKEN"
                className="h-11 px-3.5 rounded-xl bg-bg border border-black/10 font-body-m text-body-m text-ink outline-none focus:border-primary"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={ejecutar}
              disabled={cargando || !habilitado}
              className="flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-primary text-on-primary font-display font-bold text-sm shadow-md hover:bg-violet transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-lg">{cargando ? 'progress_activity' : 'bolt'}</span>
              {cargando ? 'Raspar…' : 'Ejecutar scraping'}
            </button>
            {error && <p className="font-body-s text-body-s text-error font-semibold">{error}</p>}
          </div>
        </section>

        <section className="rounded-3xl bg-surface border border-black/10 p-5 sm:p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">terminal</span>
              <h2 className="font-headline-m text-title-m font-bold text-ink">Logs del recolector</h2>
            </div>
            <span className="font-label text-label uppercase text-ink-secondary-light font-bold text-[10px]">
              {job ? (job.done ? `Terminó en ${job.elapsed}s` : `en curso… ${query}`) : 'sin ejecución todavía'}
            </span>
          </div>
          <pre
            ref={logRef}
            className="rounded-2xl p-4 overflow-auto text-[12.5px] leading-relaxed font-mono text-[#D7F0E6]"
            style={{ background: '#0E1B17', maxHeight: 320, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
          >
            {job?.lines?.length
              ? job.lines.join('\n')
              : ('$ Esperando… pulsa "Ejecutar scraping" y las líneas del proceso real aparecerán aquí.')}
          </pre>
        </section>

        {job?.done && job?.ok && resultados.length === 0 && (
          <section className="rounded-3xl bg-surface border border-black/10 p-5 sm:p-6 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">fact_check</span>
              <h2 className="font-headline-m text-title-m font-bold text-ink">Sin resultados en esta corrida</h2>
            </div>
            <p className="font-body-m text-body-m text-ink-secondary-light">
              El recolector terminó bien pero las fuentes no devolvieron avisos para esa búsqueda.
              Prueba con otra: "practicante piura", "medio tiempo piura", "atención al cliente
              piura"…
            </p>
          </section>
        )}

        {resultados.length > 0 && (
          <section className="rounded-3xl bg-surface border border-black/10 p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-xl">table_chart</span>
                <h2 className="font-headline-m text-title-m font-bold text-ink">
                  Ofertas nuevas ({resultados.length})
                </h2>
              </div>
              <div className="flex items-center gap-2 font-body-s text-body-s font-bold">
                <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container">
                  {nuevas} nuevas
                </span>
                {repetidas > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-ink-secondary-light">
                    {repetidas} repetidas
                  </span>
                )}
                {publicadas > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container">
                    {publicadas} publicadas
                  </span>
                )}
              </div>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {resultados.map((o) => (
                <li
                  key={o.id}
                  className="rounded-2xl border border-black/10 bg-bg p-4 flex flex-col gap-2 min-w-0 overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-headline-s text-body-m font-bold text-ink leading-snug">{o.titulo}</p>
                    <ChipEstado estado={o.estado} />
                  </div>
                  <p className="font-body-s text-body-s text-ink-secondary-light">
                    {[o.empresa, o.distrito, o.fecha].filter(Boolean).join(' · ')}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body-s text-body-s">
                    <span className="flex items-center gap-1 text-ink">
                      <span className="material-symbols-outlined text-base text-primary">work</span>
                      {o.modalidad || '—'}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-base text-primary">payments</span>
                      {o.salary
                        ? <span className="font-bold text-ink">{o.salary}</span>
                        : <span className="text-ink-secondary-light">sueldo no publicado</span>}
                    </span>
                    {!o.nueva && (
                      <span className="flex items-center gap-1 text-ink-secondary-light">
                        <span className="material-symbols-outlined text-base">history</span>
                        repetida
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-primary text-base shrink-0">link</span>
                    <a
                      href={o.source_url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="font-body-s text-body-s font-bold text-primary hover:text-violet truncate"
                    >
                      {o.fuente} — ver anuncio original
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
