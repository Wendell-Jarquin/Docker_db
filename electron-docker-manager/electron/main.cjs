const { app, BrowserWindow, ipcMain, shell, nativeImage } = require('electron')
const { execFile, execFileSync, spawn } = require('node:child_process')
const { promisify } = require('node:util')
const path = require('node:path')
const fs = require('node:fs')
const net = require('node:net')

const execFileAsync = promisify(execFile)

const isDev = !app.isPackaged
app.setName('Local Net')
const PROJECT = 'local_net'
const LOCALNET_DIR = path.join(__dirname, '..', 'localnet')
const COMPOSE_FILE = path.join(LOCALNET_DIR, 'docker-compose.yml')
const ENV_FILE = path.join(LOCALNET_DIR, '.env')
const ENV_RUNTIME = path.join(LOCALNET_DIR, '.env.runtime')
const ICON_PATH = path.join(__dirname, '..', 'icon.png')

/** Variables de puerto del compose y su valor por defecto si no están en .env */
const PORT_VARS = {
  HTTP_PORT: 80,
  APACHE_PORT: 8080,
  MYSQL_PORT: 3306,
  MARIADB_PORT: 3307,
  PHPMYADMIN_PORT: 8081,
  ADMINER_PORT: 8084,
  DASHBOARD_PORT: 8090,
}

let mainWindow = null

async function docker(args, opts = {}) {
  const { stdout } = await execFileAsync('docker', args, {
    maxBuffer: 10 * 1024 * 1024,
    ...opts,
  })
  return stdout.trim()
}

function parsePorts(raw) {
  const out = []
  const seen = new Set()
  const re = /(?:[\d.]+|\[::\]):(\d+)->(\d+)\/(tcp|udp)/g
  let m
  while ((m = re.exec(raw || ''))) {
    const key = `${m[1]}-${m[2]}`
    if (!seen.has(key)) {
      seen.add(key)
      out.push({ host: Number(m[1]), container: Number(m[2]), proto: m[3] })
    }
  }
  return out
}

async function listContainers() {
  const raw = await docker([
    'ps',
    '-a',
    '--filter',
    `label=com.docker.compose.project=${PROJECT}`,
    '--format',
    '{{.ID}}|{{.Names}}|{{.Image}}|{{.State}}|{{.Status}}|{{.Ports}}|{{.Label "com.docker.compose.service"}}',
  ])
  if (!raw) return []
  return raw.split('\n').filter(Boolean).map((line) => {
    const [id, name, image, state, status, ports, service] = line.split('|')
    return {
      id,
      name,
      image,
      state,
      status,
      service: service || '',
      ports: parsePorts(ports),
    }
  })
}

function parseEnv(text) {
  const obj = {}
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i === -1) continue
    obj[t.slice(0, i).trim()] = t.slice(i + 1).trim()
  }
  return obj
}

/** Puertos que el sistema ya está escuchando (según ss). */
function listeningPorts() {
  const set = new Set()
  try {
    const out = execFileSync('ss', ['-ltnH'], { encoding: 'utf8' })
    for (const line of out.split('\n')) {
      const parts = line.trim().split(/\s+/)
      if (parts.length < 4) continue
      const m = parts[3].match(/:(\d+)$/)
      if (m) set.add(Number(m[1]))
    }
  } catch {
    /* ss no disponible */
  }
  return set
}

/** Intenta hacer bind; EACCES (puerto privilegiado) se considera libre. */
function canBind(port) {
  return new Promise((resolve) => {
    const srv = net.createServer()
    let settled = false
    const done = (v) => {
      if (settled) return
      settled = true
      try {
        srv.close()
      } catch {
        /* ignore */
      }
      resolve(v)
    }
    srv.once('error', (err) => done(err.code === 'EACCES' ? true : false))
    srv.once('listening', () => done(true))
    try {
      srv.listen({ port, host: '0.0.0.0', exclusive: true })
    } catch {
      done(false)
    }
  })
}

async function isPortFree(port, listening) {
  if (listening.has(port)) return false
  return canBind(port)
}

/**
 * Lee .env, detecta puertos ocupados y elige puertos libres.
 * Escribe un .env.runtime que Compose usará en el despliegue.
 * Devuelve el mapa de cambios [{ key, from, to }].
 */
