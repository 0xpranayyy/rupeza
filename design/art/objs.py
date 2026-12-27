from lib import *
def bar(a,b,w,d,m,parent=None):
    """flat bar between two mark points, centred on mark (24,27), 1 unit=48"""
    (x1,y1),(x2,y2)=a,b;L=math.hypot(x2-x1,y2-y1);bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object
    o.scale=(L,d,w);bpy.ops.object.transform_apply(scale=True)
    o.location=((x1+x2)/2,0,-(y1+y2)/2);o.rotation_euler=(0,math.atan2(y2-y1,x2-x1),0);return setmat(o,m)
def mark(m,scale,depth,y=0):
    """the Rupeza rupee, extruded, facing -Y"""
    W=6.5;c=bpy.data.curves.new('mk','CURVE');c.dimensions='2D'
    def poly(p):
        s=c.splines.new('POLY');s.points.add(len(p)-1)
        for q,v in zip(s.points,p):q.co=((v[0]-23.5),-(v[1]-28),0,1)
        s.use_cyclic_u=True
    h=W/2
    import numpy as np
    # one outline from the union of strokes
    from shapely.geometry import LineString
    from shapely.ops import unary_union
    t=np.linspace(0,1,40);P=[(24,10),(38.5,10),(38.5,32),(24,32)]
    bez=[tuple(sum(k*np.array(p) for k,p in zip(((1-u)**3,3*u*(1-u)**2,3*u*u*(1-u),u**3),P))) for u in t]
    g=unary_union([LineString([(17,10),(43,10)]).buffer(h,cap_style=2),LineString([(4,21),(43,21)]).buffer(h,cap_style=2),LineString(bez+[(15,32),(33,48)]).buffer(h,cap_style=2,join_style=2)])
    for q in ([g] if g.geom_type=='Polygon' else g.geoms):
        poly(list(q.exterior.coords)[:-1])
        for i in q.interiors:poly(list(i.coords)[:-1])
    c.fill_mode='BOTH';c.extrude=max(depth/scale/2-.4,.05);c.bevel_depth=.4;c.bevel_resolution=3
    o=bpy.data.objects.new('mk',c);bpy.context.collection.objects.link(o);o.scale=(scale,scale,scale);c.materials.append(m)
    o.rotation_euler=(math.pi/2,0,0);o.location=(0,y,0);return o
def coin(face,rim,ink,R=1.0,T=.2):
    root=bpy.data.objects.new('coin',None);bpy.context.collection.objects.link(root);parts=[]
    bpy.ops.mesh.primitive_cylinder_add(vertices=256,radius=R*.9,depth=T*.62,rotation=(math.pi/2,0,0));o=bpy.context.object;setmat(o,face);bevel(o,.01);parts.append(o)
    # rim: lathe ring with milled outside
    import bmesh
    bm=bmesh.new();n=720;prof=[(.86,-.5),(.88,-.56),(.95,-.56),(.985,-.44),(1,-.36),(1,.36),(.985,.44),(.95,.56),(.88,.56),(.86,.5)];rows=[]
    for i in range(n):
        a=2*math.pi*i/n;row=[]
        for k,(r,z) in enumerate(prof):
            rr=r-(.014 if (i%8)<3 and k in(4,5) else 0);row.append(bm.verts.new((R*rr*math.cos(a),z*T,R*rr*math.sin(a))))
        rows.append(row)
    for i in range(n):
        for k in range(len(prof)):
            bm.faces.new((rows[i][k],rows[i][(k+1)%len(prof)],rows[(i+1)%n][(k+1)%len(prof)],rows[(i+1)%n][k]))
    me=bpy.data.meshes.new('rim');bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);o=bpy.data.objects.new('rim',me);bpy.context.collection.objects.link(o);setmat(o,rim)
    for p in me.polygons:p.use_smooth=True
    parts.append(o)
    for s in(-1,1):
        k=mark(ink,.0222*R,.07,s*T*.31)
        if s>0:k.rotation_euler=(math.pi/2,0,math.pi)
        parts.append(k)
    for p in parts:p.parent=root
    return root
def studio(k=1):
    light((-3.2,-4,3.4),2.4,420*k);light((3.8,-2.2,1.2),1.2,170*k,sy=4);light((0,2.6,3.6),3,320*k);light((-2.5,-3,-3),3,45*k,'#FFD9C8');light((0,-7,0),4,60*k)
