# Docker_db — Entorno local tipo Laragon + gestor de escritorio

Repositorio con dos piezas que trabajan en conjunto:

| Pieza | Qué es | Dónde |
|-------|--------|-------|
| **Stack Docker** | Entorno de desarrollo local estilo **Laragon**: Nginx, Apache + PHP 8.3, MySQL 8, MariaDB 11.4, phpMyAdmin y Adminer. Proyecto Compose `laragon`. | raíz del repo |
| **Gestor de escritorio** | App **Electron + Vite + React** que detecta, despliega y administra una copia autocontenida del stack (proyecto Compose `local_net`), con acceso e información por servicio. | `electron-docker-manager/` |

> ⚠️ Solo para **desarrollo local**. MySQL y MariaDB usan `root` **sin contraseña**. No expongas estos puertos a Internet.

---

## 1. Arquitectura

```
Tu navegador
   │
   ├── http://localhost:80 ──► Nginx ──proxy──► Apache + PHP 8.3 ──► ./www
   ├── http://localhost:8080 ─────────────────► Apache + PHP 8.3 ──► ./www
   ├── http://localhost:8081 ─────────────────► phpMyAdmin ──► MySQL
   └── http://localhost:8084 ─────────────────► Adminer ──► MySQL / MariaDB

Gestor Electron (window.localnet)
   └── docker compose -p local_net ──► copia del stack en electron-docker-manager/localnet/
```

Hay **dos proyectos de Compose independientes**:

- **`laragon`** → definido por `docker-compose.yml` + `.env` de la raíz.
- **`local_net`** → copia autocontenida en `electron-docker-manager/localnet/`, que es la única que administra la app.

Ambos publican el puerto `80` por defecto. **No los ejecutes al mismo tiempo** salvo que quieras que la app reasigne puertos automáticamente (ver §6).

---

## 2. Servicios y puertos

### Stack raíz (`laragon`)

| Servicio | URL / host | Credenciales |
|----------|------------|--------------|
| Panel / proyectos (Nginx → Apache) | http://localhost | — |
| Apache directo | http://localhost:8080 | — |
| phpMyAdmin | http://localhost:8081 | `root` / *(sin contraseña)* |
| Adminer | http://localhost:8084 | `root` / *(sin contraseña)* |
| MySQL 8 | `127.0.0.1:3306` | `root` / *(sin contraseña)* |
| MariaDB 11.4 | `127.0.0.1:3307` | `root` / *(sin contraseña)* |
| Prueba de BD | http://localhost/db-test.php | — |

### Copia administrada por la app (`local_net`)

| Servicio | Variable | Puerto por defecto |
|----------|----------|--------------------|
| Nginx | `HTTP_PORT` | 80 |
| Apache + PHP 8.3 | `APACHE_PORT` | 8085 |
| MySQL 8 | `MYSQL_PORT` | 3306 |
| MariaDB 11.4 | `MARIADB_PORT` | 3308 |
| phpMyAdmin | `PHPMYADMIN_PORT` | 8086 |
| Adminer | `ADMINER_PORT` | 8084 |
| Dashboard interno | `DASHBOARD_PORT` | 8090 |

Bases de datos creadas en el primer arranque: `laragon` y `pruebas`.

---

## 3. Requisitos

- **Docker Engine 20.10+** o **Docker Desktop**
- **Docker Compose v2** (se usa `docker compose`, sin guion)
- **Make** (opcional, para los atajos)
- **Node.js 18+** y npm — **solo si vas a usar el gestor Electron**
- Linux, macOS o Windows con WSL2

Comprueba lo básico:

```bash
docker --version
docker compose version
node --version   # solo para la app
```

---

## 4. Descargar el repositorio

```bash
git clone https://github.com/Wendell-Jarquin/Docker_db.git
cd Docker_db
```

---

## 5. Arrancar los servicios

Tienes dos caminos. Elige **uno**:

### Opción A — Solo los servicios (Docker, sin app)

Recomendado si únicamente quieres el entorno web y las bases de datos.

```bash
# Construir y levantar todo
make up

# o, sin Make:
docker compose up -d --build
```

Verifica el estado y abre el panel:

```bash
make status              # o: docker compose ps
```

➡️ Abre **http://localhost**

