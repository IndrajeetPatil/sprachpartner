##@ App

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
	$(VP) preview --port $(PORT) --open

.PHONY: serve
serve: node_modules ## Serve the existing build on 127.0.0.1:5189
	$(VP) preview --port $(PORT)

.PHONY: open
open: ## Open the running app in the browser
	open $(URL)

.PHONY: build
build: node_modules ## Production build into dist/
	$(VP) run build

.PHONY: build-pages
build-pages: node_modules ## Build for GitHub Pages, served from $(PAGES_BASE)
	PAGES_BASE=$(PAGES_BASE) $(VP) run build

.PHONY: outdated
outdated: ## List outdated dependencies
	$(VP) outdated

.PHONY: update
update: ## Update npm packages and frozen hooks (model pins: see src/lib/models.ts)
	$(VP) update --latest
	$(VP) install
	$(MAKE) hooks-update

.PHONY: update-deps
update-deps: update ## Alias for update

.PHONY: doctor
doctor: ## Show toolchain versions
	@echo "node   $$($(NODE) --version)"
	@$(VP) --version | head -1
	@$(UV) --version
	@$(PREK) --version

.PHONY: clean
clean: ## Remove build output, reports, and tool caches
	rm -rf dist coverage .fallow .lighthouseci playwright-report test-results .rumdl_cache .ryl_cache node_modules/.vite node_modules/.tmp

.PHONY: distclean
distclean: clean ## Also remove node_modules
	rm -rf node_modules
