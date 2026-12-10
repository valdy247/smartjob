"""Deterministic VMV quiz production; preserves the approved script and full voice."""
import argparse, json, math, array, wave, subprocess as sp, tempfile, os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from functools import lru_cache
FPS=10; SR=44100; W=720; H=1280
COLORS=[('#FFD54D','#FFEA8A'),('#52D7F0','#A2F1FF'),('#B68AF5','#D9B9FF'),('#FF91B0','#FFD2DE'),('#6DDDB0','#BEF7D9'),('#FFAA63','#FFE0A7'),('#779FFD','#C9DBFF'),('#D88DE9','#F5C7FF')]
@lru_cache(maxsize=128)
def font(n):
    return ImageFont.truetype(os.environ.get('VMV_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),n)
def text(d,x,y,t,n,c='#25213D',stroke=0):
    d.text((x,y),t,font=font(n),fill=c,anchor='mm',stroke_width=stroke,stroke_fill='#25213D')
def panel(d,b):
    x,y,X,Y=b;d.rounded_rectangle((x+7,y+10,X+7,Y+10),radius=30,fill='#25213D');d.rounded_rectangle(b,radius=30,fill='white',outline='#25213D',width=5)
def brain(d,x,y):
    for dx,dy in [(-36,0),(-20,-27),(17,-28),(39,0),(20,22),(-20,22)]:
        d.ellipse((x+dx-27,y+dy-27,x+dx+27,y+dy+27),fill='#FF8DB5',outline='#25213D',width=3)
    d.ellipse((x-30,y-20,x+30,y+30),fill='#FF8DB5')
    for dx in [-19,19]:d.ellipse((x+dx-5,y-4,x+dx+5,y+10),fill='#25213D')
    d.arc((x-12,y+5,x+12,y+24),0,180,fill='#25213D',width=3)
def fit(d,s,center,height,width,size,color='#25213D',stroke=0,x=360):
    if not s:return
    for n in range(size,15,-1):
        ls=[];line=''
        for word in s.split():
            trial=(line+' '+word).strip()
            if line and d.textlength(trial,font=font(n))>width:ls.append(line);line=word
            else:line=trial
        if line:ls.append(line)
        if len(ls)*n*1.23<=height and all(d.textlength(l,font=font(n))<=width for l in ls):break
    else:raise ValueError('Texto demasiado largo para la tarjeta')
    for j,l in enumerate(ls):text(d,x,center+(j-(len(ls)-1)/2)*n*1.23,l,n,color,stroke)
def render(data,voice,cuts,out):
    qs=data['preguntas'];assert len(qs)==3 and len(cuts)==9
    raw=sp.check_output(['ffmpeg','-v','error','-i',str(voice),'-f','s16le','-ac','1','-ar',str(SR),'-'])
    ns=len(raw)//2;actual=ns/SR
    assert abs(cuts[0])<.001 and abs(cuts[-1]-actual)<.25
    indices=[0]+[round(t*SR) for t in cuts[1:-1]]+[ns]
    assert all(a<b for a,b in zip(indices,indices[1:]))
    parts=[raw[a*2:b*2] for a,b in zip(indices,indices[1:])]
    palette=data.get('fondos',[0,1,2]);assert len(palette)==3 and all(isinstance(i,int) and 0<=i<len(COLORS) for i in palette)
    pics=[Image.open(q['imagen']).convert('RGB') for q in qs]
    def base(i,k=0):
        bg,ray=COLORS[palette[i]];im=Image.new('RGB',(W,H),bg);d=ImageDraw.Draw(im);t=k/FPS
        for j in range(12):
            a=j*math.pi/6+t*.035;b=a+.18;d.polygon([(360,600),(360+1500*math.cos(a),600+1500*math.sin(a)),(360+1500*math.cos(b),600+1500*math.sin(b))],fill=ray)
        brain(d,105,175+round(math.sin(t*2)*3));fit(d,data.get('encabezado','PREGUNTAS QUE NUNCA TE HICISTE').upper(),173,105,475,37,'white',3,x=390);return im,d
    def frame(kind,i,k,n):
        im,d=base(i,k)
        if kind=='intro':
            panel(d,(55,340,665,900));fit(d,data.get('intro_pantalla',data['intro']),550,330,540,53);fit(d,data.get('intro_sub','¿Cuántas sabes?'),790,80,540,30)
        elif kind in ('question','timer'):
            panel(d,(65,285,645,355));text(d,360,320,f'PREGUNTA {i+1} / 3',30);panel(d,(55,390,665,745));fit(d,qs[i]['pregunta'],565,300,540,44)
            if kind=='timer':
                left=3-k/FPS;d.line((395,810,425,770,450,780),fill='#25213D',width=12);d.ellipse((445,760,470,785),fill='#FF633E');d.ellipse((270,805,450,985),fill='#25213D');d.arc((280,815,440,975),-90,-90+360*left/3,fill='#FFD54D',width=9);text(d,360,895,f'{left:.1f}'.replace('.',','),55,'white')
        elif kind=='answer':
            panel(d,(55,280,665,825));z=1+.07*k/max(n,1);p=ImageOps.fit(pics[i],(int(590*z),int(525*z)));x=(p.width-590)//2;y=(p.height-525)//2;p=p.crop((x,y,x+590,y+525));mask=Image.new('L',(590,525));ImageDraw.Draw(mask).rounded_rectangle((0,0,589,524),radius=20,fill=255);im.paste(p,(65,290),mask)
            panel(d,(55,855,665,1125));q=qs[i];ex=q.get('explicacion','');fit(d,q['titulo'],905 if ex else 990,80 if ex else 220,550,34,'#17684F');fit(d,ex,1020,155,545,27)
        else:
            panel(d,(55,340,665,950));fit(d,data.get('cierre_pantalla','¿CUÁNTAS ACERTASTE?'),475,180,540,53);text(d,360,665,'? / 3',110,'#A66BE9',2);fit(d,data.get('cierre_sub','Comenta tu resultado'),825,110,540,32)
        return im
    ticks=array.array('h',[0])*(SR*3)
    for t in range(3):
        for j in range(SR//9):ticks[t*SR+j]=int(4600*math.sin(2*math.pi*740*j/SR)*min(1,j/100,(SR//9-j)/220))
    scenes=[];timeline=[];audio=bytearray();frames=0
    def add(kind,i,sound):
        nonlocal frames
        n=math.ceil(len(sound)//2/(SR//FPS));timeline.append({'scene':kind,'round':i+1,'start':frames/FPS,'duration':n/FPS});scenes.append((kind,i,n));frames+=n;audio.extend(sound);audio.extend(b'\0\0'*(n*SR//FPS-len(sound)//2))
    add('intro',0,parts[0]);
    for i in range(3):add('question',i,parts[1+i*2]);add('timer',i,ticks.tobytes());add('answer',i,parts[2+i*2])
    add('outro',2,parts[-1]);assert len(scenes)==11 and len(audio)//2==frames*SR//FPS
    with tempfile.TemporaryDirectory() as td:
        a=Path(td)/'audio.wav'
        with wave.open(str(a),'wb') as f:f.setparams((1,2,SR,0,'NONE','not compressed'));f.writeframes(audio)
        p=sp.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r',str(FPS),'-i','-','-i',str(a),'-vf','fps=30','-c:v','libx264','-preset','veryfast','-crf','19','-threads','1','-filter_threads','1','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-t',str(frames/FPS),'-movflags','+faststart',str(out)],stdin=sp.PIPE)
        try:
            for kind,i,n in scenes:
                for k in range(n):p.stdin.write(frame(kind,i,k,n).tobytes())
            p.stdin.close()
            if p.wait():raise RuntimeError('Falló FFmpeg')
        except BaseException:
            p.kill();p.wait();raise
    out.with_suffix('.timeline.json').write_text(json.dumps({'duration':frames/FPS,'sourceAudioSeconds':actual,'scenes':timeline},ensure_ascii=False,indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--input',type=Path,required=True);p.add_argument('--voice',type=Path,required=True);p.add_argument('--cuts',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args();render(json.loads(a.input.read_text()),a.voice,json.loads(a.cuts.read_text()),a.out)
