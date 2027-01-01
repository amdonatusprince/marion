# Builds the pages, then keeps only what the server needs.
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:26-slim
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data
WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server ./server
COPY --from=build --chown=node:node /app/shared ./shared
COPY --from=build --chown=node:node /app/scenarios ./scenarios
COPY --from=build --chown=node:node /app/samples ./samples
RUN mkdir -p /data && chown node:node /data
EXPOSE 8080
# Hosts mount the disk as root. This hands it to the "node" user, then runs the server as that user and never as root.
CMD ["sh", "-c", "chown -R node:node /data && exec setpriv --reuid=node --regid=node --clear-groups node --import tsx server/main.ts"]
