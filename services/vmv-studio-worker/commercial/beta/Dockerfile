FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN npm init -y && npm install --omit=dev --no-audit --no-fund --save-exact sharp@0.34.5
COPY stickman-story.mjs stickman-vector.mjs stickman-kinematics.mjs ./
COPY commercial/beta/*.mjs ./
RUN node --test beta.test.mjs && node --check beta-server.mjs
ENV NODE_ENV=production
CMD ["node","beta-server.mjs"]
