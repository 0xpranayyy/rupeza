import sys;sys.path.insert(0,'.')
from ribbon import *
from t2lib import *
which=sys.argv[1]
def lights(k=1):
    light((-4,-5,5),3,820*k);light((5,-3,1),1.4,300*k,sy=5);light((0,3,5),4,520*k);light((-3,-3,-5),4,110*k,'#FF9ACB');light((1,-8,2),3,140*k)
WHITE=lambda:mat('w','#F7F3EF',.05,.28,.6)
def rb(dz,ph,w,st,y=.9,amp=.8,slope=1.4,tw=1.0):
    return ribbon(lambda u:(-3.6+7.2*u,.45*math.sin(u*6+ph)+y,dz+amp*math.sin(u*5.2+ph)+slope*(u-.5)),w,st,twist=lambda u:tw*math.sin(u*6.5+ph+.6),fold=.09,phase=ph,metal=.45,rough=.27)
def smooth(o):
    for p in o.data.polygons:p.use_smooth=True
    return o
def tube(m,r,R,z):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=160,minor_segments=48,rotation=(math.pi/2,0,0),location=(0,0,z));return setmat(smooth(bpy.context.object),m)
def group(objs,rot,loc=(0,0,0),k=1):
    e=bpy.data.objects.new('g',None);bpy.context.collection.objects.link(e)
    for o in objs:o.parent=e
    e.rotation_euler=tuple(math.radians(a) for a in rot);e.location=loc;e.scale=(k,k,k)
def check(m,k,loc):
    c=bpy.data.curves.new('ck','CURVE');c.dimensions='3D';s=c.splines.new('POLY');P=[(-.42,.02),(-.12,-.28),(.45,.32)];s.points.add(2)
    for q,p in zip(s.points,P):q.co=(p[0]*k,0,p[1]*k,1)
    c.bevel_depth=.085*k;c.bevel_resolution=8;c.use_fill_caps=True;o=bpy.data.objects.new('ck',c);bpy.context.collection.objects.link(o);o.location=loc;c.materials.append(m);out=[o]
    for p in P:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.085*k,location=(loc[0]+p[0]*k,loc[1],loc[2]+p[1]*k),segments=32,ring_count=16);out.append(setmat(smooth(bpy.context.object),m))
    return out
W,H=780,900
if which=='hero':
    reset(W,H,72);lights();rb(0,0,1.5,EMBER,y=.55,amp=.9,slope=1.5);rb(-.95,1.3,1.15,SUN,y=.65,amp=.9,slope=1.5);coinA((-10,0,24),(.2,-1.1,.2),1.0);cam((0,-9.5,.2),(0,0,.05),62)
if which=='lock':
    reset(W,H,72);lights();rb(-.5,2.2,1.3,SUN,y=1.3)
    st=mat('s','#F1F1F3',1,.14);b=rounded(1.9,1.5,.42,.85,mat('b','#FF4417',.55,.26,.8),.14);b.location=(0,0,-.35);o=[b,tube(st,.15,.56,.5)]
    for x in(-.56,.56):
        bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=.15,depth=.6,location=(x,0,.22));o.append(setmat(smooth(bpy.context.object),st))
    bpy.ops.mesh.primitive_cylinder_add(vertices=128,radius=.36,depth=.1,rotation=(math.pi/2,0,0),location=(0,-.43,-.35));p=bpy.context.object;bevel(p,.025);o.append(setmat(p,st))
    dk=mat('d','#241512',.2,.35);bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=.095,depth=.05,rotation=(math.pi/2,0,0),location=(0,-.475,-.29));o.append(setmat(bpy.context.object,dk))
    k=rounded(.085,.24,.04,.05,dk,.01);k.location=(0,-.475,-.42);o.append(k)
    group(o,(-8,0,24),(.05,-1,.1),1.12);cam((0,-9.5,.2),(0,0,.05),62)
if which=='payee':
    reset(W,H,72);lights();rb(-.35,3.6,1.35,EMBER,y=1.4)
    o=[rounded(1.9,2.35,.34,.2,WHITE(),.07)];ink=mat('k','#1B1918',.1,.4)
    import random;random.seed(11);n=17;u=1.36/n;x0=-.68;z0=-.36
    def cell(i,j,w=1,m=ink,d=.03,r=.3):
        c=rounded(u*w*.98,u*w*.98,u*w*r,d,m,.004,6);c.location=(x0+(i+w/2)*u,-.115,z0+(j+w/2)*u);o.append(c);return c
    fin=[(0,0),(0,n-5),(n-5,n-5)]
    for a,b in fin:
        cell(a,b,5,ink,.03,.28);c=cell(a+.8,b+.8,3.4,WHITE(),.045,.25);cell(a+1.5,b+1.5,2,ink,.06,.3)
    for i in range(n):
        for j in range(n):
            if any(a-1<=i<=a+5 and b-1<=j<=b+5 for a,b in fin) or (6<=i<=10 and 6<=j<=10) or random.random()<.5:continue
            cell(i,j)
    k=mark(mat('m','#FF4417',.5,.3),.0088,.06,-.13);k.location.z=z0+n/2*u;o.append(k)
    for w,z,cx in((.95,-.66,-.205),(.6,-.86,-.38)):
        c=rounded(w,.1,.05,.03,mat('l','#D9D2CB',0,.5),.005);c.location=(cx,-.115,z);o.append(c)
    bpy.ops.mesh.primitive_cylinder_add(vertices=160,radius=.44,depth=.2,rotation=(math.pi/2,0,0),location=(.88,-.3,-.98));p=bpy.context.object;bevel(p,.06);o.append(setmat(p,mat('g','#17B25A',.55,.26,.8)));o+=check(mat('cw','#FFFFFF',.1,.25,.5),.5,(.88,-.42,-.98))
    group(o,(-7,0,26),(0,-1,.12),1.0);cam((0,-9.5,.2),(0,0,.05),62)
