FROM node:22-alpine
WORKDIR /app
COPY ai-copilot-gateway/package*.json ./
RUN npm install --omit=dev
COPY shared ./shared
COPY ai-copilot-gateway .
CMD ["node", "server.js"]
