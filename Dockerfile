FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build && npm test && npm prune --omit=dev
ENV NODE_ENV=production DATABASE_PATH=/data/app.db PORT=3000
EXPOSE 3000
CMD ["node", "server/index.js"]
