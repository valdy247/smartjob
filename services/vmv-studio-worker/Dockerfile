FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY *.mjs ./
RUN node build-progress-widget.mjs && node --check viral.mjs && node --check chatgpt-mcp.mjs && node --test visual-puzzle.test.mjs directed-checkpoints.test.mjs directed-render.test.mjs stickman-vector.test.mjs stickman-story.test.mjs progress-widget.test.mjs gpt-plan-draft.test.mjs facebook-insights.test.mjs seedance-directed.test.mjs cinema-pilot.test.mjs youtube-connector.test.mjs
ENV NODE_ENV=production
CMD ["node", "worker.mjs"]