if which=='device':
    reset(W,H,72);lights();rb(-.45,1.0,1.3,SUN,y=1.5)
    fr=mat('fr','#C9C9CD',1,.2);o=[rounded(1.42,2.75,.3,.2,fr,.06)];g=rounded(1.32,2.65,.26,.04,mat('gl','#141313',.1,.12,1),.01);g.location=(0,-.095,0);o.append(g)
    d=rounded(.36,.1,.05,.03,mat('x','#050505',0,.3),.005);d.location=(0,-.115,1.17);o.append(d);k=mark(mat('m','#FF4417',.4,.3,**{'Emission Color':srgb('#FF4417'),'Emission Strength':.7}),.015,.03,-.12);k.location.z=.1;o.append(k)
    group(o,(-7,0,26),(-.3,-.7,.2),1.0)
    sm=rounded(.92,1.2,.14,.07,mat('sim','#FF7CC0',.45,.28,.7),.02);ch=rounded(.5,.54,.1,.05,mat('au','#FFC45A',1,.22),.012);ch.location=(0,-.05,-.12);o=[sm,ch];ln=mat('ln','#A86A12',.8,.35)
    for w,h,x,z in((.5,.018,0,-.02),(.5,.018,0,-.22),(.018,.54,-.09,-.12),(.018,.54,.09,-.12)):
        l=rounded(w,h,.008,.02,ln,.002,3);l.location=(x,-.074,z);o.append(l)
    group(o,(-10,-14,-20),(.78,-1.75,-.72),.92);cam((0,-9.5,.2),(0,0,.05),62)
def sweep(p0,p1,p2,p3,w,st,ph,tw=1.0,y=1.):
    B=lambda u:[(1-u)**3*a+3*u*(1-u)**2*b+3*u*u*(1-u)*c+u**3*d for a,b,c,d in zip(p0,p1,p2,p3)]
    return ribbon(lambda u:(B(u)[0],y+.45*math.sin(u*6+ph),B(u)[1]),w,st,twist=lambda u:tw*math.sin(u*6.2+ph),fold=.09,phase=ph,metal=.45,rough=.27)
if which=='card':
    reset(1080,680,80);lights(1.0)
    sweep((-1.6,-3.2),(1.2,-2.6),(.2,1.2),(4.6,2.2),1.5,EMBER,.2);sweep((.6,-3.4),(2.6,-2.0),(1.6,.2),(5,.6),1.25,SUN,1.5,y=.5)
    cam((0,-10,0),(0,0,0),50)
if which=='flow':
    reset(1170,760,80);lights()
    ribbon(lambda u:(-4.6+9.2*u,1+.5*math.sin(u*7+.4),.55*math.sin(u*5.6+.5)+1.5*(u-.5)),1.35,EMBER,twist=lambda u:1.05*math.sin(u*7+.9),fold=.09,phase=.5,metal=.45,rough=.27)
    ribbon(lambda u:(-4.6+9.2*u,.6+.5*math.sin(u*7+2),-.45+.6*math.sin(u*5.2+2)+1.2*(u-.5)),1.0,SUN,twist=lambda u:1.05*math.sin(u*7+2.2),fold=.09,phase=1.8,metal=.45,rough=.27)
    cam((0,-9.5,0),(0,0,0),50)
if which.startswith('spin'):
    a,b=map(int,which[4:].split('-'))
    s=reset(300,300,40);studio();r=coinA((0,0,0));cam((0,-7,.0),lens=106)
    for i in range(a,b):r.rotation_euler=(math.radians(-6),0,math.radians(i*180/30));render(f'out/spin{i:02d}.png')
    sys.exit()
if which=='grey':
    reset(300,300,48);studio();c=coin(mat('f','#3A3938',.85,.34,.4),mat('r','#B9B7B4',1,.22),mat('i','#DAD8D5',.75,.3));c.rotation_euler=(math.radians(-6),0,0);cam((0,-7,0),lens=106)
render(f'out/{which}.png')
