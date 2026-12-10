import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const isElectron = typeof window !== 'undefined' && !!window.localNet;

const api = {
  async list() {
    if (isElectron) return window.localNet.list();
    const res = await fetch('/api/services');
    if (!res.ok) throw new Error(`Error ${res.status}`);
    return res.json();
  },
  async action(key, action) {
    if (isElectron) return window.localNet.action(key, action);
    const res = await fetch(`/api/services/${key}/${action}`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  },
  async bulk(action) {
    if (isElectron) return window.localNet.bulk(action);
    const res = await fetch(`/api/all/${action}`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  },
  async deploy() {
    if (!isElectron) throw new Error('Desplegar solo está disponible en la app de escritorio');
    return window.localNet.deploy();
  },
};

function statusMeta(svc) {
  if (svc.status === 'not-found') {
    return { dot: 'bg-slate-600', ring: 'ring-slate-700', label: 'No existe', text: 'text-slate-400' };
  }
  if (svc.status === 'restarting') {
    return { dot: 'bg-amber-400', ring: 'ring-amber-500/40', label: 'Reiniciando…', text: 'text-amber-300' };
  }
  if (svc.running) {
    if (svc.health === 'unhealthy') {
      return { dot: 'bg-red-500', ring: 'ring-red-500/40', label: 'En marcha · unhealthy', text: 'text-red-300' };
    }
    if (svc.health === 'starting') {
      return { dot: 'bg-amber-400', ring: 'ring-amber-500/40', label: 'En marcha · starting', text: 'text-amber-300' };
    }
    const suffix = svc.health === 'healthy' ? ' · healthy' : '';
    return { dot: 'bg-emerald-500', ring: 'ring-emerald-500/40', label: `En marcha${suffix}`, text: 'text-emerald-300' };
  }
  return { dot: 'bg-slate-500', ring: 'ring-slate-600/40', label: 'Detenido', text: 'text-slate-400' };
}

function webUrl(port) {
  if (!port) return null;
  if (isElectron) return `http://localhost${port === '80' ? '' : `:${port}`}`;
  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname}${port === '80' ? '' : `:${port}`}`;
}

function dbLabel(port) {
  if (!port) return null;
  return `localhost:${port}`;
}

function IconPlay({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function IconStop({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </svg>
  );
}

function IconRestart({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36" strokeLinecap="round" />
      <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconExternal({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <path d="M14 3h7v7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 3l-9 9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ActionButton({ onClick, disabled, variant, children }) {
  const styles = {
    start: 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 border-emerald-500/30',
    stop: 'bg-red-500/10 text-red-300 hover:bg-red-500/20 border-red-500/30',
    restart: 'bg-slate-500/10 text-slate-300 hover:bg-slate-500/20 border-slate-500/30',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]}`}
    >
      {children}
    </button>
  );
}

function ServiceCard({ svc, busy, onAction }) {
  const meta = statusMeta(svc);
  const url = webUrl(svc.webPort);
  const db = dbLabel(svc.dbPort);

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg shadow-black/20 backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-100">{svc.name}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{svc.description}</p>
        </div>
        <span className={`relative flex h-3 w-3 shrink-0`}>
          {svc.running && (
            <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${meta.dot}`}></span>
          )}
          <span className={`relative inline-flex h-3 w-3 rounded-full ring-4 ${meta.dot} ${meta.ring}`}></span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full bg-slate-800/80 px-2.5 py-0.5 font-medium ${meta.text}`}>{meta.label}</span>
        <span className="rounded-full bg-slate-800/80 px-2.5 py-0.5 font-mono text-slate-400">{svc.container}</span>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2.5 py-0.5 font-medium text-indigo-300 hover:bg-indigo-500/20"
          >
            Abrir <IconExternal className="h-3 w-3" />
          </a>
        )}
        {db && (
          <span className="ml-auto rounded-full bg-slate-800/80 px-2.5 py-0.5 font-mono text-slate-300">{db}</span>
        )}
      </div>

      <div className="mt-auto flex gap-2">
        <ActionButton
          variant="start"
          disabled={busy || svc.running || svc.status === 'not-found'}
          onClick={() => onAction(svc.key, 'start')}
        >
          <IconPlay className="h-3.5 w-3.5" /> Encender
        </ActionButton>
        <ActionButton
          variant="stop"
          disabled={busy || !svc.running}
          onClick={() => onAction(svc.key, 'stop')}
        >
          <IconStop className="h-3.5 w-3.5" /> Apagar
        </ActionButton>
        <ActionButton
          variant="restart"
          disabled={busy || !svc.running}
          onClick={() => onAction(svc.key, 'restart')}
        >
          <IconRestart className="h-3.5 w-3.5" /> Reiniciar
        </ActionButton>
      </div>
    </div>
  );
}

