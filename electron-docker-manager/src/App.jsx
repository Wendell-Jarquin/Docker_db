import { useCallback, useEffect, useRef, useState } from 'react'

const api = window.localnet

const SERVICE_META = {
  nginx: {
    title: 'Nginx',
    desc: 'Entrada principal. Hace proxy hacia Apache.',
    web: true,
  },
  apache: {
    title: 'Apache + PHP 8.3',
    desc: 'Ejecuta los proyectos de la carpeta local.',
    web: true,
  },
  mysql: { title: 'MySQL 8', desc: 'Base de datos relacional.', web: false },
  mariadb: {
    title: 'MariaDB 11.4',
    desc: 'Alternativa libre a MySQL.',
    web: false,
  },
  phpmyadmin: {
    title: 'phpMyAdmin',
    desc: 'Administrador web de MySQL.',
    web: true,
  },
  adminer: {
    title: 'Adminer',
    desc: 'Administrador de MySQL y MariaDB.',
    web: true,
  },
  dashboard: {
    title: 'Dashboard',
    desc: 'Panel interno del stack.',
    web: true,
  },
}

const SERVICE_ORDER = [
  'nginx',
  'apache',
  'mysql',
  'mariadb',
  'phpmyadmin',
  'adminer',
  'dashboard',
]

function serviceMeta(key) {
  return SERVICE_META[key] || { title: key, desc: '', web: false }
}

