# VMV approved recurring outro, Spanish, 9:16. Deterministic original SVG.
import math,random
from xml.sax.saxutils import escape
NARRATION="Y si llegaste hasta aquí, no te vayas sin seguirme… porque el algoritmo podría no volver a mostrarnos juntos jamás."
INK="#293842"
def f(x):return f"{x:.2f}"
def clamp(t):return min(1,max(0,t))
def ease(t):t=clamp(t);return t*t*(3-2*t)
def R(x,y,w,h,c,r=0,s="none",sw=1):return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{r}" fill="{c}" stroke="{s}" stroke-width="{sw}"/>'
def E(x,y,rx,ry,c,s="none",sw=1):return f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx)}" ry="{f(ry)}" fill="{c}" stroke="{s}" stroke-width="{sw}"/>'
def P(d,c="none",s=INK,sw=2):return f'<path d="{d}" fill="{c}" stroke="{s}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>'
def G(x,y,k,s,rot=0):return f'<g transform="translate({f(x)} {f(y)}) rotate({f(rot)}) scale({f(k)})">{s}</g>'
def fade(s,a):return f'<g opacity="{f(clamp(a))}">{s}</g>'
def text(x,y,label,size=17,color=INK,weight="bold"):return f'<text x="{x}" y="{y}" font-family="DejaVu Sans,sans-serif" font-size="{size}" font-weight="{weight}" fill="{color}">{escape(label)}</text>'
DEFS="""<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8395b1"/><stop offset=".53" stop-color="#e1abb0"/><stop offset="1" stop-color="#fbd29d"/></linearGradient>
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ba8a8"/><stop offset="1" stop-color="#4d818a"/></linearGradient>
<linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4c19a"/><stop offset="1" stop-color="#bd9273"/></linearGradient>
<linearGradient id="phone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#354651"/><stop offset="1" stop-color="#172a35"/></linearGradient>
<linearGradient id="shirt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fa9a5"/><stop offset="1" stop-color="#4b7981"/></linearGradient>
<clipPath id="screen"><rect x="13" y="13" width="194" height="340" rx="17"/></clipPath>
</defs>"""
def heart(x,y,k,c="#e45e68",outline="none"):
 return G(x,y,k,P("M0 10 C-23 -6 -22 -24 -9 -24 C-3 -24 0 -20 0 -15 C4 -26 20 -27 22 -13 C24 -4 13 4 0 15 Z",c,outline,1.6))
def beach(t):
 s=R(-1000,-1000,2540,1800,"url(#sky)")+E(388,326,57,57,"#ffdfad")
 # Long horizontal, slowly animated coastal wave layers.
 s+=R(-1000,370,2540,275,"url(#sea)")
 for j in range(7):
  y=388+j*27
  x=math.sin(t*math.tau+j*1.4)*13
  s+=P(f"M{-1000+x} {y} Q-700 {y-7} -400 {y} T200 {y} T800 {y} T1400 {y}","none",["#c5d0c4","#9bbdb7","#e6cba8"][j%3],2+j*.3)
 for j in range(8):
  yy=387+j*15;ww=30+j*12;xx=388+math.sin(j*2+t*4)*8
  s+=R(xx-ww/2,yy,ww,2.4,"#f7d9ab",2)
 s+=P("M-1000 550 Q-320 500 60 585 Q340 660 800 520 L1540 480 V2000 H-1000Z","url(#sand)","none")
 for j in range(3):
  y=j*14; a=math.sin(t*math.tau+j)*5
  s+=P(f"M-1000 {553+y} Q-320 {501+y+a} 60 {585+y} Q340 {659+y+a} 800 {520+y} L1540 {480+y}","none","#e8debd",2.5)
 rng=random.Random(81)
 for i in range(53):
  x=rng.randrange(-250,810);y=rng.randrange(650,1100);s+=E(x,y,rng.uniform(1,5),rng.uniform(.5,2),"#ad876d")
 for i in range(3):
  x=40+i*60+t*35;y=145+i*18
  s+=P(f"M{x-11} {y} Q{x-4} {y-7} {x} {y} Q{x+5} {y-7} {x+12} {y}","none","#5c6a7e",1.8)
 return s
def seated(t):
 # Full body in a relaxed cross-legged pose on the sand, facing the ocean at three quarters.
 s=E(230,783,140,23,"#a7826b")
 s+=P("M150 742 Q111 738 102 762 Q102 784 152 787 L230 777 Q255 774 263 753 L200 727Z","#425d69",INK,3)
 s+=P("M223 721 Q261 706 302 730 L338 756 Q351 774 321 781 L242 778 Q209 773 191 750Z","#587582",INK,3)
 s+=P("M119 763 Q101 761 89 775 Q84 786 100 790 L148 788 Q159 783 152 773Z","#d39b79",INK,2)
 s+=P("M306 771 Q334 765 356 777 Q369 792 348 795 L305 791 Q297 784 306 771Z","#d39b79",INK,2)
 s+=P("M190 574 Q155 601 155 658 L165 735 Q204 757 269 735 L276 656 Q278 604 240 576Z","url(#shirt)",INK,3)
 s+=P("M190 588 Q210 605 240 583","none","#c3d5c0",3)
 s+=P("M180 672 Q191 690 181 727 M258 671 Q245 695 252 732","none","#426e77",2)
 s+=P("M202 554 L201 580 Q220 596 239 579 L240 553Z","#d49d7d",INK,2)
 s+=E(220,519,45,51,"#dca786",INK,3)
 s+=P("M177 522 Q167 491 190 471 Q216 450 247 475 Q274 489 263 516 L253 523 Q250 500 239 494 Q212 515 184 507 L185 528Z","#454047",INK,2)
 s+=E(258,528,8,12,"#dca786",INK,1.7)
 s+=P("M251 523 Q257 525 252 534 M236 537 Q242 542 249 538","none","#9d695c",1.5)
 s+=E(238,517,2,2.8,INK)+P("M232 511 Q238 507 244 511","none",INK,1.5)
 # Arms rest near the lap. Thumb makes a small genuine press.
 q=ease((t-.12)/.1)*(1-ease((t-.28)/.09))
 s+=P("M266 611 Q277 616 290 655 L324 681 Q332 692 322 699 Q313 706 303 698 L269 680 Q248 662 249 633Z","#dca786",INK,2.8)
 s+=G(320,663,0.42,phone(0,False,False),-18)
 s+=P(f"M174 622 Q157 649 180 679 L{286+q*6:.1f} {692-q*6:.1f} Q302 694 301 683 L207 657 L192 626Z","#dca786",INK,2.6)
 return s
