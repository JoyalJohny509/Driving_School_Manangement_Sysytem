COMPOSE = docker compose --env-file .env -f infra/docker-compose.yml

.PHONY: up down logs seed reset reminders loadtest

up:
	$(COMPOSE) up --build -d

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f

seed:
	$(COMPOSE) exec api python /db/seed.py

reset:
	bash db/reset.sh

reminders:
	$(COMPOSE) exec worker python -m app.worker --run-once

loadtest:
	k6 run infra/k6/rush.js
