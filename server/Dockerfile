# Blind-Cubing-Server: nur Node, keine Pakete. Die Website (public/) wird beim Start eingebunden, nicht ins Image kopiert.
FROM node:24-alpine
WORKDIR /app
COPY server.js .
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data PUBLIC_DIR=/public NODE_NO_WARNINGS=1
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
