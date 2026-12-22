# ---------- Build Stage ----------
   FROM oven/bun:1 AS builder

    WORKDIR /app
    
    # Copy dependency files
    COPY package.json bun.lock* ./
    RUN bun install --frozen-lockfile
    
    # Copy source files and build
    
    COPY . .
    RUN bun run build
    
    
    # ---------- Serve Stage ----------
    FROM oven/bun:1-alpine
    WORKDIR /app
    
    # Copy built files only
    COPY --from=builder /app/dist ./dist
    
    # The site server (link previews for draw links, gzip, caching): see server.prod.js
    COPY --from=builder /app/server.prod.js ./server.js
    
    USER bun

    EXPOSE 3000
    CMD ["bun", "server.js"]
    
