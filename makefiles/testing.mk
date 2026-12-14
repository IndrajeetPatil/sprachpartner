##@ Tests

.PHONY: test
test: test-unit ## Unit tests with coverage floors

.PHONY: test-unit
test-unit: node_modules ## Vitest unit tests with coverage floors
	$(VP) run test:unit

.PHONY: test-watch
test-watch: node_modules ## Vitest in watch mode
	$(VP) test watch

.PHONY: test-e2e
test-e2e: node_modules ## Build, then Playwright smoke tests (no model downloads)
	$(VP) run test:e2e

# Audit the same base path that GitHub Pages serves.
.PHONY: lighthouse
lighthouse: node_modules ## Lighthouse CI on the Pages build: five mobile runs, median asserted
	PAGES_BASE=$(PAGES_BASE) $(VP) run lighthouse
