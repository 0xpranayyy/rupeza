import bpy,math,sys
from mathutils import Vector
def srgb(h,a=1):
    h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(a,)
def reset(w,h,spp=96,env=0.25,view='AgX',look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=spp;s.cycles.use_denoising=True;s.cycles.device='CPU'
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.film_transparent=True
    s.view_settings.view_transform=view
    try:s.view_settings.look=look
    except Exception:pass
    s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
    wd=bpy.data.worlds.new('w');s.world=wd;wd.use_nodes=True
    bg=wd.node_tree.nodes.get('Background') or wd.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value=(1,1,1,1);bg.inputs[1].default_value=env
    return s
def mat(name,color,metal=0,rough=.4,coat=0,**k):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=srgb(color);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.08
    for a,v in k.items():b.inputs[a].default_value=v
    return m
def light(loc,size,power,color='#FFFFFF',at=(0,0,0),sy=None):
    l=bpy.data.lights.new('l','AREA');l.energy=power;l.color=srgb(color)[:3];l.size=size
    if sy:l.shape='RECTANGLE';l.size_y=sy
    o=bpy.data.objects.new('l',l);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def cam(loc,at=(0,0,0),lens=70):
    c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.camera=o;return o
def bevel(o,w,seg=6,angle=.6):
    m=o.modifiers.new('b','BEVEL');m.width=w;m.segments=seg;m.limit_method='ANGLE';m.angle_limit=angle
    for p in o.data.polygons:p.use_smooth=True
def setmat(o,m):o.data.materials.clear();o.data.materials.append(m);return o
def rounded(w,h,r,d,m,b=.04,n=16):
    """rounded-rectangle slab in the XZ plane facing -Y"""
    c=bpy.data.curves.new('r','CURVE');c.dimensions='2D';sp=c.splines.new('POLY');pts=[]
    for cx,cy,a in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(n+1):
            t=math.radians(a+90*i/n);pts.append((cx+r*math.cos(t),cy+r*math.sin(t)))
    sp.points.add(len(pts)-1)
    for p,q in zip(sp.points,pts):p.co=(q[0],q[1],0,1)
    sp.use_cyclic_u=True;c.fill_mode='BOTH';c.extrude=d/2-b;c.bevel_depth=b;c.bevel_resolution=5
    o=bpy.data.objects.new('r',c);bpy.context.collection.objects.link(o);o.rotation_euler=(math.pi/2,0,0);c.materials.append(m);return o
def render(p):bpy.context.scene.render.filepath=p;bpy.ops.render.render(write_still=True)