> La primera vez tarda más porque descarga imágenes y compila la extensión de PHP.

Para apagar:

```bash
make down                # o: docker compose down
```

### Opción B — Gestor de escritorio (Electron)

Recomendado si quieres una interfaz para **desplegar, abrir e inspeccionar** los servicios. La app trabaja sobre su propia copia `local_net`, no sobre el stack `laragon` de la raíz.

```bash
cd electron-docker-manager
npm install        # instala dependencias (React, Vite, Electron…)
./run.sh           # añade ~/.local/node al PATH y arranca Vite + Electron
```

Si ya tienes Node en el `PATH`, también puedes usar:

```bash
npm start
```

**Qué hace la app al abrir:**

1. Consulta a Docker si el stack `local_net` está desplegado.
2. Si **no** lo está, muestra un modal con cuenta atrás y lo **despliega automáticamente**
   (`docker compose up -d --build`), mostrando el progreso en vivo.
3. Si algún puerto está ocupado, **lo reasigna a uno libre** antes de desplegar (§6).
4. Con el stack arriba, muestra una tarjeta por servicio con **Abrir** (navegador),
   **Info**, **Logs**, **Iniciar/Detener/Reiniciar** y **Detener stack**.

Para generar la build de producción del frontend:

```bash
npm run build
```

> En este equipo Node está instalado en `~/.local/node`; por eso `./run.sh` lo agrega al `PATH`.

---

## 6. Reasignación automática de puertos (app)

Antes de cada despliegue la app:

1. Revisa qué puertos están escuchando en el sistema (`ss` + prueba de *bind*).
2. Si un puerto del stack está ocupado, busca el siguiente libre **sin pisar** los demás servicios.
3. Genera `electron-docker-manager/localnet/.env.runtime` y despliega con
   `docker compose --env-file`.

Tu `localnet/.env` **no se modifica**. Los cambios se muestran en el log del modal,
por ejemplo:

```
• APACHE_PORT: 8085 ocupado → usando 8087
• MARIADB_PORT: 3308 ocupado → usando 3309
```

Los botones **Abrir** usan el puerto real publicado, así que siempre apuntan a la URL correcta.

---

## 7. Configuración

### Puertos

Edita el `.env` correspondiente y reinicia:

- Stack raíz: `.env` → `make restart`
- Stack de la app: `electron-docker-manager/localnet/.env` (o deja que la app reasigne)

### PHP

- Ajustes de desarrollo en `php/php.ini` (errores, memoria, subidas, zona horaria, opcache).
- Extensiones incluidas: `pdo_mysql`, `mysqli`, `gd`, `zip`, `intl`, `mbstring`,
  `bcmath`, `exif`, `opcache`, `xsl`, `soap`, además de Composer, git, unzip y el cliente MySQL.
- Cambios en `php.ini` requieren `make restart`; un cambio de versión de PHP requiere `make rebuild`.

### Bases de datos

- Datos persistentes en `./data/` (ignorado por git).
- Script inicial `docker/db/init.sql`: **solo se ejecuta con el volumen vacío**.
- Reiniciar desde cero: `make clean` y luego `make up`.

---

## 8. Crear un proyecto

1. Crea la carpeta dentro de `www/`:

```bash
mkdir -p www/mi-proyecto
echo '<?php echo "Hola desde mi-proyecto";' > www/mi-proyecto/index.php
```

2. Ábrelo en **http://localhost/mi-proyecto** (funciona sin configuración).

3. Opcional, dominio estilo Laragon:

```bash
make host NAME=mi-proyecto
```

Agrega `127.0.0.1 mi-proyecto.test` a `/etc/hosts`; luego abre **http://mi-proyecto.test**.
En Windows edita `C:\Windows\System32\drivers\etc\hosts` como administrador.

Para proyectos con carpeta `public/` (Laravel, Symfony…), ajusta el bloque de ejemplo en
`docker/apache/000-default.conf` y ejecuta `make restart`.

---

## 9. Comandos útiles (stack raíz)

```bash
make help                     # lista todos los comandos
make up                       # levantar (construye si hace falta)
make down                     # apagar
make restart                  # reiniciar
make status                   # estado de contenedores
make logs                     # seguir logs
make shell                    # bash dentro de Apache/PHP
make mysql                    # consola MySQL
make mariadb                  # consola MariaDB
make composer CMD="install"   # Composer dentro del contenedor
make host NAME=mi-proyecto    # dominio .test
make rebuild                  # reconstruir imagen PHP/Apache
make clean                    # apagar y BORRAR bases de datos (¡irreversible!)
```

