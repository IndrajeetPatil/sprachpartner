##@ Quality

RUMDL_VERSION := 0.4.2
# Keep in step with the tombi and ryl hook revisions in prek.toml.
TOMBI_VERSION := 1.12.1
RYL_VERSION := 0.30.1

.PHONY: qa
qa: file-naming lint typecheck fallow css-quality lint-markdown lint-toml lint-yaml spell-check ## Run every static quality gate and unit tests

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
format: node_modules ## Apply formatting fixes (Oxfmt, and Tombi for TOML)
	$(VP) fmt
	$(UV) tool run tombi@$(TOMBI_VERSION) format

.PHONY: fix
fix: node_modules ## Apply formatting and safe lint fixes
	$(VP) check --fix

.PHONY: lint-markdown
lint-markdown: ## Lint Markdown with rumdl
	$(UV) tool run rumdl@$(RUMDL_VERSION) check .

.PHONY: lint-toml
lint-toml: ## Check TOML formatting and lint it with Tombi
	$(UV) tool run tombi@$(TOMBI_VERSION) format --check
	$(UV) tool run tombi@$(TOMBI_VERSION) lint --error-on-warnings

.PHONY: lint-yaml
lint-yaml: ## Lint YAML with ryl (no flow sequences or mappings)
	$(UV) tool run ryl@$(RYL_VERSION) check .

.PHONY: spell-check
spell-check: ## Check spelling (British English) with typos
	typos .

.PHONY: link-check
link-check: ## Check links with lychee (network)
	GITHUB_TOKEN="$${GITHUB_TOKEN:-$$(gh auth token 2>/dev/null || true)}" lychee --no-progress --include-fragments --require-https './**/*.md' './**/*.html' './**/*.rst'

.PHONY: ci
ci: qa build ## All local gates except E2E, Lighthouse, and network security checks
