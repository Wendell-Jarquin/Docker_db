# ---- Etapa 1: construir el frontend React + Tailwind ----
FROM node:20-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# ---- Etapa 2: backend Node que sirve la API y el frontend ----
FROM node:20-alpine AS backend
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY --from=frontend /app/frontend/dist ./public
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.js"]
