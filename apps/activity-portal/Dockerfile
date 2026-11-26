FROM node:24-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web-portal/package.json apps/web-portal/package.json
COPY apps/admin-portal/package.json apps/admin-portal/package.json
COPY apps/activity-portal/package.json apps/activity-portal/package.json
RUN npm ci
COPY apps/activity-portal apps/activity-portal
RUN npm run build:activity

FROM node:24-alpine

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build /app/apps/activity-portal/.next/standalone ./
COPY --from=build /app/apps/activity-portal/.next/static ./apps/activity-portal/.next/static
EXPOSE 3002
CMD ["sh", "-c", "HOSTNAME=0.0.0.0 node apps/activity-portal/server.js"]