async function prepareRuntimePorts() {
  let base = {}
  try {
    base = parseEnv(fs.readFileSync(ENV_FILE, 'utf8'))
  } catch {
    /* sin .env, usar defaults */
  }

  const values = {}
  for (const [key, def] of Object.entries(PORT_VARS)) {
    values[key] = Number(base[key] || def)
  }

  const listening = listeningPorts()
  const reserved = new Set(Object.values(values)) // no robar puertos de otros servicios
  const used = new Set()
  const changes = []

  for (const key of Object.keys(PORT_VARS)) {
    const original = values[key]
    const free = await isPortFree(original, listening)
    if (free && !used.has(original)) {
      used.add(original)
      continue
    }

    let candidate = original + 1
    const limit = original + 2000
    while (candidate < limit) {
      const candidatesReserved = reserved.has(candidate) && candidate !== original
      if (!candidatesReserved && !used.has(candidate) && (await isPortFree(candidate, listening))) {
        break
      }
      candidate++
    }
    values[key] = candidate
    used.add(candidate)
    changes.push({ key, from: original, to: candidate })
  }

  const out = [
    '# Generado automáticamente por Local Net Manager.',
    '# Los puertos ocupados se reasignaron a alternativas libres.',
    '',
  ]
  const merged = { ...base, ...values }
  for (const [k, v] of Object.entries(merged)) out.push(`${k}=${v}`)
  fs.writeFileSync(ENV_RUNTIME, out.join('\n') + '\n')

  return { changes, ports: values }
}

function compose(args, onLog) {
  const base = ['compose', '-p', PROJECT, '-f', COMPOSE_FILE]
  if (fs.existsSync(ENV_RUNTIME)) base.push('--env-file', ENV_RUNTIME)
  return new Promise((resolve) => {
    const child = spawn('docker', [...base, ...args], { cwd: LOCALNET_DIR })
    let output = ''
    const push = (buf) => {
      const text = buf.toString()
      output += text
      if (onLog) onLog(text)
    }
    child.stdout.on('data', push)
    child.stderr.on('data', push)
    child.on('error', (err) => {
      console.error('[compose] error de spawn:', err.message)
      resolve({ ok: false, code: -1, output: err.message })
    })
    child.on('close', (code) => {
      console.log('[compose] finalizó con código', code)
      resolve({ ok: code === 0, code, output })
    })
  })
}

