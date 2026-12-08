FROM node:18-alpine
WORKDIR /app
COPY communications-portal-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY communications-portal-service .
CMD ["node", "server.js"]
