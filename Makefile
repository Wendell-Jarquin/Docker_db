.DEFAULT_GOAL := help
COMPOSE := docker compose

.PHONY: help up down restart status logs shell mysql mariadb composer host rebuild clean

help: ## Muestra esta ayuda
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

up: ## Levanta todos los servicios
	$(COMPOSE) up -d --build

down: ## Apaga todos los servicios
	$(COMPOSE) down

restart: ## Reinicia todos los servicios
	$(COMPOSE) restart

status: ## Muestra el estado de los contenedores
	$(COMPOSE) ps

logs: ## Sigue los logs de todos los servicios
	$(COMPOSE) logs -f --tail=100

shell: ## Abre una terminal en Apache/PHP
	$(COMPOSE) exec apache bash

mysql: ## Abre la consola de MySQL (root sin contraseña)
	$(COMPOSE) exec mysql mysql -uroot

mariadb: ## Abre la consola de MariaDB (root sin contraseña)
	$(COMPOSE) exec mariadb mariadb -uroot

composer: ## Ejecuta Composer: make composer CMD="install"
	$(COMPOSE) exec apache composer $(CMD)

host: ## Crea un dominio .test: make host NAME=mi-proyecto
	@test -n "$(NAME)" || (echo "Falta NAME. Ejemplo: make host NAME=mi-proyecto" && exit 1)
	@echo "127.0.0.1 $(NAME).test" | sudo tee -a /etc/hosts
	@echo "Listo: http://$(NAME).test"

rebuild: ## Reconstruye la imagen de Apache/PHP sin caché
	$(COMPOSE) build --no-cache apache

clean: ## Apaga todo y borra las bases de datos (¡irreversible!)
	$(COMPOSE) down
	sudo rm -rf data/mysql data/mariadb
