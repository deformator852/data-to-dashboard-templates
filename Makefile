TEMPLATE ?= dashboard

.PHONY: help install dev build pack test

help: ## Show targets
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-10s %s\n", $$1, $$2}'

install: ## npm install for templates/$(TEMPLATE)
	cd templates/$(TEMPLATE) && npm install

dev: ## Astro dev server for templates/$(TEMPLATE)
	cd templates/$(TEMPLATE) && npm run dev

build: ## Build templates/$(TEMPLATE) into its dist/
	cd templates/$(TEMPLATE) && npm run build

pack: ## Pack all templates into releases/ (what the workflow downloads)
	node pack.mjs

test: ## Check the releases and the calculations
	node --test
