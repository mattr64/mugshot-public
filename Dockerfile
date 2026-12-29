FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts ./scripts
# postinstall copies browser assets and downloads the two face/person models
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY public ./public
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production
VOLUME /data
EXPOSE 8080
CMD ["node", "server/index.js"]
