FROM node:22-alpine AS builder
RUN apk add --no-cache git python3 make g++
WORKDIR /app
COPY whatsapp-bridge-service/package.json ./
RUN npm install --omit=dev

FROM node:22-alpine
RUN apk add --no-cache ttf-dejavu fontconfig
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY whatsapp-bridge-service/package.json ./package.json
COPY shared ./shared
RUN printf '{"type":"commonjs"}\n' > /app/shared/package.json
COPY whatsapp-bridge-service/server.js ./server.js
RUN mkdir -p /data/auth && chown -R node:node /data/auth /app
USER node
EXPOSE 4009
CMD ["node", "server.js"]
