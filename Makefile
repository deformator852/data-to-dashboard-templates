TEMPLATE ?= dashboard

.PHONY: help install dev build demo pack test

# Astro needs the Node version from .node-version.
NODE26 := $(if $(shell command -v fnm),fnm exec --using=26)

help: ## Show targets
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-10s %s\n", $$1, $$2}'

install: ## npm install for templates/$(TEMPLATE)
	cd templates/$(TEMPLATE) && $(NODE26) npm install

dev: ## Astro dev server for templates/$(TEMPLATE)
	cd templates/$(TEMPLATE) && $(NODE26) npm run dev

build: ## Build templates/$(TEMPLATE) into its dist/
	cd templates/$(TEMPLATE) && $(NODE26) npm run build

demo: ## All templates with 5,000 synthetic records on http://localhost:4300
	$(NODE26) node demo.mjs --serve

pack: ## Pack all templates into releases/ (what the workflow downloads)
	node pack.mjs

test: ## Check the releases and the calculations
	node --test
