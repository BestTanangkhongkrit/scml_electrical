# =====================================================================
# Stage 1: Build React Frontend (Vite)
# =====================================================================
FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend

COPY frontend/package.json frontend/pnpm-lock.yaml* ./
RUN corepack enable && pnpm install --frozen-lockfile || npm install

COPY frontend/ ./
ARG VITE_API_URL=/api
ARG VITE_SHOW_DEMO_ACCOUNTS=false
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SHOW_DEMO_ACCOUNTS=$VITE_SHOW_DEMO_ACCOUNTS
RUN npm run build

# =====================================================================
# Stage 2: Production Node.js Runtime (Backend API + Built Frontend)
# =====================================================================
FROM node:20-alpine AS production
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY backend/package.json backend/pnpm-lock.yaml* ./backend/
RUN cd backend && (corepack enable && pnpm install --prod --frozen-lockfile || npm install --omit=dev)

COPY backend/ ./backend/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Ensure non-root user for Azure container security best practices
RUN chown -R node:node /app
USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:8080/api/health || exit 1

CMD ["node", "backend/server.js"]
