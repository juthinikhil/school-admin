FROM node:22-alpine
WORKDIR /app
COPY hr-payroll-service/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY hr-payroll-service .
CMD ["node", "server.js"]
