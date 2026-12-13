FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN npm init -y && npm install --omit=dev --no-audit --no-fund --save-exact sharp@0.34.5 ai@7.0.166 @supabase/supabase-js@2.80.0
COPY stickman-story.mjs stickman-vector.mjs stickman-kinematics.mjs ./
COPY commercial/beta/beta-core.mjs ./
COPY commercial/queue/*.mjs ./
COPY commercial/cinema/*.mjs ./cinema/
COPY cinema-pilot.mjs ./
RUN node --input-type=module -e 'const engine=await import("./cinema-pilot.mjs");const ai=await import("ai");if(typeof engine.renderCinemaPilot!=="function"||typeof engine.validateCinema!=="function"||typeof ai.generateImage!=="function"||typeof ai.experimental_generateVideo!=="function")process.exit(1)'
RUN node --test queue.test.mjs cinema/cinema-contract.test.mjs cinema/cinema-broker.test.mjs cinema/cinema-runtime.test.mjs && node --check queue-worker.mjs && node --check queue-render.mjs && node --check queue-health.mjs
USER node
ENV NODE_ENV=production
CMD ["node","queue-health.mjs"]
