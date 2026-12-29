FROM node:22-alpine
WORKDIR /app
COPY hostel-mess-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY hostel-mess-service .
CMD ["node", "server.js"]
