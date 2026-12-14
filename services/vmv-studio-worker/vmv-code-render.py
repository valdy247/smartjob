"""Executed ONLY inside OpenAI's network-disabled disposable sandbox.
Trusted renderer for the model's original Python animation program."""
import sys, os, json, runpy, io, subprocess, shutil, math, traceback
from PIL import Image, ImageDraw, ImageFont

W, H = 540, 960
try:
    import cairosvg
except ImportError:
    cairosvg = None

def main():
    mode, design, manifest, target = sys.argv[1:5]
    spec = json.load(open(manifest, encoding="utf8"))
    fps, shots = int(spec["fps"]), spec["shots"]
    assert fps == 24 and 1 <= len(shots) <= 24
    counts = [int(s["frames"]) for s in shots]
    assert all(1 <= n <= 288 for n in counts) and sum(counts) <= 3600
    ns = runpy.run_path(design, run_name="vmv_animation")
    draw = ns["frame"]
    def render(i, t):
        obj = draw(i, max(0, min(1, float(t))))
        if isinstance(obj, str):
            if len(obj) > 2000000:
                raise RuntimeError("Oversized SVG")
            raw = obj.encode("utf8")
            if shutil.which("rsvg-convert"):
                data = subprocess.run(["rsvg-convert","-w",str(W),"-h",str(H)],input=raw,capture_output=True,timeout=15,check=True).stdout
            elif cairosvg is not None:
                data = cairosvg.svg2png(bytestring=raw, output_width=W, output_height=H, unsafe=False)
            else:
                raise RuntimeError("No supported SVG rasterizer in sandbox")
            obj = Image.open(io.BytesIO(data))
        if not isinstance(obj, Image.Image):
            raise TypeError("frame must return an SVG string or PIL.Image")
        im = obj.convert("RGB")
        if im.size != (W,H):
            im = im.resize((W,H), Image.Resampling.LANCZOS)
        return im
    if mode in ("preview", "all"):
        # Three independent samples per scene, printed labels only in review sheets.
        # Preserve readable frames without feeding a giant image back into the model.
        tw, th = 180, 320
        for page, start in enumerate(range(0, len(shots), 4)):
            batch = shots[start:start+4]
            sheet = Image.new("RGB", (3*tw, len(batch)*(th+22)), "#25323d")
            d = ImageDraw.Draw(sheet)
            for j, s in enumerate(batch):
                i = start+j
                for k,t in enumerate((.08,.50,.92)):
                    try:
                        im=render(i,t).resize((tw,th),Image.Resampling.LANCZOS)
                    except Exception as exc:
                        raise RuntimeError(f"Scene {i+1}, t={t}: {exc}") from exc
                    sheet.paste(im,(k*tw,j*(th+22)+22))
                d.text((6,j*(th+22)+4), f"Scene {i+1} | early / middle / late", fill="white")
            sheet.save(target+"_preview_"+str(page)+".jpg" if mode=="all" else target+"_"+str(page)+".jpg", quality=86)
        print("PREVIEW_OK",len(shots),flush=True)
        if mode=="preview":
            return
        target += ".mp4"
    if mode not in ("render","all"):
        raise ValueError("Invalid mode")
    ffmpeg=shutil.which("ffmpeg")
    if ffmpeg is None:
        import imageio_ffmpeg
        ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
    partial=target+".partial.mp4"
    cmd=[ffmpeg,"-nostdin","-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(fps),"-i","pipe:0","-an","-c:v","libx264","-preset","veryfast","-crf","23","-threads","2","-pix_fmt","yuv420p","-movflags","+faststart",partial]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stderr=subprocess.PIPE)
    try:
        for i,n in enumerate(counts):
            for j in range(n):
                try:
                    im=render(i,j/max(1,n-1))
                except Exception as exc:
                    raise RuntimeError(f"Scene {i+1}, frame {j}: {exc}") from exc
                proc.stdin.write(im.tobytes())
        proc.stdin.close()
        error=proc.stderr.read()
        if proc.wait(timeout=40)!=0:
            raise RuntimeError(error.decode("utf8","replace")[-1000:])
        if os.path.getsize(partial)<10000 or os.path.getsize(partial)>48000000:
            raise RuntimeError("Unexpected video size")
        os.replace(partial,target)
        print("RENDER_OK",sum(counts),flush=True)
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait()
        if os.path.exists(partial):
            os.unlink(partial)
if __name__=="__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
