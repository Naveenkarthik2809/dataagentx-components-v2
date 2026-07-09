FROM node:20-slim

WORKDIR /app

# Install dependencies first (only re-runs when package files change)
COPY package.json package-lock.json* ./
RUN npm ci

# Copy source code (changes frequently)
COPY . .

EXPOSE 3000

# Dev mode with hot reload
CMD ["npx", "next", "dev", "--turbopack", "--hostname", "0.0.0.0"]
