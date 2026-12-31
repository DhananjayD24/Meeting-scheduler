FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY prisma prisma
RUN npm ci --omit=dev && npx prisma generate
COPY src src
USER node
CMD ["sh","-c","npx prisma migrate deploy && exec node src/server.js"]
