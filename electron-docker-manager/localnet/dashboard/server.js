const path = require('path');
const express = require('express');
const Docker = require('dockerode');

const docker = new Docker({
  socketPath: process.env.DOCKER_SOCKET || '/var/run/docker.sock',
});

const app = express();
const PORT = process.env.PORT || 3000;

const SERVICES = [
  {
    key: 'nginx',
    name: 'Nginx',
    container: 'local_net-nginx',
    description: 'Entrada principal, hace proxy hacia Apache.',
    web: { port: 80 },
  },
  {
    key: 'apache',
    name: 'Apache + PHP 8.3',
    container: 'local_net-apache',
    description: 'Ejecuta los proyectos de ./local.',
    web: { port: 80 },
  },
  {
    key: 'mysql',
    name: 'MySQL 8',
    container: 'local_net-mysql',
    description: 'Base de datos relacional.',
    db: { port: 3306 },
  },
  {
    key: 'mariadb',
    name: 'MariaDB 11.4',
    container: 'local_net-mariadb',
    description: 'Alternativa libre a MySQL.',
    db: { port: 3306 },
  },
  {
    key: 'phpmyadmin',
    name: 'phpMyAdmin',
    container: 'local_net-phpmyadmin',
    description: 'Administrador web de MySQL.',
    web: { port: 80 },
  },
  {
    key: 'adminer',
    name: 'Adminer',
    container: 'local_net-adminer',
    description: 'Administrador de MySQL y MariaDB.',
    web: { port: 8080 },
  },
];

app.use(express.json());

function hostPort(inspect, containerPort) {
  const ports = (inspect.NetworkSettings && inspect.NetworkSettings.Ports) || {};
  const bindings = ports[`${containerPort}/tcp`];
  if (!bindings || !bindings.length) return null;
  return bindings[0].HostPort || null;
}

async function getServiceState(svc) {
  const base = {
    key: svc.key,
    name: svc.name,
    description: svc.description,
    container: svc.container,
    running: false,
    status: 'not-found',
    health: null,
    webPort: null,
    dbPort: null,
  };

  try {
    const info = await docker.getContainer(svc.container).inspect();
    const state = info.State || {};
    return {
      ...base,
      running: !!state.Running,
      status: state.Status || (state.Running ? 'running' : 'exited'),
      health: state.Health ? state.Health.Status : null,
      webPort: svc.web ? hostPort(info, svc.web.port) : null,
      dbPort: svc.db ? hostPort(info, svc.db.port) : null,
    };
  } catch (err) {
    return base;
  }
}

function findService(key) {
  return SERVICES.find((s) => s.key === key || s.container === key);
}

app.get('/api/services', async (req, res) => {
  try {
    const services = await Promise.all(SERVICES.map(getServiceState));
    res.json({ services });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/services/:key/:action', async (req, res) => {
  const svc = findService(req.params.key);
  if (!svc) return res.status(404).json({ error: 'Servicio no encontrado' });

  const { action } = req.params;
  try {
    const container = docker.getContainer(svc.container);
    if (action === 'start') {
      await container.start();
    } else if (action === 'stop') {
      await container.stop({ t: 10 });
    } else if (action === 'restart') {
      await container.restart({ t: 10 });
    } else {
      return res.status(400).json({ error: 'Acción inválida' });
    }
    const service = await getServiceState(svc);
    res.json({ ok: true, service });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/all/:action', async (req, res) => {
  const { action } = req.params;
  if (action !== 'start' && action !== 'stop') {
    return res.status(400).json({ error: 'Acción inválida' });
  }

  try {
    const results = await Promise.allSettled(
      SERVICES.map(async (svc) => {
        const container = docker.getContainer(svc.container);
        if (action === 'start') {
          await container.start();
        } else {
          await container.stop({ t: 10 });
        }
      })
    );
    res.json({
      ok: true,
      results: results.map((r) => ({ status: r.status, reason: r.reason && r.reason.message })),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Panel Local Net disponible en http://0.0.0.0:${PORT}`);
});
