FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates espeak-ng python3-venv \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY *.mjs ./
COPY vmv-code-render.py ./
COPY commercial/beta/beta-core.mjs ./
COPY commercial/queue/queue-core.mjs commercial/queue/queue-render.mjs commercial/queue/queue-worker.mjs commercial/queue/queue.test.mjs ./
COPY commercial/cinema/*.mjs ./cinema/
RUN node build-progress-widget.mjs && node --check viral.mjs && node --check chatgpt-mcp.mjs && node --test visual-puzzle.test.mjs directed-checkpoints.test.mjs directed-render.test.mjs stickman-vector.test.mjs stickman-story.test.mjs progress-widget.test.mjs gpt-plan-draft.test.mjs facebook-insights.test.mjs seedance-directed.test.mjs cinema-pilot.test.mjs youtube-connector.test.mjs
RUN node --check viral-only.mjs && node --check queue-worker.mjs && node --test queue.test.mjs cinema-owner-widget.test.mjs cinema/*.test.mjs
RUN node --check vmv-lipsync-couple.mjs && node vmv-lipsync-couple.mjs --self-test
RUN node --check vmv-lipsync-layered.mjs && node vmv-lipsync-layered.mjs --self-test
RUN node --check vmv-animation-v5.mjs && node vmv-animation-v5.mjs --self-test
RUN node --check vmv-animation-v6.mjs && node vmv-animation-v6.mjs --self-test
RUN node --test private-mp4.test.mjs
RUN node --check vmv-animation-v7-entry.mjs && node vmv-animation-v7-entry.mjs --self-test
RUN node --check vmv-stickman-kitchen.mjs && node vmv-stickman-kitchen.mjs --self-test
RUN node --check vmv-stickman-kitchen-v2.mjs && node vmv-stickman-kitchen-v2.mjs --self-test
RUN node --check vmv-stickman-bedroom.mjs && node vmv-stickman-bedroom.mjs --self-test
RUN node --check viral-only.mjs && node --check viral.mjs && node --test studio-progress.test.mjs
RUN node --check vmv-stickman-study.mjs && node vmv-stickman-study.mjs --self-test
RUN node --check vmv-stickman-patio.mjs && node vmv-stickman-patio.mjs --self-test
RUN node --check vmv-stickman-bedroom-v2.mjs && node vmv-stickman-bedroom-v2.mjs --self-test
RUN node --check vmv-stickman-park.mjs && node vmv-stickman-park.mjs --self-test
RUN node --check vmv-hybrid-discusion.mjs && node vmv-hybrid-discusion.mjs --self-test
RUN python3 -m venv /opt/vmv-tts && (/opt/vmv-tts/bin/pip install --no-cache-dir piper-tts==1.9.1 || echo 'Neural TTS unavailable; offline speech fallback installed')
RUN node --check vmv-cinema-batch.mjs && node vmv-cinema-batch.mjs --self-test
RUN node --check vmv-approved-render.mjs && node vmv-approved-render.mjs --self-test
RUN node --check viral.mjs && node --test vmv-feed-reuse.test.mjs
RUN node --check vmv-influencer-pilot.mjs && node --check vmv-influencer-spec.mjs && node --test vmv-influencer-spec.test.mjs
RUN node --check vmv-engine-lab-runner.mjs && node --test vmv-engine-motion-lab.test.mjs
RUN node --check vmv-engine-mesh-runner.mjs && node --test vmv-engine-mesh-lab.test.mjs
RUN node --check vmv-narrative-runner.mjs && node --test vmv-narrative.test.mjs
RUN node --check vmv-documentary-voice-revision.mjs && node vmv-documentary-voice-revision.mjs --self-test
RUN node --check vmv-documentary-final.mjs && node vmv-documentary-final.mjs --self-test
RUN node --check vmv-nails-fullscreen.mjs && node --check vmv-nails-final.mjs && node vmv-nails-final.mjs --self-test
RUN node --check vmv-saliva-fullscreen.mjs && node --check vmv-saliva-final.mjs && node vmv-saliva-final.mjs --self-test
RUN node --check vmv-saliva-cinema.mjs && node --check vmv-saliva-cinema-final.mjs && node vmv-saliva-cinema-final.mjs --self-test
RUN node --check vmv-hair-world-cinema.mjs && node --check vmv-hair-world-cinema-final.mjs && node vmv-hair-world-cinema-final.mjs --self-test
RUN node vmv-cinematic-camera.mjs --self-test && node --check vmv-hair-world-v2.mjs && node --check vmv-hair-world-v2-final.mjs && node vmv-hair-world-v2-final.mjs --self-test
RUN node --check vmv-blood-cinema.mjs && node --check vmv-blood-cinema-final.mjs && node vmv-blood-cinema-final.mjs --self-test
RUN node --check vmv-supervised-director.mjs && node --check vmv-heart-cinema.mjs && node --check vmv-heart-cinema-final.mjs && node vmv-heart-cinema-final.mjs --self-test
RUN node --check vmv-camera-director-v2.mjs && node --check vmv-supervised-director-v2.mjs && node --check vmv-heart-cinema-v2.mjs && node --check vmv-heart-cinema-v2-final.mjs && node vmv-heart-cinema-v2-final.mjs --self-test
RUN node --check vmv-overnight-runner.mjs && node --check vmv-overnight-art.mjs && for f in vmv-overnight-c*.mjs; do node --check "$f" || exit 1; done
RUN node --check vmv-cinema-language-v1.mjs && node vmv-cinema-language-v1.mjs --self-test && node --check vmv-autonomous-director-v1.mjs && node --check vmv-overnight-runner.mjs
RUN node --check vmv-cinema-adapter-v2.mjs && node vmv-cinema-adapter-v2.mjs --self-test
RUN node --check vmv-cinematic-environments-v3.mjs
RUN node --check muse-gallery-mcp.mjs && node muse-gallery-mcp.mjs --self-test && node --check chatgpt-mcp.mjs
RUN node --check vmv-autonomous-director-v4.mjs && node vmv-autonomous-director-v4.mjs --self-test && node --check vmv-overnight-runner.mjs
RUN node --check vmv-spatial-stage-v5.mjs && node vmv-spatial-stage-v5.mjs --self-test
RUN node --check creative-room.mjs && node --check creative-room-worker.mjs && node creative-room-worker.mjs --self-test
RUN node --check vmv-2d-scene.mjs && node vmv-2d-scene.mjs --self-test && node --check vmv-2d-director.mjs && node vmv-2d-director.mjs --self-test && node --check vmv-overnight-runner.mjs
RUN node --check viral.mjs && node --test library-delete.test.mjs
RUN node --check vmv-code-pilot.mjs && node --test vmv-openai-budget.test.mjs vmv-background-response.test.mjs vmv-scene-program.test.mjs && python3 -m py_compile vmv-code-render.py
ENV NODE_ENV=production
RUN node --check vmv-gallery-delivery.mjs && node --check vmv-overnight-runner.mjs && node --check vmv-class-b.mjs && node --check vmv-class-c-safe.mjs && node --check cartoon-night-runner.mjs && node --test vmv-gallery-delivery.test.mjs
CMD ["node", "viral-only.mjs"]
