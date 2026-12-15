# Komplet języków do testów na komputerze bez PHP: npm run test:docker
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends php-cli php-curl php-mbstring python3 git && rm -rf /var/lib/apt/lists/*
WORKDIR /kit