export default function App() {
  const [status, setStatus] = useState('loading') // loading | deployed | not-deployed | no-engine
  const [engine, setEngine] = useState(null)
  const [containers, setContainers] = useState([])
  const [showDeploy, setShowDeploy] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [countdown, setCountdown] = useState(5)
  const [autoTried, setAutoTried] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [deployLog, setDeployLog] = useState('')
  const [deployError, setDeployError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [info, setInfo] = useState(null)
  const [logs, setLogs] = useState(null)
  const deployingRef = useRef(false)
  const noticeTimer = useRef(null)
  const logRef = useRef(null)

  const flash = useCallback((msg) => {
    setNotice(msg)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 3500)
  }, [])

  const refresh = useCallback(async () => {
    if (!api) return
    const res = await api.status()
    if (!res.ok) {
      setStatus('no-engine')
      setEngine({ error: res.error })
      setError(
        'No se pudo conectar con Docker. Asegúrate de que Docker Desktop esté en ejecución.'
      )
      return
    }
    setEngine({ version: res.version })
    setError('')
    const sorted = [...res.containers].sort((a, b) => {
      const ia = SERVICE_ORDER.indexOf(a.service)
      const ib = SERVICE_ORDER.indexOf(b.service)
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    })
    setContainers(sorted)
    if (res.deployed) {
      setStatus('deployed')
      setShowDeploy(false)
      setDismissed(false)
      setAutoTried(false)
    } else {
      setStatus('not-deployed')
      setDismissed((d) => {
        if (!d) setShowDeploy(true)
        return d
      })
    }
  }, [])

  useEffect(() => {
    if (!api) return
    const off = api.onDeployLog((text) => {
      setDeployLog((prev) => (prev + text).slice(-20000))
    })
    refresh()
    return off
  }, [refresh])

  // Autoscroll del log
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [deployLog])

  // Cuenta atrás para el auto-despliegue
  useEffect(() => {
    if (!showDeploy || deploying || autoTried) return
    setCountdown(5)
    const id = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(id)
          return 0
        }
        return c - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [showDeploy, deploying, autoTried])

  const deploy = useCallback(async () => {
    if (!api || deployingRef.current) return
    deployingRef.current = true
    setAutoTried(true)
    setDeploying(true)
    setDeployError('')
    setDeployLog('')
    const res = await api.deploy()
    deployingRef.current = false
    setDeploying(false)
    if (res.ok) {
      setShowDeploy(false)
      setDismissed(false)
      flash('local_net desplegado correctamente')
      await refresh()
    } else {
      setDeployError(
        res.output?.trim() || res.error || 'El despliegue falló. Revisa el log.'
      )
    }
  }, [flash, refresh])

  useEffect(() => {
    if (
      showDeploy &&
      countdown === 0 &&
      !deploying &&
      !autoTried &&
      status === 'not-deployed'
    ) {
      deploy()
    }
  }, [countdown, showDeploy, deploying, autoTried, status, deploy])

  async function runAction(action, container) {
    if (!api || busy) return
    setBusy(true)
    setError('')
    const res = await api[action](container.id)
    setBusy(false)
    if (res.ok) {
      const labels = {
        start: 'iniciado',
        stop: 'detenido',
        restart: 'reiniciado',
        remove: 'eliminado',
      }
      flash(`${displayName(container)} ${labels[action] || 'actualizado'}`)
      await refresh()
    } else {
      setError(res.error)
    }
  }

  async function handleOpen(container) {
    if (!api) return
    const res = await api.open(container.id)
    if (!res.ok) setError(res.error)
    else flash(`Abriendo ${res.url}`)
  }

  async function handleInfo(container) {
    if (!api) return
    const res = await api.info(container.id)
    if (res.ok) setInfo({ container, info: res.info })
    else setError(res.error)
  }

  async function handleLogs(container) {
    if (!api) return
    const res = await api.logs(container.id)
    if (res.ok) setLogs({ name: displayName(container), text: res.logs })
    else setError(res.error)
  }

  async function handleDown() {
    if (!api) return
    if (!window.confirm('¿Detener todo el stack local_net? Se conservan los datos.')) return
    setBusy(true)
    const res = await api.down()
    setBusy(false)
    if (res.ok) {
      flash('Stack local_net detenido')
      setDismissed(true)
      setShowDeploy(false)
      await refresh()
    } else {
      setError(res.output || 'No se pudo detener el stack')
    }
  }

  function openDeployModal() {
    setDismissed(false)
    setAutoTried(false)
    setDeployError('')
    setShowDeploy(true)
  }

  function cancelDeploy() {
    setShowDeploy(false)
    setDismissed(true)
  }

  if (!api) {
    return (
      <div className="container">
        <h1>🐳 Local Net · Docker</h1>
        <div className="alert error">
          Ejecuta la app dentro de Electron (<code>./run.sh</code>). En el navegador no
          puede acceder al CLI de Docker.
        </div>
      </div>
    )
  }

  const running = containers.filter((c) => c.state === 'running').length
  const expected = Math.max(running, SERVICE_ORDER.length)

  return (
    <div className="container">
      <header className="topbar">
        <div className="brand">
          <img className="brand-icon" src="/icon.png" alt="Local Net" />
          <div className="brand-text">
            <h1>🐳 Local Net</h1>
            <span className="subtitle">Docker Desktop Manager</span>
          </div>
        </div>
        <div className="topbar-right">
          <span className={`engine ${engine?.error ? 'offline' : status === 'loading' ? '' : 'online'}`}>
            <span className="dot" />
            {engine?.error
              ? 'Docker desconectado'
              : engine?.version
                ? `Docker ${engine.version}`
                : 'Conectando…'}
          </span>
          <button className="btn-ghost" onClick={refresh} disabled={busy || deploying}>
            ⟳ Actualizar
          </button>
          {status === 'deployed' && (
            <button className="btn-remove" onClick={handleDown} disabled={busy}>
              Detener stack
            </button>
          )}
        </div>
      </header>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      {status === 'not-deployed' && !showDeploy && (
        <div className="banner">
          <div>
            <strong>local_net no está desplegado.</strong>
            <p>Despliega el stack para empezar a administrar sus servicios.</p>
          </div>
          <button className="btn-add" onClick={openDeployModal}>
            Desplegar
          </button>
        </div>
      )}

      {status === 'deployed' && (
        <div className="summary">
          <span>
            <strong>{running}</strong> contenedores en ejecución
          </span>
          <span className="muted">de {containers.length} del stack</span>
        </div>
      )}

      {status === 'deployed' && (
        <section className="grid">
          {containers.map((c) => {
            const meta = serviceMeta(c.service)
            const isRunning = c.state === 'running'
            const healthy = /healthy/i.test(c.status)
            return (
              <article key={c.id} className={`card ${isRunning ? 'on' : 'off'}`}>
                <div className="card-head">
                  <div>
                    <h3>{meta.title}</h3>
                    <span className="card-service">{c.service || 'servicio'}</span>
                  </div>
                  <span className={`pill ${isRunning ? 'on' : 'off'}`}>
                    <span className="dot" />
                    {isRunning ? (healthy ? 'Saludable' : 'Activo') : 'Detenido'}
                  </span>
                </div>

                <p className="card-desc">{meta.desc}</p>

                <div className="card-ports">
                  {c.ports.length === 0 && <span className="muted">Sin puertos publicados</span>}
                  {c.ports.map((p) => (
                    <code key={`${p.host}-${p.container}`}>
                      localhost:{p.host} → {p.container}/{p.proto}
                    </code>
                  ))}
                </div>

                <p className="card-status">{c.status}</p>

                <div className="card-actions">
                  {meta.web && isRunning && (
                    <button className="btn-ok" onClick={() => handleOpen(c)}>
                      Abrir
                    </button>
                  )}
                  <button className="btn-ghost" onClick={() => handleInfo(c)} disabled={busy}>
                    Info
                  </button>
                  <button className="btn-ghost" onClick={() => handleLogs(c)} disabled={busy}>
                    Logs
                  </button>
                  {isRunning ? (
                    <button
                      className="btn-warn"
                      onClick={() => runAction('stop', c)}
                      disabled={busy}
                    >
                      Detener
                    </button>
                  ) : (
                    <button
                      className="btn-ok"
                      onClick={() => runAction('start', c)}
                      disabled={busy}
                    >
                      Iniciar
                    </button>
                  )}
                  <button
                    className="btn-ghost"
                    onClick={() => runAction('restart', c)}
                    disabled={busy}
                  >
                    Reiniciar
                  </button>
                </div>
              </article>
            )
          })}
        </section>
      )}

      {/* -------- Modal de despliegue -------- */}
      {showDeploy && (
        <div className="modal-backdrop">
          <div className="modal deploy-modal">
            <div className="modal-head">
              <h3>🚀 Desplegar local_net</h3>
              {!deploying && (
                <button className="btn-ghost" onClick={cancelDeploy}>
                  ✕
                </button>
              )}
            </div>
            <div className="modal-body">
              {!deploying && !deployLog && (
                <>
                  <p>
                    No se han detectado contenedores <strong>local_net</strong> en
                    ejecución. La app puede desplegar el stack completo (nginx, Apache/PHP,
                    MySQL, MariaDB, phpMyAdmin, Adminer y dashboard).
                  </p>
                  <p className="countdown">
                    Se desplegará automáticamente en <strong>{countdown}s</strong>…
                  </p>
                </>
              )}

              {deploying && (
                <p className="deploying-line">
                  <span className="spinner" /> Desplegando local_net… (la primera vez puede
                  tardar varios minutos)
                </p>
              )}

              {(deploying || deployLog) && (
                <pre className="logs" ref={logRef}>
                  {deployLog || 'Iniciando…'}
                </pre>
              )}

              {deployError && <div className="alert error">{deployError}</div>}
            </div>
            <div className="modal-foot">
              {!deploying && (
                <>
                  <button className="btn-ghost" onClick={cancelDeploy}>
                    Cancelar
                  </button>
                  <button className="btn-add" onClick={deploy}>
                    Desplegar ahora
                  </button>
                </>
              )}
              {deploying && (
                <button className="btn-ghost" disabled>
                  Desplegando…
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* -------- Modal de información -------- */}
      {info && (
        <InfoModal
          data={info.info}
          container={info.container}
          busy={busy}
          onClose={() => setInfo(null)}
          onRemove={async () => {
            setInfo(null)
            await runAction('remove', info.container)
          }}
        />
      )}

      {/* -------- Modal de logs -------- */}
      {logs && (
        <div className="modal-backdrop" onClick={() => setLogs(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Logs · {logs.name}</h3>
              <button className="btn-ghost" onClick={() => setLogs(null)}>
                ✕
              </button>
            </div>
            <pre className="logs tall">{logs.text}</pre>
          </div>
        </div>
      )}
    </div>
  )
}

function displayName(container) {
  const meta = serviceMeta(container.service)
  return meta.title || container.name
}

function InfoModal({ data, container, busy, onClose, onRemove }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal info-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>ℹ️ {serviceMeta(container.service).title} · información</h3>
          <button className="btn-ghost" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <dl className="info-grid">
            <dt>Contenedor</dt>
            <dd>{data.name}</dd>
            <dt>ID</dt>
            <dd>
              <code>{data.id}</code>
            </dd>
            <dt>Imagen</dt>
            <dd>{data.image}</dd>
            <dt>Estado</dt>
            <dd>
              {data.state}
              {data.health ? ` · ${data.health}` : ''}
            </dd>
            <dt>Reinicio</dt>
            <dd>{data.restart}</dd>
            <dt>Iniciado</dt>
            <dd>{formatDate(data.startedAt)}</dd>
          </dl>

          <h4>Puertos</h4>
          {data.ports.length === 0 ? (
            <p className="muted">Sin puertos publicados</p>
          ) : (
            <ul className="chips">
              {data.ports.map((p) => (
                <li key={`${p.container}-${p.proto}`}>
                  <code>
                    {p.ip || '0.0.0.0'}:{p.host} → {p.container}/{p.proto}
                  </code>
                </li>
              ))}
            </ul>
          )}

          <h4>Redes</h4>
          {data.networks.length === 0 ? (
            <p className="muted">Sin red</p>
          ) : (
            <ul className="chips">
              {data.networks.map((n) => (
                <li key={n.name}>
                  <code>
                    {n.name} · {n.ip || '—'}
                  </code>
                </li>
              ))}
            </ul>
          )}

          <h4>Montajes</h4>
          {data.mounts.length === 0 ? (
            <p className="muted">Sin montajes</p>
          ) : (
            <ul className="mounts">
              {data.mounts.map((m) => (
                <li key={m.dest}>
                  <code>{m.source}</code> → <code>{m.dest}</code>{' '}
                  <span className="muted">{m.rw ? 'rw' : 'ro'}</span>
                </li>
              ))}
            </ul>
          )}

          <h4>Variables de entorno</h4>
          {data.env.length === 0 ? (
            <p className="muted">Sin variables relevantes</p>
          ) : (
            <pre className="logs env">{data.env.join('\n')}</pre>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>
            Cerrar
          </button>
          <button className="btn-remove" onClick={onRemove} disabled={busy}>
            Eliminar contenedor
          </button>
        </div>
      </div>
    </div>
  )
}

function formatDate(iso) {
  if (!iso || iso.startsWith('0001-')) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}
