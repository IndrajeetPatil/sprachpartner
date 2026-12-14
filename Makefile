# Sprachpartner — common chores. Run `make` to list targets.

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := help
MAKEFLAGS += --no-print-directory

VP ?= vp

.PHONY: help
help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "Usage: make \033[36m<target>\033[0m\n"} \
	  /^[a-zA-Z0-9_-]+:.*?##/ { printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

node_modules: package.json pnpm-lock.yaml
	$(VP) install
	@touch node_modules

.PHONY: install
install: ## Install dependencies from the lockfile
	$(VP) install --frozen-lockfile

.PHONY: dev
dev: node_modules ## Dev server with hot reload on 127.0.0.1:5188
	$(VP) dev --open

.PHONY: start
start: build ## Build, then serve on 127.0.0.1:5189 and open the browser
	$(VP) preview --open

.PHONY: build
build: node_modules ## Production build into dist/
	$(VP) run build

.PHONY: lint
lint: node_modules ## Format check, lint and type check (Vite+)
	$(VP) run check

.PHONY: fix
fix: node_modules ## Apply formatting and safe lint fixes
	$(VP) check --fix

.PHONY: test
test: node_modules ## Unit tests with coverage floors
	$(VP) run test:unit

.PHONY: test-e2e
test-e2e: node_modules ## Playwright smoke tests (no model downloads)
	$(VP) run test:e2e

.PHONY: file-naming
file-naming: node_modules ## File-name conventions (ls-lint)
	node --run file-naming

.PHONY: ci
ci: lint file-naming test build ## Every static gate, unit tests, and the build

.PHONY: audit
audit: node_modules models-audit ## Known npm vulnerabilities, then the model audit
	$(VP) pm audit

.PHONY: models-audit
models-audit: node_modules ## Hugging Face scans, licence, and popularity of each pinned model
	node scripts/checkModels.ts

.PHONY: update-deps
update-deps: ## Update npm packages and prek hooks (model pins: see src/lib/models.ts)
	$(VP) update --latest
	prek update

.PHONY: clean
clean: ## Remove build output, coverage, and test reports
	rm -rf dist coverage playwright-report test-results .rumdl_cache

.PHONY: hooks-install
hooks-install: ## Install the prek Git hooks
	prek install

.PHONY: hooks
hooks: ## Run every pre-commit hook on all files
	prek run --all-files
