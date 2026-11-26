# Purpose: Builds and runs the Next.js admin portal service shell.
# Why it exists: Gives the administration frontend an independently deployable container with health checks before workflows exist.
# Architecture fit: Supports the approved separated administration deployment boundary.
FROM node:24-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web-portal/package.json apps/web-portal/package.json
COPY apps/admin-portal/package.json apps/admin-portal/package.json
COPY apps/activity-portal/package.json apps/activity-portal/package.json
RUN npm ci
COPY apps/admin-portal apps/admin-portal
RUN npm run build:admin

FROM node:24-alpine

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build /app/apps/admin-portal/.next/standalone ./
COPY --from=build /app/apps/admin-portal/.next/static ./apps/admin-portal/.next/static
EXPOSE 3001
CMD ["sh", "-c", "HOSTNAME=0.0.0.0 node apps/admin-portal/server.js"]
