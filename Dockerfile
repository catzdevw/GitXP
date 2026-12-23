FROM node:24-bookworm-slim AS build
ENV CI=true
WORKDIR /workspace
RUN npm install --global --ignore-scripts pnpm@10.34.10
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
COPY packages/github/package.json packages/github/
COPY packages/domain/package.json packages/domain/
COPY packages/database/package.json packages/database/
RUN pnpm install --frozen-lockfile
COPY . .
# Existing Windows checkouts can retain CRLF after .gitattributes changes.
RUN find apps packages tests scripts -name node_modules -prune -o \
    -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.mjs' \) \
    -exec sed -i 's/\r$//' {} +
RUN pnpm check
# Recreate the links using only runtime dependencies from the same lockfile.
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules \
 && pnpm install --offline --prod --frozen-lockfile

FROM node:24-bookworm-slim AS runtime
WORKDIR /workspace
ARG GITXP_REVISION=local
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 GITXP_REVISION=${GITXP_REVISION}
COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/packages ./packages
COPY --from=build /workspace/apps/api ./apps/api
COPY --from=build /workspace/apps/worker ./apps/worker
COPY --from=build /workspace/apps/web/dist ./apps/web/dist
COPY --from=build /workspace/scripts/free.mjs ./scripts/free.mjs
USER node
EXPOSE 3000
CMD ["node","apps/api/dist/main.js"]