def phone(t,liked,followed):
 # Clear generic social-video UI, not a real account or copied logo.
 s=R(0,0,220,368,"url(#phone)",27,INK,3)+R(13,13,194,340,"#f6ecd8",17)
 screen=R(13,13,194,340,"#f4ebd8")
 screen+=R(24,42,172,197,"#9ab0aa",12)+R(24,42,172,90,"#9bb3b3",11)+E(155,81,22,22,"#f5c98d")
 screen+=P("M24 157 Q65 119 111 160 T196 143 V239 H24Z","#a79870","none")
 screen+=R(24,173,172,66,"#707f73")+P("M24 193 H85 V145 H137 V200 H196","none","#d9c9a1",12)
 screen+=P("M24 193 H85 V145 H137 V200 H196","none","#394747",5)
 screen+=E(45,268,12,12,"#648a88")+E(45,265,4,4,"#f1d4a6")+P("M37 277 Q45 268 53 277","#f1d4a6","none")
 screen+=R(65,260,71,6,"#657b7d",3)+R(65,271,43,4,"#b2b7aa",2)
 screen+=heart(175,270,.55,"#e45e68" if liked else "none","#e45e68" if liked else "#566c72")
 screen+=R(28,296,164,40,"#d96a66" if not followed else "#688d89",10)
 screen+=text(84 if not followed else 66,321,"Seguir" if not followed else "Siguiendo",16,"#fff5e2")
 s+=f'<g clip-path="url(#screen)">{screen}</g>'
 s+=R(82,17,56,7,"#233541",4)+R(80,342,60,4,"#b6b4a4",2)
 return s
def palm(t,liked,followed):
 # Over-the-shoulder close-up: phone lies in one hand, other index moves to heart then follow.
 s=P("M55 960 Q35 830 79 758 L128 643 Q134 627 152 633 L191 666 L201 777 L184 960Z","#d6a181",INK,3)
 s+=P("M92 817 Q125 789 163 796 L183 960 H75Z","#698f92",INK,3)
 s+=P("M144 674 Q123 622 135 587 Q144 568 156 579 L168 643 L182 659Z","#e0b08d",INK,2)
 s+=G(125,293,1.35,phone(t,liked,followed),-5)
 # Phone coordinates under the rotation: heart around (393,636), follow around (312,706).
 # Two taps with held pauses rather than exaggerated bouncing.
 a=ease((t-.22)/.13);b=ease((t-.47)/.13);c=ease((t-.69)/.14)
 x=478+(385-478)*a+(308-385)*b+(455-308)*c
 y=775+(637-775)*a+(703-637)*b+(807-703)*c
 s+=P(f"M540 960 L439 960 Q425 866 407 815 Q389 779 {x-9:.1f} {y+24:.1f} L{x-15:.1f} {y+5:.1f} Q{x-22:.1f} {y-7:.1f} {x-11:.1f} {y-14:.1f} Q{x:.1f} {y-20:.1f} {x+8:.1f} {y-8:.1f} L{x+37:.1f} {y+33:.1f} Q498 768 540 814Z","#dca786",INK,3)
 s+=P(f"M{x-11:.1f} {y-4:.1f} Q{x-5:.1f} {y-10:.1f} {x+1:.1f} {y-6:.1f}","none","#ac7869",2)
 for when,cx,cy in ((.35,393,636),(.60,307,703)):
  q=(t-when)/.20
  if 0<=q<=1:
   s+=fade(E(cx,cy,12+28*q,12+28*q,"none","#fff1c8",2.7),1-q)
   if when==.35:
    for j in range(4):
     u=(q+j*.12)%1
     s+=fade(heart(cx+(j-1.5)*24*u,cy-12-72*u,.20+.08*math.sin(u*math.pi)),1-u)
 return s
def frame(t):
 t=clamp(t)
 # Establish the seaside, cut to an unambiguous phone close-up, return to wide sunset.
 if t<.25:
  q=t/.25;s=beach(t)+seated(q)
  k=1+.045*ease(q);s=G(270*(1-k),480*(1-k),k,s)
 elif t<.78:
  q=(t-.25)/.53;s=beach(t)+fade(R(-100,-100,740,1160,"#f2cc9f"),.14)+palm(q,q>=.35,q>=.60)
 else:
  q=(t-.78)/.22;s=beach(t)+seated(1)
  k=1-.10*ease(q);s=G(270*(1-k),480*(1-k),k,s)
  s+=fade(heart(316,437,.48),1-ease(q))
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 960" width="540" height="960">'+DEFS+s+'</svg>'
