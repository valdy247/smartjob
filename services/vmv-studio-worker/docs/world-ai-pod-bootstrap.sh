set -euo pipefail
export PYTHONUNBUFFERED=1
export PIP_DISABLE_PIP_VERSION_CHECK=1
cd /workspace/vmv-world-ai/ComfyUI
test -s models/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors
test -s models/vae/wan2.2_vae.safetensors
test -s models/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors
VENV=/workspace/vmv-world-ai/venv
if [ ! -x "$VENV/bin/python" ]; then python -m venv --system-site-packages "$VENV"; fi
HASH=$(sha256sum requirements.txt | cut -d ' ' -f 1)
if [ "$(cat "$VENV/vmv-requirements.sha" 2>/dev/null || true)" != "$HASH" ]; then
  "$VENV/bin/python" -m pip install --no-cache-dir -r requirements.txt
  printf '%s\n' "$HASH" > "$VENV/vmv-requirements.sha"
fi
"$VENV/bin/python" -c 'import torch; assert torch.cuda.is_available(); print(torch.ones(1, device="cuda"))'
exec "$VENV/bin/python" main.py --listen 127.0.0.1 --port 8188
