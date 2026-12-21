##@ Git hooks

# Local prek version, including its built-in hooks. Keep it aligned with
# prek-action's latest-known version in CI.
PREK_VERSION := 0.6.1
PREK := $(UV) tool run prek@$(PREK_VERSION)

.PHONY: hooks-install
hooks-install: ## Install the pre-commit, pre-push and commit-msg hooks
	$(PREK) install

.PHONY: hooks
hooks: ## Run the pre-commit hooks on all tracked files
	$(PREK) run --stage pre-commit --all-files --show-diff-on-failure

# `--all-files` gives no commit range, so supply the one a push to main would
# check; the commit-trailer hook reads it from these variables.
.PHONY: hooks-push
hooks-push: ## Run the pre-push hooks on all tracked files
	PRE_COMMIT_FROM_REF="$$(git merge-base origin/main HEAD)" PRE_COMMIT_TO_REF=HEAD \
		$(PREK) run --stage pre-push --all-files --show-diff-on-failure

.PHONY: hooks-update
hooks-update: ## Update remote hooks to their latest releases and freeze their SHAs
	$(PREK) update --freeze
