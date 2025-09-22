FROM node:18-alpine

WORKDIR /app

# Install dependencies (production only for image size)
COPY package*.json ./
RUN npm ci --only=production || npm install --only=production

# Copy source
COPY src ./src

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "src/index.js"]

