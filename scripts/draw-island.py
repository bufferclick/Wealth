#!/usr/bin/env python3
"""Draw the island from authored pixel shapes, tile palettes and seeded textures.

Run with Python and Pillow. No source images are used.
"""
from pathlib import Path
from random import Random
from PIL import Image, ImageChops, ImageDraw, ImageFilter

W, H = 768, 512
rng = Random(7262)
sea = '#137780'
image = Image.new('RGB', (W,H), sea)
d = ImageDraw.Draw(image)

def poly(points, fill): d.polygon(points, fill=fill)
def rect(x,y,w,h,c): d.rectangle((x,y,x+w-1,y+h-1),fill=c)
def line(points,color,w=1): d.line(points,fill=color,width=w)
def ellipse(box,fill): d.ellipse(box,fill=fill)
def mask_for(points):
    m=Image.new('L',(W,H)); ImageDraw.Draw(m).polygon(points,fill=255); return m

shore=[(83,228),(101,203),(109,176),(134,167),(139,143),(170,131),(178,107),(204,97),(226,106),(249,92),(279,96),(303,75),(344,78),(363,92),(400,87),(419,72),(451,83),(472,99),(509,91),(529,108),(557,108),(565,127),(603,128),(618,149),(646,157),(640,181),(666,205),(653,234),(675,249),(679,276),(657,294),(662,315),(634,327),(621,355),(592,357),(587,378),(554,389),(529,383),(507,407),(468,405),(445,422),(408,413),(378,426),(344,419),(322,400),(285,410),(261,398),(230,412),(204,398),(183,399),(160,380),(131,367),(128,345),(106,336),(111,314),(87,301),(92,279),(73,262)]
# Quantised coast and concentric shallow-water bands.
shore=[(x//3*3,y//3*3) for x,y in shore]
coast=mask_for(shore)
for reach,color in [(47,'#19868b'),(33,'#209697'),(23,'#2da5a0'),(15,'#4dbdb2'),(9,'#76d0bd')]:
    image.paste(color,(0,0,W,H),coast.filter(ImageFilter.MaxFilter(reach)))
for _ in range(370):
    x=rng.randrange(3,W-16);y=rng.randrange(4,H-5)
    if coast.getpixel((x,y)) or rng.random()<.32:continue
    color=rng.choice(['#218792','#489da0','#2d9398','#69b2ae','#0e6978'])
    n=rng.randrange(2,11); rect(x,y,n,1,color)
    if n>=6 and rng.random()<.55:rect(x+2,y-1,3,1,color)
# A light foamy rim and five pixels of visible earth under the coast.
foam=coast.filter(ImageFilter.MaxFilter(5)); image.paste('#9fe6cf',(0,0,W,H),foam)
image.paste('#987653',(0,0,W,H),coast)
sand=ImageChops.offset(coast,0,-5); image.paste('#d9ae6f',(0,0,W,H),sand)
inner=sand.filter(ImageFilter.MinFilter(19)); image.paste('#efcc8a',(0,0,W,H),inner)
grass=sand.filter(ImageFilter.MinFilter(29));image.paste('#518249',(0,0,W,H),grass)
field=ImageChops.offset(grass.filter(ImageFilter.MinFilter(7)),0,-3);image.paste('#83aa53',(0,0,W,H),field)
# Hand-authored tile motif variants, gently dithered with a seeded placement.
for y in range(2,H-2,5):
    for x in range(3,W-3,6):
        x1=x+rng.randrange(-2,3);y1=y+rng.randrange(0,3)
        if field.getpixel((x1,y1)) and field.getpixel((x1+2,y1+2)):
            if rng.random()<.52:
                c=rng.choice(['#74974b','#8eb659','#93b85e','#71964a','#87ad54'])
                rect(x1,y1,2,1,c)
                if rng.random()<.25:rect(x1+1,y1+1,1,1,c)
        elif inner.getpixel((x1,y1)) and not grass.getpixel((x1,y1)) and rng.random()<.35:
            rect(x1,y1,2,1,rng.choice(['#d6b476','#f8d99a','#ceaa70']))
# The sand lanes have a raised dark edge and inset highlights.
places=[(384,236),(554,143),(553,338),(212,148),(202,338)]
lanes=[[(212,164),(245,185),(271,193),(306,192),(342,213),(384,254)],[(384,254),(423,215),(462,201),(490,177),(523,168),(554,160)],[(384,254),(419,283),(442,301),(488,304),(517,327),(553,350)],[(384,254),(349,287),(324,302),(285,309),(262,332),(227,342),(202,353)]]
for pts in lanes:
    line(pts,'#627944',13);line(pts,'#c69e61',10);line([(x,y-2) for x,y in pts],'#e3c17d',7)
    for (x,y),(bx,by) in zip(pts,pts[1:]):
        for q in range(1,max(abs(bx-x),abs(by-y)),6):
            f=q/max(abs(bx-x),abs(by-y));px=int(x+f*(bx-x));py=int(y+f*(by-y));rect(px,py+rng.choice([-1,0,1]),2,1,'#f3d291')

def stone(x,y,s=1):
    poly([(x-4*s,y),(x-2*s,y-4*s),(x+3*s,y-5*s),(x+6*s,y-1*s),(x+4*s,y+2*s),(x-2*s,y+2*s)],'#546e58')
    poly([(x-4*s,y-1*s),(x-1*s,y-5*s),(x+3*s,y-5*s),(x+5*s,y-2*s),(x+1*s,y)],'#a6b79a')
    rect(x-1*s,y-4*s,2*s,1*s,'#d2cba4')

def tree(x,y,s,kind):
    ellipse((x-9*s,y-3*s,x+11*s,y+3*s),'#64864a')
    rect(x-2*s,y-10*s,4*s,11*s,'#725536');rect(x-1*s,y-9*s,1*s,8*s,'#bb8b51')
    colors=[('#31583c','#407243','#568f4a','#8cb958'),('#2d5544','#2e7050','#459b60','#7cbc6e'),('#3b6044','#526d3d','#799745','#a8b258')][kind]
    for level,(dx,dy,sz) in enumerate([(0,-10,8),(0,-15,9),(-3,-19,7),(0,-23,5)]):
        cx,cy=x+dx*s,y+dy*s; r=sz*s
        poly([(cx-r,cy),(cx-r+2*s,cy-4*s),(cx+r-2*s,cy-5*s),(cx+r,cy),(cx+r-2*s,cy+3*s),(cx-r+3*s,cy+3*s)],colors[level])
    rect(x-3*s,y-25*s,4*s,s,colors[3]);rect(x-5*s,y-19*s,2*s,s,'#a5c367')

# Woodland clusters frame the stations and leave the lanes clear.
for x,y,s,k in sorted([(116,257,1,1),(125,242,1,0),(147,216,1,0),(157,204,1,1),(144,306,1,0),(171,295,1,2),(163,284,1,1),(185,271,1,0),(170,356,1,0),(163,369,1,2),(246,380,1,0),(255,388,1,1),(273,374,1,1),(291,383,1,0),(312,365,1,1),(341,382,1,0),(465,379,1,0),(482,359,1,0),(487,369,1,1),(605,321,1,1),(621,303,1,0),(638,277,1,0),(623,267,1,1),(609,279,1,2),(646,245,1,0),(633,223,1,0),(616,218,1,1),(610,205,1,1),(573,223,1,0),(560,230,1,1),(596,171,1,2),(605,163,1,0),(488,123,1,0),(496,135,1,1),(477,143,1,0),(452,115,1,2),(435,107,1,0),(429,125,1,0),(394,123,1,0),(333,116,1,0),(318,121,1,1),(302,137,1,0),(321,148,1,2),(274,133,1,0),(264,151,1,1),(258,160,1,0),(168,162,1,2),(149,179,1,1),(214,214,1,0),(224,222,1,1),(290,242,1,0),(267,264,1,1),(249,267,1,0),(512,251,1,0),(535,242,1,1),(526,266,1,2)],key=lambda t:t[1]):tree(x,y,s,k)
for x,y in [(130,275),(179,185),(261,212),(325,182),(318,240),(319,265),(279,338),(298,349),(370,358),(414,374),(464,331),(503,285),(527,280),(587,252),(652,274),(589,358),(435,153),(476,170),(369,145),(244,124),(567,109)]: stone(x,y)
for x,y in [(284,181),(292,181),(320,207),(198,231),(182,245),(182,291),(176,372),(250,366),(335,331),(340,339),(365,327),(410,338),(447,352),(492,341),(530,357),(601,286),(599,292),(591,204),(553,200),(492,161),(404,159),(380,147),(350,165),(300,160),(161,268),(233,253),(416,193),(459,254),(462,263)]:
    for dx,dy in [(0,0),(3,-2),(-4,3)]:
        rect(x+dx,y+dy,1,3,'#4f7e47');rect(x+dx,y+dy,2,1,rng.choice(['#f2d480','#f8e6ab','#f2a8a1']))

def paved(x,y,palette):
    bright,mid,dark=palette
    poly([(x-43,y-14),(x-31,y-26),(x+31,y-26),(x+43,y-14),(x+43,y+13),(x+30,y+24),(x-30,y+24),(x-43,y+13)],dark)
    poly([(x-41,y-15),(x-30,y-24),(x+30,y-24),(x+41,y-15),(x+41,y+10),(x+29,y+20),(x-29,y+20),(x-41,y+10)],mid)
    for yy in [-15,-5,5,15]:
        span=25 if yy==15 else 34
        line([(x-span,y+yy),(x+span,y+yy)],bright)
        for xx in range(-span+4,span,11):rect(x+xx+(3 if yy%2 else 0),y+yy,1,3,bright)

def bank(x,y):
    paved(x,y+9,('#e0dfaa','#b6b476','#748954'))
    poly([(x-33,y-7),(x+29,y-7),(x+38,y+2),(x+29,y+13),(x-25,y+13),(x-39,y+6)],'#788758')
    rect(x-29,y-20,57,29,'#ebdba5');rect(x+20,y-20,8,29,'#b9aa72');rect(x-27,y-19,52,3,'#a7ab7b')
    for dx in [-22,-12,13,22]:
        rect(x+dx,y-17,4,23,'#f8e4b6');rect(x+dx-1,y+5,6,3,'#f5e6b9')
    rect(x-7,y-16,14,24,'#295345');rect(x-4,y-14,7,19,'#548b5b');rect(x+1,y-4,3,2,'#e7c778')
    poly([(x-36,y-19),(x-8,y-44),(x+10,y-44),(x+38,y-19)],'#30634d')
    poly([(x-31,y-22),(x-8,y-42),(x+8,y-42),(x+31,y-22)],'#6db47b')
    for sy in range(4,19,4): line([(x-8-sy,y-42+sy),(x+8+sy,y-42+sy)],'#8fca85')
    rect(x-34,y-21,69,3,'#b3d984');rect(x-34,y-18,69,2,'#32624a')
    rect(x-13,y+8,26,3,'#d9cc98');rect(x-16,y+11,32,3,'#f0dea7');rect(x-14,y+14,28,2,'#a7a771')
    rect(x-5,y-35,10,9,'#396c53');rect(x-2,y-34,4,7,'#d6db8c');rect(x-4,y-31,8,2,'#d6db8c')

def crystal(x,y,w,h,p):
    dark,main,light,tip=p
    poly([(x-w,y),(x-w,y-h+6),(x,y-h),(x+w,y-h+6),(x+w,y-2),(x+1,y+2)],dark)
    poly([(x-w+2,y-1),(x-w+2,y-h+7),(x,y-h),(x,y-1)],main)
    poly([(x,y-h),(x+w-1,y-h+7),(x,y-h+12),(x-w+2,y-h+7)],light)
    rect(x-1,y-h+3,1,max(2,h//3),tip);rect(x+2,y-h+12,2,2,light)

bank(*places[0]); x,y=places[1];paved(x,y+8,('#f0cf83','#d5ad62','#9d854b'))
for i,(ww,hh) in enumerate([(50,10),(39,10),(28,13),(17,14)]):
    yy=y+9-i*9;rect(x-ww//2,yy-hh,ww,hh,'#a06a35');rect(x-ww//2,yy-hh,ww-4,hh-3,'#d79742');rect(x-ww//2,yy-hh,ww,3,'#ffe29a');rect(x-ww//2+4,yy-hh+4,ww-12,2,'#f4bf60')
rect(x-4,y-29,8,8,'#f6d479');rect(x-1,y-32,2,13,'#fff4b2')
for x,y,palette,gem in [(553,338,('#9cdbc0','#67ad88','#4f8467'),('#246b61','#48a884','#7ee2ad','#c8f5b8')),(212,148,('#cbe4da','#8cb8ae','#5b8c82'),('#2d718c','#58a8b6','#8adddc','#e1fff0')),(202,338,('#e3bddc','#bc93bb','#7e6687'),('#795189','#ab78af','#daa6d9','#ffe1ec'))]:
    paved(x,y+7,palette)
    crystal(x-18,y+7,7,24,gem);crystal(x+16,y+9,8,27,gem);crystal(x-2,y+2,12,41,gem);crystal(x-8,y+12,6,16,gem);crystal(x+27,y+7,4,13,gem)
# A few sea rocks beyond the shore and glints in the open water.
for x,y,s in [(61,179,1),(695,347,2),(49,322,1),(695,142,1),(85,412,1),(642,420,1),(726,202,1),(331,53,1)]:
    ellipse((x-8*s,y-3,x+10*s,y+5),'#269696');stone(x,y,s)

out=Path(__file__).resolve().parents[1]/'assets/game/island.png'
image.save(out,optimize=True)
