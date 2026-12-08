FROM node:18-alpine
WORKDIR /app
COPY admissions-crm-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY admissions-crm-service .
CMD ["node", "server.js"]
