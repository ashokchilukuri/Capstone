FROM --platform=linux/arm64 node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY src ./src
ENV PORT=8080
ENV FEATURE_FLAG=true
USER node
EXPOSE 8080
CMD ["node", "src/server.js"]
