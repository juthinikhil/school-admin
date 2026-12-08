FROM node:18-alpine
WORKDIR /app
COPY identity-access-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY identity-access-service .
CMD ["node", "server.js"]
