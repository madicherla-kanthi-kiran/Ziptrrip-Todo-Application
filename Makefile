.PHONY: test build docker-up

test:
	cd backend && npm test

build:
	cd frontend && npm run build

docker-up:
	docker compose up --build
