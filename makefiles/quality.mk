##@ Quality

RUMDL_VERSION := 0.4.2

.PHONY: qa
qa: file-naming lint typecheck fallow css-quality lint-markdown spell-check ## Run every static quality gate and unit tests

.PHONY: file-naming
file-naming: node_modules ## Check file and directory naming with ls-lint
	$(VP) run file-naming

.PHONY: lint
lint: node_modules ## Format check, lint, and type check (Vite+)
	$(VP) run check

.PHONY: typecheck
typecheck: node_modules ## Type-check the whole project with TypeScript
	$(VP) exec tsc -b

.PHONY: fallow
fallow: node_modules ## Unit tests with coverage, then dead code, duplication, and complexity checks
	$(VP) run fallow

.PHONY: css-quality
css-quality: node_modules ## Lint CSS against the measured Project Wallace limits
	$(VP) run css-quality

.PHONY: format
format: node_modules ## Apply formatting fixes (Oxfmt)
	$(VP) fmt

.PHONY: fix
fix: node_modules ## Apply formatting and safe lint fixes
	$(VP) check --fix

.PHONY: lint-markdown
lint-markdown: ## Lint Markdown with rumdl
	$(UV) tool run rumdl@$(RUMDL_VERSION) check .

.PHONY: spell-check
spell-check: ## Check spelling (British English) with typos
	typos .

.PHONY: link-check
link-check: ## Check links with lychee (network)
	GITHUB_TOKEN="$${GITHUB_TOKEN:-$$(gh auth token 2>/dev/null || true)}" lychee --no-progress --include-fragments --require-https './**/*.md' './**/*.html' './**/*.rst'

.PHONY: ci
ci: qa build ## All local gates except E2E, Lighthouse, and network security checks
