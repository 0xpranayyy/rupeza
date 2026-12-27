from ribbon import *
def coinA(rot,loc=(0,0,0),k=1):
    c=coin(mat('f','#FF4417',.85,.3,.6),mat('r','#FFB39C',1,.18),mat('i','#FFE9DF',.75,.28));c.rotation_euler=tuple(math.radians(a) for a in rot);c.location=loc;c.scale=(k,k,k);return c
