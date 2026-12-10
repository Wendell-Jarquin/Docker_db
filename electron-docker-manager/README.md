# 🐳 Local Net · Docker Manager

Interfaz de escritorio (**Electron + Vite + React**) para administrar y desplegar
**solo** el stack `local_net` en Docker Desktop.

## Funcionalidades

- 🔎 **Detección de `local_net`**: si el stack no está desplegado, abre un modal para desplegarlo.
- 🚀 **Auto-despliegue**: el modal inicia el despliegue automáticamente tras una cuenta atrás (o con el botón *Desplegar ahora*), mostrando el progreso en vivo.
- 🔌 **Puertos automáticos**: antes de desplegar detecta qué puertos están ocupados y reasigna los del stack a alternativas libres (sin tocar tu `.env` original).
- 🖥️ **Tarjetas por servicio**: Nginx, Apache/PHP, MySQL, MariaDB, phpMyAdmin, Adminer y Dashboard.
- 🌐 **Acceder**: abre la URL del servicio en el navegador (puertos publicados reales).
- ℹ️ **Información**: estado, salud, imagen, puertos, redes, montajes y variables de entorno de cada contenedor.
- 📜 **Logs**, iniciar/detener/reiniciar contenedores y detener el stack completo.

## Requisitos

- Docker Desktop en ejecución
- Node.js 18+ (en este equipo está en `~/.local/node`)

## Arranque

```bash
./run.sh
```

`run.sh` añade el Node local al `PATH` y ejecuta `npm start` (Vite + Electron).

Si ya tienes Node global:

```bash
npm install
npm start
```

## Puertos automáticos

El stack usa estos puertos (definidos en `localnet/.env`):

| Servicio    | Variable         | Por defecto |
| ----------- | ---------------- | ----------- |
| Nginx       | `HTTP_PORT`      | 80          |
| Apache/PHP  | `APACHE_PORT`    | 8085        |
| MySQL       | `MYSQL_PORT`     | 3306        |
| MariaDB     | `MARIADB_PORT`   | 3308        |
| phpMyAdmin  | `PHPMYADMIN_PORT`| 8086        |
| Adminer     | `ADMINER_PORT`   | 8084        |
| Dashboard   | `DASHBOARD_PORT` | 8090        |

En cada despliegue la app:

1. Revisa los puertos que ya están escuchando en el sistema (`ss` + prueba de bind).
2. Si uno está ocupado, busca el siguiente libre (sin pisar los demás del stack).
3. Escribe `localnet/.env.runtime` y despliega con ese archivo (`docker compose --env-file`).

Los puertos reasignados se muestran en el log del modal y en cada tarjeta
(`localhost:<puerto>`), y los botones *Abrir* usan el puerto real.

> `localnet/.env` no se modifica; tus valores originales se restauran en el
> siguiente despliegue si esos puertos vuelven a estar libres.

## Estructura

```
electron-docker-manager/
├─ electron/
│  ├─ main.cjs        # Ventana + IPC (status, deploy, puertos, info, logs…)
│  └─ preload.cjs     # Puente seguro (window.localnet)
├─ src/
│  ├─ main.jsx
│  ├─ App.jsx         # Interfaz: modal de despliegue, tarjetas, info, logs
│  └─ styles.css
├─ localnet/          # Copia del stack local_net
│  ├─ docker-compose.yml
│  ├─ .env            # Puertos originales
│  ├─ .env.runtime    # Generado en cada despliegue (ignorado por git)
│  ├─ docker/         # Configs de nginx, apache, mysql, mariadb…
│  ├─ php/php.ini
│  ├─ local/          # Proyectos web
│  └─ dashboard/      # Panel interno del stack
├─ index.html
├─ vite.config.js
└─ run.sh
```

## API IPC (`window.localnet`)

| Método           | Acción                                             |
| ---------------- | -------------------------------------------------- |
| `status()`       | Estado del motor y contenedores de `local_net`     |
| `deploy()`       | Reasigna puertos y despliega el stack              |
| `down()`         | Detiene el stack                                   |
| `info(id)`       | Inspecciona un contenedor                          |
| `open(id)`       | Abre en el navegador su puerto web                 |
| `logs(id)`       | Últimas 300 líneas de logs                         |
| `start/stop/restart/remove(id)` | Acciones sobre el contenedor        |
| `onDeployLog(cb)`| Escucha el progreso del despliegue en vivo         |

## Notas

- El despliegue solo se ofrece cuando no hay contenedores `local_net` en ejecución.
- Tras usar *Detener stack* la app no vuelve a desplegar automáticamente; muestra el botón *Desplegar*.
- El nombre del contenedor y la imagen se validan antes de ejecutar Docker.
