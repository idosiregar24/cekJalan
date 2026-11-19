# ====================================================================
# DOCKERFILE: CEKJALAN WEB DASHBOARD (Multi-Stage Build)
# ====================================================================

# 1. Tahap Build (Node.js)
FROM node:20-alpine AS builder
WORKDIR /app

# Cache dependencies
COPY package*.json ./
RUN npm install

# Build asset Vite production
COPY . .
RUN npm run build

# 2. Tahap Production (Nginx Alpine)
FROM nginx:alpine
WORKDIR /usr/share/nginx/html

# Salin output build dari builder
COPY --from=builder /app/dist .

# Salin konfigurasi Nginx kustom
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
