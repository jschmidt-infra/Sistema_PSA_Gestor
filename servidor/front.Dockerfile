FROM node:24-alpine AS build
WORKDIR /src
COPY front/package*.json ./
RUN npm ci
COPY front/ ./
RUN npm run build
FROM nginx:alpine
COPY --from=build /src/dist/front/browser /usr/share/nginx/html
COPY servidor/nginx.conf /etc/nginx/conf.d/default.conf
