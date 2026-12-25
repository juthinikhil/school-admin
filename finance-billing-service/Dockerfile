FROM node:22-alpine
WORKDIR /app
COPY finance-billing-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY finance-billing-service .
CMD ["node", "server.js"]