Compose directamente:

```bash
docker compose up -d
docker compose ps
docker compose logs -f apache
docker compose exec apache php -v
```

---

## 10. Estructura del repositorio

```
Docker_db/
├── docker-compose.yml         # Stack raíz (proyecto "laragon")
├── .env                       # Puertos y zona horaria del stack raíz
├── Makefile                   # Atajos (up, down, status, logs, …)
├── icon.png                   # Icono del gestor
├── docker/
│   ├── apache/Dockerfile      # PHP 8.3 + extensiones + Composer
│   ├── apache/000-default.conf# vhosts y dominios .test
│   ├── nginx/default.conf     # Nginx → Apache
│   ├── mysql/local.cnf
│   ├── mariadb/local.cnf
│   ├── db/init.sql            # bases iniciales
│   └── phpmyadmin/config.user.inc.php
├── php/php.ini                # configuración de desarrollo
├── www/                       # tus proyectos
│   ├── index.php
│   └── db-test.php
├── data/                      # datos de BD (se crea al arrancar; ignorado por git)
└── electron-docker-manager/   # Gestor de escritorio
    ├── electron/
    │   ├── main.cjs           # ventana + IPC (status, deploy, puertos, info, logs…)
    │   └── preload.cjs        # puente seguro (window.localnet)
    ├── src/
    │   ├── main.jsx
    │   ├── App.jsx            # modal de despliegue, tarjetas, info, logs
    │   └── styles.css
    ├── localnet/              # copia del stack que administra la app
    │   ├── docker-compose.yml
    │   ├── .env               # puertos originales
    │   ├── docker/ · php/ · local/ · dashboard/
    │   └── .env.runtime       # generado en cada despliegue (ignorado por git)
    ├── public/icon.png
    ├── run.sh                 # lanzador (añade ~/.local/node al PATH)
    ├── package.json
    └── README.md              # detalle técnico de la app
```

---

## 11. Solución de problemas

**El puerto 80 / 3306 ya está en uso**

Otro servicio (Laragon, XAMPP, MySQL del sistema u otro contenedor) está escuchando.
Apágalo, cambia los puertos en `.env` y ejecuta `make restart`. La app Electron, en cambio,
reasigna los puertos automáticamente al desplegar.

**Nginx responde 502**

Apache aún no está listo o falló:

```bash
make status
make logs
docker compose logs apache --tail=100
```

**Cambié `init.sql` y no se aplica**

Solo corre con el volumen vacío. Ejecuta `make clean && make up` (o crea las bases desde phpMyAdmin).

**Permisos al escribir (uploads, cache, storage)**

Apache corre como `www-data` (UID 33):

```bash
sudo chown -R $USER:33 www/mi-proyecto
sudo chmod -R g+w www/mi-proyecto
```

**La app dice “Docker desconectado”**

Docker Desktop no está en ejecución. Ábrelo y pulsa **⟳ Actualizar**.

**`./run.sh` falla por Node**

El script espera Node en `~/.local/node`. Si tu Node está en otro lado, usa `npm start`
directamente o ajusta el `PATH` en `electron-docker-manager/run.sh`.

---

## 12. Seguridad

Este stack es **solo para desarrollo local**:

- `root` sin contraseña en MySQL y MariaDB.
- Los puertos de bases de datos y herramientas se enlazan a `127.0.0.1`.
- El puerto HTTP sí escucha en todas las interfaces para que funcione `localhost`.
- **No publiques estos puertos** en un servidor ni en una red no confiable.

Para usar contraseña, en `docker-compose.yml`:

```yaml
MYSQL_ALLOW_EMPTY_PASSWORD: "no"
MYSQL_ROOT_PASSWORD: "tu_clave"
```

y borra `./data/mysql` para reinicializar. Lo mismo aplica a MariaDB.

---

## 13. Más información

El detalle de la app (funcionalidades, API IPC `window.localnet`, puertos y estructura)
está en [`electron-docker-manager/README.md`](electron-docker-manager/README.md).