export default function App() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyKeys, setBusyKeys] = useState({});
  const [bulkBusy, setBulkBusy] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [deployOpen, setDeployOpen] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [deployLog, setDeployLog] = useState([]);
  const [deployError, setDeployError] = useState(null);
  const deployDismissed = useRef(false);
  const autoDeployTried = useRef(false);
  const logRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api.list();
      setServices(data.services || []);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 3000);
    return () => clearInterval(id);
  }, [refresh]);

  const runAction = useCallback(
    async (key, action) => {
      setBusyKeys((prev) => ({ ...prev, [key]: true }));
      try {
        await api.action(key, action);
        await refresh();
      } catch (err) {
        setError(err.message);
      } finally {
        setBusyKeys((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    },
    [refresh]
  );

  const runBulk = useCallback(
    async (action) => {
      setBulkBusy(action);
      try {
        await api.bulk(action);
        await refresh();
      } catch (err) {
        setError(err.message);
      } finally {
        setBulkBusy(null);
      }
    },
    [refresh]
  );

  const missing = useMemo(
    () => services.filter((s) => s.status === 'not-found'),
    [services]
  );

  useEffect(() => {
    if (!isElectron) return undefined;
    const off = window.localNet.onDeployOutput((data) => {
      const line = `${data.stream === 'stderr' ? '· ' : ''}${data.line}`;
      setDeployLog((prev) => [...prev.slice(-400), line]);
    });
    return off;
  }, []);

  useEffect(() => {
    if (!isElectron || loading) return;
    if (missing.length > 0 && !deployDismissed.current && !deploying) {
      setDeployOpen(true);
    }
  }, [loading, missing.length, deploying]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [deployLog]);

  const startDeploy = useCallback(async () => {
    deployDismissed.current = false;
    setDeployOpen(true);
    setDeploying(true);
    setDeployError(null);
    setDeployLog([]);
    try {
      await api.deploy();
      await refresh();
      localStorage.setItem('localnet:autodeploy', 'done');
      setDeployOpen(false);
    } catch (err) {
      setDeployError(err.message);
    } finally {
      setDeploying(false);
    }
  }, [refresh]);

  useEffect(() => {
    if (!isElectron || loading || autoDeployTried.current) return;
    if (missing.length === 0) return;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('localnet:autodeploy') === 'done') return;
    autoDeployTried.current = true;
    startDeploy();
  }, [isElectron, loading, missing.length, startDeploy]);

  const runningCount = useMemo(() => services.filter((s) => s.running).length, [services]);

  return (
    <div className="min-h-full bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900">
      <div className="mx-auto max-w-6xl px-5 py-10">
        <header className="mb-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <img
                src="./icon.png"
                alt="Local Net"
                className="h-10 w-10 rounded-xl object-cover ring-1 ring-indigo-500/30"
              />
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">Local Net</h1>
                <p className="text-sm text-slate-400">Enciende y apaga tus servicios desde el navegador</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2 text-sm">
              <span className="text-slate-400">En marcha: </span>
              <span className="font-semibold text-emerald-300">
                {runningCount}/{services.length}
              </span>
            </div>
            {isElectron && missing.length > 0 && (
              <button
                type="button"
                onClick={() => setDeployOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-300 transition hover:bg-amber-500/20"
              >
                Desplegar entorno
              </button>
            )}
            <button
              type="button"
              onClick={() => runBulk('start')}
              disabled={bulkBusy !== null}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
            >
              <IconPlay className="h-4 w-4" /> Encender todo
            </button>
            <button
              type="button"
              onClick={() => runBulk('stop')}
              disabled={bulkBusy !== null}
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-300 transition hover:bg-red-500/20 disabled:opacity-40"
            >
              <IconStop className="h-4 w-4" /> Apagar todo
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-52 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/40" />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((svc) => (
              <ServiceCard
                key={svc.key}
                svc={svc}
                busy={!!busyKeys[svc.key] || bulkBusy !== null}
                onAction={runAction}
              />
            ))}
          </div>
        )}

        <footer className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-slate-800 pt-5 text-xs text-slate-500 sm:flex-row sm:items-center">
          <span>
            Actualizado{' '}
            {lastUpdated ? lastUpdated.toLocaleTimeString('es-ES') : '—'} · refresco automático cada 3 s
          </span>
          <span>Solo uso local · root sin contraseña en las bases de datos</span>
        </footer>
      </div>

      {deployOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
                !
              </span>
              <h2 className="text-lg font-semibold text-white">Contenedores no encontrados</h2>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              {missing.length > 0
                ? `Faltan ${missing.length} de ${services.length} contenedores del stack. ¿Quieres desplegarlos en Docker ahora? Se construirá y levantará todo automáticamente y, si algún puerto está ocupado, se asignará otro libre.`
                : 'No se detectaron los contenedores del stack en Docker.'}
            </p>

            {missing.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {missing.map((s) => (
                  <li
                    key={s.key}
                    className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300"
                  >
                    {s.container}
                  </li>
                ))}
              </ul>
            )}

            {(deploying || deployLog.length > 0) && (
              <pre
                ref={logRef}
                className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-black/60 p-3 font-mono text-[11px] leading-relaxed text-slate-300"
              >
                {deployLog.length > 0 ? deployLog.join('\n') : 'Iniciando despliegue…'}
              </pre>
            )}

            {deployError && (
              <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {deployError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deploying}
                onClick={() => {
                  deployDismissed.current = true;
                  setDeployOpen(false);
                }}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-40"
              >
                Ahora no
              </button>
              <button
                type="button"
                disabled={deploying}
                onClick={startDeploy}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {deploying ? 'Desplegando…' : 'Desplegar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
