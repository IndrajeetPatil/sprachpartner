# Sprachpartner — common chores. Run `make` to list targets.

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := help
MAKEFLAGS += --no-print-directory

# Vite+ provisions Node from .node-version and pnpm from devEngines.
VP ?= vp
NODE ?= node
UV ?= uv
PORT ?= 5189
URL := http://127.0.0.1:$(PORT)/
PAGES_BASE ?= /sprachpartner/

include makefiles/app.mk
include makefiles/quality.mk
include makefiles/testing.mk
include makefiles/security.mk
include makefiles/hooks.mk

.PHONY: help
help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "Usage: make \033[36m<target>\033[0m\n"} \
	  /^[a-zA-Z0-9_-]+:.*?##/ { printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2 } \
	  /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) }' $(MAKEFILE_LIST)

.PHONY: audit
audit: audit-js models-audit ## Known npm vulnerabilities and the model audit

.PHONY: models-audit
models-audit: node_modules ## Hugging Face scans, licence, and popularity of each pinned model
	node scripts/checkModels.ts
