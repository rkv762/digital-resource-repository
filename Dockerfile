# Production image for the Next.js app AND the worker process (see
# worker/index.ts — docker-compose.prod.yml runs this same image twice,
# once as `app` with the default CMD, once as `worker` with `npm run
# worker` overriding it). SRS 5.6: a standard, documented, non-proprietary
# build — plain Node.js, no vendor-specific base image.
#
# `output: 'standalone'` is NOT set in next.config.mjs — this Dockerfile
# instead ships node_modules + the full .next build, which is simpler to
# keep correct across this app's native deps (bcryptjs, clamscan's network
# client, @aws-sdk) at the cost of a larger image. Switching to Next's
# standalone output is a reasonable later optimisation, not required for
# correctness.

FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/worker ./worker
COPY --from=build /app/lib ./lib
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.mjs ./next.config.mjs
COPY --from=build /app/tsconfig.json ./tsconfig.json

EXPOSE 3000
CMD ["npm", "run", "start"]
