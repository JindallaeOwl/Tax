from PIL import Image
for k in range(4):
    a=Image.open(f'bake/ex{k}.ppm');b=Image.open(f'bake/pf{k}.ppm')
    if k==3:a=a.resize((1024,1024),Image.BOX);b=b.resize((1024,1024),Image.BOX)
    w,h=a.size;o=Image.new('RGB',(w,h*2));o.paste(a,(0,0));o.paste(b,(0,h))
    n=['lightA','lightB','density','motion'][k]
    if k==2: o.save(f'game/tex/{n}.webp',lossless=True,quality=100,method=5,exact=True)
    elif k==3: o.save(f'game/tex/{n}.webp',lossless=True,quality=100,method=5,exact=True)
    else: o.save(f'game/tex/{n}.jpg',quality=88,subsampling=0)
# preview
def pv(p):
    d=Image.open(f'bake/{p}2.ppm').split();l=Image.open(f'bake/{p}0.ppm').split()
    import numpy as np
    al=np.asarray(d[0])/255.;t=np.asarray(d[1])/255.;A=np.asarray(Image.open(f'bake/{p}0.ppm'))/255.
    L=(A[...,0]**2*.9+A[...,2]**2*.5)[...,None]*np.array([.5,.45,.4]);e=np.clip(t[...,None]**2*np.array([9,3,.7]),0,1)
    im=L*al[...,None]+e+(1-al[...,None])*np.array([.55,.42,.3]);return Image.fromarray((np.clip(im,0,1)**.45*255).astype('uint8')).resize((900,900))
o=Image.new('RGB',(1800,900));o.paste(pv('ex'),(0,0));o.paste(pv('pf'),(900,0));o.save('bake/preview.png')
