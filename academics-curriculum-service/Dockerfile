FROM node:18-alpine
WORKDIR /app
COPY academics-curriculum-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY academics-curriculum-service .
CMD ["node", "server.js"]
