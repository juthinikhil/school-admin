FROM node:22-alpine
WORKDIR /app
COPY attendance-campus-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY attendance-campus-service .
CMD ["node", "server.js"]
