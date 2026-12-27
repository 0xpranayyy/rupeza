from objs import *
import numpy as np
def ribbon(path,width,stops,rough=.32,metal=.35,twist=lambda u:0,n=700,m=60,fold=.0,phase=0,sheen=.5):
    """path(u)->(x,y,z) centre line, u 0..1; ribbon width runs along a rolled normal; colour across the width"""
    import bmesh
    U=np.linspace(0,1,n);C=np.array([path(u) for u in U]);T=np.gradient(C,axis=0);T/=np.linalg.norm(T,axis=1)[:,None]
    ref=np.array([0,-1,0.]);V=[];
    for i,u in enumerate(U):
        side=np.cross(T[i],ref);side/=np.linalg.norm(side);nor=np.cross(side,T[i]);a=twist(u);s=side*math.cos(a)+nor*math.sin(a);nn=nor*math.cos(a)-side*math.sin(a)
        for j in range(m+1):
            v=j/m*2-1;V.append(C[i]+s*v*width/2*(1)+nn*fold*math.sin(v*3.2+u*7+phase))
    me=bpy.data.meshes.new('rb');F=[(i*(m+1)+j,i*(m+1)+j+1,(i+1)*(m+1)+j+1,(i+1)*(m+1)+j) for i in range(n-1) for j in range(m)]
    me.from_pydata([tuple(v) for v in V],[],F);uv=me.uv_layers.new(name='uv')
    for l in me.loops:
        k=l.vertex_index;uv.data[l.index].uv=(k//(m+1)/(n-1),(k%(m+1))/m)
    for p in me.polygons:p.use_smooth=True
    o=bpy.data.objects.new('rb',me);bpy.context.collection.objects.link(o)
    mt=mat('rb','#FFFFFF',metal,rough,.25);nt=mt.node_tree;b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED')
    t=nt.nodes.new('ShaderNodeUVMap');sx=nt.nodes.new('ShaderNodeSeparateXYZ');r=nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(t.outputs[0],sx.inputs[0]);nt.links.new(sx.outputs[1],r.inputs[0]);nt.links.new(r.outputs[0],b.inputs['Base Color'])
    e=r.color_ramp.elements;e[0].position=stops[0][0];e[0].color=srgb(stops[0][1]);e[1].position=stops[-1][0];e[1].color=srgb(stops[-1][1])
    for p,c in stops[1:-1]:e.new(p).color=srgb(c)
    b.inputs['Sheen Weight'].default_value=sheen;o.data.materials.append(mt)
    q=o.modifiers.new('s','SOLIDIFY');q.thickness=.012
    return o
EMBER=[(0,'#7A1406'),(.25,'#FF3D12'),(.55,'#FF7A3C'),(.8,'#FF86C6'),(1,'#FFC9E4')]
SUN=[(0,'#FF86C6'),(.4,'#FF4A1C'),(.75,'#FFB21E'),(1,'#FFE2A0')]
