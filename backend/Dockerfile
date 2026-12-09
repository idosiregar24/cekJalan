# ====================================================================
# DOCKERFILE: CEKJALAN BACKEND SERVICE
# ====================================================================

FROM node:20-alpine
WORKDIR /app

# Install dependensi
COPY package*.json ./
RUN npm install --omit=dev

# Salin source code
COPY . .

# Buat direktori uploads jika belum ada
RUN mkdir -p uploads

EXPOSE 5000

ENV PORT=5000
ENV HOST=0.0.0.0

CMD ["node", "server.js"]