/** Elimina contenedores obsoletos (created/exited) del proyecto antes de desplegar. */
async function removeStale() {
  try {
    const raw = await docker([
      'ps',
      '-a',
      '--filter',
      `label=com.docker.compose.project=${PROJECT}`,
      '--format',
      '{{.ID}}|{{.State}}',
    ])
    for (const line of raw.split('\n').filter(Boolean)) {
      const [id, state] = line.split('|')
      if (state !== 'running') {
        try {
          await docker(['rm', '-f', id])
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 760,
    minHeight: 600,
    backgroundColor: '#0a0a0f',
    title: 'Local Net · Docker',
    icon: nativeImage.createFromPath(ICON_PATH),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  const appIcon = nativeImage.createFromPath(ICON_PATH)
  if (!appIcon.isEmpty()) {
    mainWindow.setIcon(appIcon)
  } else {
    console.warn('[icon] no se pudo cargar el icono desde', ICON_PATH)
  }

  if (isDev) mainWindow.loadURL('http://localhost:5173')
  else mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

/* ----------------------- IPC: local_net ----------------------- */

ipcMain.handle('localnet:status', async () => {
  try {
    const version = await docker(['version', '--format', '{{.Server.Version}}'], {
      timeout: 8000,
    })
    const containers = await listContainers()
    const running = containers.filter((c) => c.state === 'running')
    return {
      ok: true,
      version,
      deployed: running.length > 0,
      containers,
    }
  } catch (err) {
    return { ok: false, error: err.message, deployed: false, containers: [] }
  }
})

ipcMain.handle('localnet:deploy', async (event) => {
  const send = (text) => {
    try {
      event.sender.send('localnet:deploy-log', text)
    } catch {
      /* ventana cerrada */
    }
  }
  send('› Preparando despliegue de local_net…\n')

  let portInfo = null
  try {
    portInfo = await prepareRuntimePorts()
    if (portInfo.changes.length > 0) {
      send('› Puertos ocupados detectados, reasignando automáticamente:\n')
      for (const c of portInfo.changes) {
        send(`   • ${c.key}: ${c.from} ocupado → usando ${c.to}\n`)
      }
    } else {
      send('› Todos los puertos configurados están libres.\n')
    }
  } catch (err) {
    send(`⚠ No se pudieron verificar los puertos: ${err.message}\n`)
  }

  console.log('[deploy] cambios de puertos:', JSON.stringify(portInfo?.changes || []))
  await removeStale()
  send('› Ejecutando docker compose up -d --build…\n')
  const res = await compose(['up', '-d', '--build', '--remove-orphans'], send)
  console.log('[deploy] resultado:', res.ok, 'código:', res.code)
  if (!res.ok) console.error('[deploy] salida:\n', res.output)
  send(res.ok ? '\n✔ Despliegue completado.\n' : '\n✖ El despliegue falló.\n')
  return {
    ok: res.ok,
    code: res.code,
    output: res.output,
    portChanges: portInfo?.changes || [],
  }
})

ipcMain.handle('localnet:down', async () => {
  const res = await compose(['down', '--remove-orphans'])
  return { ok: res.ok, output: res.output }
})

ipcMain.handle('localnet:info', async (_e, id) => {
  try {
    const raw = await docker(['inspect', id])
    const c = JSON.parse(raw)[0]
    const ports = []
    for (const [key, binds] of Object.entries(c.NetworkSettings?.Ports || {})) {
      for (const b of binds || []) {
        ports.push({
          container: Number(key.split('/')[0]),
          proto: key.split('/')[1],
          host: Number(b.HostPort),
          ip: b.HostIp,
        })
      }
    }
    const ignoreEnv =
      /^(PATH|PHPIZE_DEPS|GPG_KEYS|PHP_|APACHE_|MYSQL_VERSION|MYSQL_MAJOR|MYSQL_SHELL|GOSU|LANG|MARIADB_VERSION|NGINX_|PKG_|NJS_|DYNPKG_|PMA_SSL|MAX_EXECUTION|MEMORY_LIMIT|SESSION_|VERSION=|SHA256|URL=|ADMINER_VERSION|ADMINER_DOWNLOAD|ADMINER_COMMIT|NODE_VERSION|YARN_VERSION|UPLOAD_PROGRESS|LIBEDIT|TZ)/
    return {
      ok: true,
      info: {
        id: c.Id.slice(0, 12),
        name: (c.Name || '').replace(/^\//, ''),
        image: c.Config.Image,
        state: c.State.Status,
        running: c.State.Running,
        startedAt: c.State.StartedAt,
        finishedAt: c.State.FinishedAt,
        restart: c.HostConfig?.RestartPolicy?.Name || 'no',
        health: c.State.Health?.Status || null,
        ports,
        mounts: (c.Mounts || []).map((m) => ({
          type: m.Type,
          source: m.Source,
          dest: m.Destination,
          rw: m.RW,
        })),
        env: (c.Config.Env || [])
          .filter((e) => !ignoreEnv.test(e))
          .sort(),
        networks: Object.entries(c.NetworkSettings?.Networks || {}).map(
          ([name, v]) => ({ name, ip: v.IPAddress, gateway: v.Gateway })
        ),
      },
    }
  } catch (err) {
    return { ok: false, error: err.message }
  }
})

ipcMain.handle('localnet:open', async (_e, id) => {
  try {
    const c = JSON.parse(await docker(['inspect', id]))[0]
    const ports = c.NetworkSettings?.Ports || {}
    const preferred = ['80/tcp', '3000/tcp', '8080/tcp', '8081/tcp']
    let hostPort = null
    for (const key of preferred) {
      const binds = ports[key]
      if (binds?.length) {
        hostPort = binds[0].HostPort
        break
      }
    }
    if (!hostPort) {
      for (const binds of Object.values(ports)) {
        if (binds?.length) {
          hostPort = binds[0].HostPort
          break
        }
      }
    }
    if (!hostPort) return { ok: false, error: 'El contenedor no expone puertos web' }
    const url = `http://localhost:${hostPort}`
    await shell.openExternal(url)
    return { ok: true, url }
  } catch (err) {
    return { ok: false, error: err.message }
  }
})

ipcMain.handle('localnet:logs', async (_e, id) => {
  try {
    const { stdout, stderr } = await execFileAsync(
      'docker',
      ['logs', '--tail', '300', id],
      { maxBuffer: 10 * 1024 * 1024 }
    )
    return { ok: true, logs: `${stdout}${stderr}` || '(sin salida)' }
  } catch (err) {
    const logs = `${err.stdout || ''}${err.stderr || ''}`
    return { ok: true, logs: logs || '(sin salida)' }
  }
})

for (const [channel, cmd] of [
  ['localnet:start', 'start'],
  ['localnet:stop', 'stop'],
  ['localnet:restart', 'restart'],
  ['localnet:remove', 'rm'],
]) {
  ipcMain.handle(channel, async (_e, id) => {
    try {
      const args = cmd === 'rm' ? ['rm', '-f', id] : [cmd, id]
      await docker(args)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  })
}

/* ----------------------- Ciclo de vida ----------------------- */

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
