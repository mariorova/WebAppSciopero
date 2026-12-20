# 1. Compilazione del sito statico
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vuoto: il sito chiama /api/... sullo stesso dominio, nginx lo passa al backend
ENV VITE_API_URL=""
RUN npm run build

# 2. Server web
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
