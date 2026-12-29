FROM node:22-alpine
WORKDIR /app
COPY alerts-notification-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY alerts-notification-service .
CMD ["node", "server.js"]
