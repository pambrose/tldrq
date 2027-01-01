.PHONY: default help dev test check db-start db-stop db-shell db-reset electron-build release release-check \
	docs-serve docs-build docs-clean upgrade-site

# The local development database, in Docker. CI tests against the same image.
DB_CONTAINER := tldrq-db
DB_IMAGE := postgres:18-alpine
DB_SERVER := postgres://postgres:postgres@127.0.0.1:5432
# The targets below pass this themselves, so they can't reach a database that .env.local names.
DB_URL := $(DB_SERVER)/tldrq

# The docs site: uv project in website/, Zensical config and pages in website/tldrq.
WEBSITE_DIR := website
SITE_DIR := $(WEBSITE_DIR)/tldrq

default: help

help:  ## Show this help (list of targets)
	@awk 'BEGIN {FS = ":.*?## "; printf "Usage: make <target>\n\nTargets:\n"} \
		/^[a-zA-Z0-9_-]+:.*?## / {printf "  \033[36m%-24s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

dev: db-start  ## Start the local database, update its tables, and run the app (http://localhost:3000)
	DATABASE_URL=$(DB_URL) npm run db:migrate
	DATABASE_URL=$(DB_URL) npm run dev

test: db-start  ## Run the tests, which create and drop their own databases
	TEST_DATABASE_URL=$(DB_SERVER)/postgres npm test

# Looks for a missing migration before testing, since the tests fail confusingly without it.
# CI wants an unchanged drizzle/. Here, a new migration that isn't committed yet is fine.
check:  ## Run the same checks as .github/workflows/ci.yml
	npm run lint
	@before=$$(git status --porcelain drizzle); \
	npm run db:generate || exit 1; \
	if [ "$$before" != "$$(git status --porcelain drizzle)" ]; then \
		echo "The schema had changed without a migration. One is now in drizzle/; review and commit it."; exit 1; \
	fi
	@$(MAKE) --no-print-directory test
	BETTER_AUTH_URL=http://localhost:3000 BETTER_AUTH_SECRET=placeholder-for-the-build-only-0000 npm run build

db-start:  ## Start the local database on port 5432, creating it the first time
	@docker container inspect $(DB_CONTAINER) >/dev/null 2>&1 || \
		docker create --name $(DB_CONTAINER) -p 127.0.0.1:5432:5432 \
			-e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tldrq $(DB_IMAGE) >/dev/null
	@docker start $(DB_CONTAINER) >/dev/null
	@for i in $$(seq 30); do \
		if docker exec $(DB_CONTAINER) pg_isready -q -h 127.0.0.1 -U postgres 2>/dev/null; then \
			echo "$(DB_CONTAINER) is ready"; exit 0; \
		fi; \
		sleep 1; \
	done; \
	docker logs --tail 20 $(DB_CONTAINER); echo "$(DB_CONTAINER) didn't start"; exit 1

db-stop:  ## Stop the local database, keeping its data
	@docker stop $(DB_CONTAINER) >/dev/null
	@echo "$(DB_CONTAINER) is stopped"

db-shell: db-start  ## Open psql in the local database
	@docker exec -it $(DB_CONTAINER) psql -U postgres tldrq

db-reset: db-start  ## Erase the local database and create it again (asks first)
	@printf "Erase everything in the local database? [y/N] "; read answer; \
	if [ "$$answer" != y ]; then echo "Nothing was erased"; exit 1; fi
	@docker exec $(DB_CONTAINER) dropdb -U postgres --if-exists --force tldrq
	@docker exec $(DB_CONTAINER) createdb -U postgres tldrq
	DATABASE_URL=$(DB_URL) npm run db:migrate

# npm ci installs the exact versions in electron/package-lock.json.
electron-build:  ## Build the macOS desktop app into electron/dist
	cd electron && npm ci && npm run build

release-check:  ## Check that develop is ready to release, changing nothing
	@sh scripts/release.sh --check

release:  ## Put develop live: tag the version in package.json and move master to it (asks first)
	@sh scripts/release.sh

docs-serve: docs-clean  ## Serve the docs site locally with Zensical (http://localhost:8000)
	cd $(SITE_DIR) && uv run zensical serve

# The same two commands .github/workflows/docs.yml runs.
docs-build: docs-clean  ## Check the nav and build the docs site into website/tldrq/site, as CI does
	cd $(SITE_DIR) && uv run --locked python ../check_nav.py
	cd $(SITE_DIR) && uv run --locked zensical build --clean --strict

docs-clean:  ## Remove the generated docs site and its cache
	rm -rf $(SITE_DIR)/site $(SITE_DIR)/.cache

upgrade-site:  ## Upgrade the docs-site dependencies
	cd $(WEBSITE_DIR) && env -u VIRTUAL_ENV uv lock --upgrade
