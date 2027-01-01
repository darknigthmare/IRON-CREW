"""Build metric research models in Blender. Run with blender --background --python.

These are editable reconstruction studies. Overall dimensions do not certify
surface fidelity. Interior coordinates are working hypotheses, never surveys.
Blender axes X right, Y forward, Z up. glTF exports X right, Y up, -Z forward.
"""
import bpy
import json
import math
import sys
import argparse
from pathlib import Path
from mathutils import Vector, Matrix
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--ids', default='')
parser.add_argument('--output', default=str(ROOT / 'public/models'))
parser.add_argument('--blend', default=str(ROOT / 'build/vehicles'))
parser.add_argument('--render', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
OUT, BLENDS = Path(args.output), Path(args.blend)
OUT.mkdir(parents=True, exist_ok=True)
BLENDS.mkdir(parents=True, exist_ok=True)

TAU = math.tau
PARTS = {}
MATERIALS = {}
CURRENT = None


def transform(p, rotation):
    return rotation @ Vector(p) if rotation else Vector(p)


class Geometry:
    def __init__(self):
        self.verts, self.faces, self.smooth = [], [], []

    def add(self, verts, faces, center=(0, 0, 0), rotation=None, smooth=False):
        offset = len(self.verts)
        c = Vector(center)
        self.verts.extend(tuple(transform(v, rotation) + c) for v in verts)
        self.faces.extend(tuple(offset + i for i in face) for face in faces)
        self.smooth.extend([smooth] * len(faces))

    def box(self, center, size, rotation=None):
        x, y, z = [v / 2 for v in size]
        self.add([(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),
                  (-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)],
                 [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],
                 center, rotation)

    def cylinder(self, center, radius, depth, axis='Z', segments=32, radius2=None):
        r2 = radius if radius2 is None else radius2
        verts = [(math.cos(i*TAU/segments)*r, math.sin(i*TAU/segments)*r, z)
                 for r,z in [(radius,-depth/2),(r2,depth/2)] for i in range(segments)]
        faces = [(i,(i+1)%segments,(i+1)%segments+segments,i+segments) for i in range(segments)]
        faces += [tuple(reversed(range(segments))), tuple(range(segments,segments*2))]
        rot = Matrix.Rotation(math.pi/2, 3, 'Y' if axis == 'X' else 'X') if axis != 'Z' else None
        self.add(verts, faces, center, rot, True)
        self.smooth[-1] = self.smooth[-2] = False

    def lathe(self, center, sections, axis='Z', segments=48):
        verts=[(math.cos(i*TAU/segments)*r,math.sin(i*TAU/segments)*r,z)
               for r,z in sections for i in range(segments)]
        faces=[]
        for j in range(len(sections)-1):
            for i in range(segments):
                a=j*segments+i;b=j*segments+(i+1)%segments
                faces.append((a,b,b+segments,a+segments))
        rot = Matrix.Rotation(-math.pi/2,3,'X') if axis=='Y' else None
        self.add(verts,faces,center,rot,True)

    def loft(self, center, rings, closed=True):
        count=len(rings[0][1]); verts=[(x,y,z) for z,points in rings for x,y in points]
        faces=[]
        for j in range(len(rings)-1):
            for i in range(count):
                a=j*count+i;b=j*count+(i+1)%count
                faces.append((a,b,b+count,a+count))
        if closed:
            faces.extend([tuple(reversed(range(count))),tuple(range((len(rings)-1)*count,len(rings)*count))])
        self.add(verts,faces,center)


def group(name,parent=None):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    if parent:obj.parent=parent
    return obj


def geo(name, material='paint', parent=None):
    key=(name,material,parent.name if parent else '')
    if key not in PARTS:PARTS[key]=Geometry()
    return PARTS[key]


def box(name,center,size,material='paint',parent=None,angle=0):
    geo(name,material,parent).box(center,size,Matrix.Rotation(angle,3,'X') if angle else None)


def cyl(name,center,r,depth,material='paint',parent=None,axis='Z',segments=32,r2=None):
    geo(name,material,parent).cylinder(center,r,depth,axis,segments,r2)


def octagon(w,l,cut=.15,front=0):
    a,b=w/2,l/2
    c=min(w,l)*cut
    return [(-a,-b+c),(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c+front),(a-c,b+front),(-a+c,b+front),(-a,b-c+front)]


def rope(name,points,r=.012,material='steel',parent=None):
    for a,b in zip(points,points[1:]):
        d=Vector(b)-Vector(a)
        obj=geo(name,material,parent)
        rot=d.to_track_quat('Z','Y').to_matrix()
        n=8
        verts=[(r*math.cos(TAU*i/n),r*math.sin(TAU*i/n),z) for z in [0,d.length] for i in range(n)]
        faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        obj.add(verts,faces,a,rot,True)


def path_shoes(parent,name,x,path,width,count):
    lengths=[math.dist(a,b) for a,b in zip(path,path[1:])]
    total=sum(lengths);pitch=total/count
    for j in range(count):
        distance=j*pitch
        for i,length in enumerate(lengths):
            if distance<=length or i==len(lengths)-1:break
            distance-=length
        a,b=path[i],path[i+1];factor=distance/length
        y=a[0]+(b[0]-a[0])*factor;z=a[1]+(b[1]-a[1])*factor
        angle=math.atan2(b[1]-a[1],b[0]-a[0])
        box(name,(x,y,z),(width,pitch*.94,.055),'track',parent,angle)


def bolts(name,points,size=.022,parent=None):
    for p in points:cyl(name,p,size,size*.6,'steel',parent,segments=6)


def material(name,color,roughness=.65,metallic=.2,texture=False,alpha=1):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,alpha); mat.use_nodes=True
    node=mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=(*color,alpha)
    node.inputs['Roughness'].default_value=roughness
    node.inputs['Metallic'].default_value=metallic
    node.inputs['Alpha'].default_value=alpha
    if alpha<1:mat.surface_render_method='DITHERED'
    if texture:
        image=bpy.data.images.get('Study coating '+name)
        if not image:
            n=256
            rng=np.random.default_rng(42)
            u,v=np.meshgrid(np.arange(n),np.arange(n))
            variation=.88+.08*np.sin(u*.078)*np.sin(v*.059)+rng.random((n,n))*.14
            rgba=np.ones((n,n,4),dtype=np.float32)
            rgba[:,:,:3]=variation[:,:,None]*np.array(color)[None,None,:]
            image=bpy.data.images.new('Study coating '+name,n,n,alpha=True)
            image.pixels.foreach_set(rgba.ravel())
            image.pack()
        tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
        mat.node_tree.links.new(tex.outputs['Color'],node.inputs['Base Color'])
    return mat


def finishes(record):
    global MATERIALS
    country=record['country'].lower()
    color=(.21,.26,.13)
    if any(v in country for v in ['allem','germany','japon','japan']):color=(.39,.33,.21)
    if record['id']=='panzer-iii-j':color=(.22,.25,.25)
    MATERIALS={
        'paint':material('Peinture d’étude · teinte non certifiée',color,.66,.28,True),
        'steel':material('Acier des fixations',(.12,.135,.12),.65,.55),
        'track':material('Acier des chenilles',(.13,.135,.12),.86,.55,True),
        'rubber':material('Bandages de roulement',(.04,.045,.04),.91,.02),
        'dark':material('Creux des pièces',(.025,.033,.029),.82,.12),
        'glass':material('Verre des épiscopes',(.15,.24,.25),.18,.5),
        'interior':material('Volume d’étude · position estimée',(.45,.32,.16),.78,.04),
        'seat':material('Repère de poste · dimensions non relevées',(.24,.17,.1),.87,.02),
        'engine':material('Enveloppe du compartiment moteur',(.19,.22,.21),.8,.12),
    }


def track_loop(root,W,L,tw,r,count,wheels,interleave=False,covered=False,high=None,skipShoes=False):
    """Two independent track loops with wheel faces, hubs, spokes and shoes."""
    rear=-L/2+r;front=L/2-r
    zc=r+(.029 if CURRENT['id']=='tiger-i' else .08)
    for side in [-1,1]:
        x=side*(W/2-tw/2)
        for i in range(wheels):
            span=(front-rear)*.82
            y=-span/2+span*i/max(1,wheels-1)
            if CURRENT['id']=='renault-ft':y=-L*.37+L*.62*i/max(1,wheels-1)
            if CURRENT['id'] in ['t54-1951','t55a'] and i>0:y+=.11
            if CURRENT['id']=='t62-1972' and i>=3:y+=.11
            dx=side*.035*(1 if i%2 else -1) if interleave else 0
            width=tw*.62
            rad=r*.89
            cyl('Bandages',(x+dx,y,zc),rad,width,'rubber',root,'X')
            for face in [-1,1]:
                faceX=x+dx+face*width*.51
                cyl('Roues',(faceX,y,zc),rad*.83,.047,'paint',root,'X')
                cyl('Moyeux',(faceX+face*.03,y,zc),rad*.3,.095,'steel',root,'X')
                for j in range(8):
                    a=j*TAU/8
                    cyl('Évidements des roues',(faceX+face*.027,y+rad*.57*math.sin(a),zc+rad*.57*math.cos(a)),rad*.085,.011,'dark',root,'X',12)
            # Suspension arms and leaf/bogie covers remain outside the wheel face.
            rope('Bras de suspension',[(side*(W/2-tw),y+.15,zc+.23),(x,y,zc)],.06,'steel',root)
        for index,y in enumerate([rear,front]):
            if CURRENT['id']=='renault-ft' and index==1:continue
            rr=min(.42,high*.35) if high else r*.9
            sprocketZ=high*.49 if high else zc
            if high:y=side*0+y*.9
            if CURRENT['id']=='renault-ft':y=-1.43;sprocketZ=.345;rr=.135
            frontDrive=CURRENT['id'] in ['tiger-i','tiger-ii','panther-g','panzer-iii-j','panzer-iv-h','m4a3-75','amx13-75']
            driven=index==(1 if frontDrive else 0)
            cyl('Barbotins' if driven else 'Roues tendeuses',(x,y,sprocketZ),rr,tw*.8,'steel',root,'X')
            teeth=15 if CURRENT['id']=='renault-ft' else 16
            for j in range(teeth if driven else 0):
                a=j*TAU/teeth
                box('Dents du barbotin',(x,y+rr*math.sin(a),sprocketZ+rr*math.cos(a)),(tw*.68,.075,.075),'steel',root,a)
        # Capsule path. Upper span rises over the running wheels.
        perimeter=2*(front-rear)+TAU*r
        pieces=max(62,count)
        for j in range(pieces if not high and not skipShoes else 0):
            q=j/pieces*perimeter
            if q<front-rear:y=rear+q;z=zc+r;ang=0
            elif q<front-rear+math.pi*r:
                a=(q-(front-rear))/r
                y=front+math.sin(a)*r;z=zc+math.cos(a)*r;ang=-a
            elif q<2*(front-rear)+math.pi*r:
                y=front-(q-(front-rear+math.pi*r));z=zc-r;ang=math.pi
            else:
                a=(q-(2*(front-rear)+math.pi*r))/r
                y=rear-math.sin(a)*r;z=zc-math.cos(a)*r;ang=math.pi-a
            geo('Patins','track',root).box((x,y,z),(tw,perimeter/pieces*.86,.058),Matrix.Rotation(ang,3,'X'))
            geo('Nervures des patins','steel',root).box((x,y,z+.016),(tw*.82,.026,.067),Matrix.Rotation(ang,3,'X'))
        if high:
            outline=[(-L*.43,.08),(L*.39,.08),(L*.5,high*.39),(L*.44,high),(-L*.43,high),(-L*.5,high*.44),(-L*.43,.08)]
            for a,b in zip(outline,outline[1:]):
                length=math.dist(a,b);n=max(2,round(length/.12))
                angle=math.atan2(b[1]-a[1],b[0]-a[0])
                for j in range(n):
                    y=a[0]+(b[0]-a[0])*j/n;z=a[1]+(b[1]-a[1])*j/n
                    box('Patins enveloppants',(x,y,z),(tw,length/n*.94,.06),'track',root,angle)
        if not covered and CURRENT['id']!='renault-ft':
            for j in range(max(2,wheels//2)):
                y=rear+(front-rear)*(j+.5)/max(2,wheels//2)
                cyl('Rouleaux porteurs',(x,y,2*r+.12),r*.24,tw*.45,'rubber',root,'X',20)


def equipment(root,W,L,z,record):
    """Visible generic fittings, individually retained as study geometry."""
    for side in [-1,1]:
        x=side*(W/2-.23)
        box('Garde-boue',(x,0,z),(.47,L*.94,.055),'paint',root)
        for y in [-L*.33,L*.31]:
            box('Coffres extérieurs',(x,y,z+.14),(.32,.68,.23),'paint',root)
            rope('Poignées de coffre',[(x-.065,y,z+.27),(x-.065,y+.15,z+.3),(x+.065,y+.15,z+.3),(x+.065,y,z+.27)],.012,'steel',root)
        # Tow eyes on front and rear.
        for y in [-L*.48,L*.48]:
            cyl('Attaches de remorquage',(side*W*.23,y,z-.32),.072,.075,'steel',root,'Y',16)
        cyl('Projecteurs',(side*W*.31,L*.38,z+.09),.095,.13,'paint',root,'Y')
        cyl('Lentilles de phare',(side*W*.31,L*.38+.069,z+.09),.079,.012,'glass',root,'Y')
    engineFront=record['id']=='amx13-75'
    for x in ([W*.19] if engineFront else [-W*.16,W*.16]):
        engineY=L*.28 if engineFront else -L*.32
        box('Grilles moteur',(x,engineY,z+.025),(W*.22,L*.22,.035),'dark',root)
        for j in range(11):
            box('Lames de ventilation',(x,engineY-L*.10+j*L*.019,z+.049),(W*.215,.033,.019),'paint',root)
    for side in [-1,1]:
        if not engineFront:cyl('Échappements',(side*W*.22,-L*.42,z+.17),.09,.5,'steel',root,'Z')
    if engineFront:cyl('Échappement moteur avant',(W*.38,L*.15,z+.13),.08,.4,'steel',root,'Y')


def barrel(root,start,length,radius,brake=False):
    x,y,z=start
    sections=[(radius*1.6,0),(radius*1.6,.15),(radius*1.25,.25),
              (radius*1.05,max(.3,length*.4)),(radius,length-.09),
              (radius,length),(radius*.72,length),(radius*.72,length-.15)]
    geo('Tube du canon','steel',root).lathe((x,y,z),sections,'Y',48)
    if brake:
        box('Frein de bouche',(x,y+length-.12,z),(radius*4.4,.3,radius*2.7),'paint',root)
        for side in [-1,1]:
            box('Ouïes du frein',(x+side*radius*2.22,y+length-.12,z),(.005,.18,radius*1.5),'dark',root)


def hatch(parent,at,r=.28,rect=False):
    x,y,z=at
    if rect:
        box('Panneaux de trappe',(x,y,z),(r*1.7,r*2,.055),'paint',parent)
        for dx in [-r*.6,r*.6]:box('Charnières',(x+dx,y-r*.95,z+.018),(.09,.07,.07),'steel',parent)
    else:
        cyl('Écoutilles',(x,y,z),r,.055,'paint',parent)
        cyl('Bordure de trappe',(x,y,z-.038),r*1.06,.025,'steel',parent)
    rope('Poignées de trappe',[(x-.065,y,z+.024),(x-.065,y,z+.075),(x+.065,y,z+.075),(x+.065,y,z+.024)],.012,'steel',parent)


def turret(root,record,W,L,h,tw,ty,th,tz):
    g=record['geometry']; ident=record['id'];layout=record['layout']
    pivot=group('PIVOT_TURRET',root)
    pivot.location=(0,ty,h)
    ext=group('EXTERIOR_TURRET',pivot)
    cyl('Couronne',(0,0,.065),tw*.43,.13,'steel',ext)
    if ident=='tiger-i':
        # Horseshoe plan with flat gun face and curved rear, not a chamfered box.
        profile=[(-tw*.48,tz*.35),(tw*.48,tz*.35),(tw*.5,-tz*.1)]
        profile.extend([(math.cos(a)*tw*.5,-tz*.1+math.sin(a)*tz*.4) for a in [-j*math.pi/20 for j in range(1,21)]])
        profile.append((-tw*.5,tz*.1))
        geo('Tourelle en fer à cheval','paint',ext).loft((0,0,.1),[(0,profile),(th,[(x*.98,y*.96) for x,y in profile])])
    elif layout in ['cast-turret','oscillating'] or ident in ['b1-bis','churchill-vii','type97-chi-ha','chieftain-mk5']:
        n=48
        rings=[]
        for z,s in [(0,.75),(th*.18,1),(th*.4,.98),(th*.57,.91),(th*.72,.80),(th*.85,.67),(th,.49)]:
            points=[]
            for i in range(n):
                a=i*TAU/n
                x=math.cos(a)*tw*s/2;y=math.sin(a)*tz*s/2
                if ident=='m60a1' and y>0:x*=.86;y*=1.13
                if ident in ['somua-s35','b1-bis']:x*=.93+.07*abs(math.sin(a))
                points.append((x,y))
            rings.append((z,points))
        geo('Tourelle moulée','paint',ext).loft((0,0,.1),rings)
    else:
        narrow=.76 if layout=='sloped-turret' else .94
        rings=[(0,octagon(tw,tz,.16)),(th,octagon(tw*narrow,tz*.85,.12))]
        geo('Pans de tourelle','paint',ext).loft((0,0,.1),rings)
    gunz=min(th*.61,g.get('gunHeight',h+th*.6)-h)
    if gunz<.25:gunz=th*.6
    gunpivot=group('PIVOT_GUN',ext)
    gunpivot.location=(0,tz*.38,gunz)
    if ident in ['tiger-i','panther-g','centurion-mk3']:
        cyl('Masque transversal',(0,.10,0),th*.29,tw*.59,'paint',gunpivot,'X',48)
    elif layout=='cast-turret':
        cyl('Bouclier du canon',(0,.11,0),tw*.22,.42,'paint',gunpivot,'Y',40)
    else:
        box('Masque du canon',(0,.05,0),(tw*.43,.4,th*.55),'paint',gunpivot)
    gunLength=g['gunLength']
    overall=record['dimensions'].get('lengthOverall')
    if overall and overall>L+.15:
        rearExtent=L*.52+.22 if ident in ['t54-1951','t55a','t62-1972','t72m1'] else L/2
        gunLength=max(.3,overall-rearExtent-ty-tz*.38-.24)
    barrel(gunpivot,(0,.24,0),gunLength,g['gunRadius'],ident in ['tiger-i','tiger-ii','panther-g','panzer-iv-h','is2-1944','amx13-75'])
    commander=next((v for v in record['crew'] if v['role']=='commander'),{})
    commanderSide=1 if commander.get('side')=='right' else -1
    hatch(ext,(commanderSide*tw*.24,-tz*.1,th+.13),min(.32,tw*.18))
    if len(record['crew'])>=4:hatch(ext,(-commanderSide*tw*.21,tz*.1,th+.115),min(.3,tw*.18),ident in ['panzer-iii-j','panzer-iv-h'])
    # Cupola with separately modelled optical apertures.
    cx=commanderSide*tw*.24;cy=-tz*.1
    cuph=min(.23,record['dimensions']['height']-h-th-.1)
    if cuph>.08:
        cyl('Coupole du chef',(cx,cy,th+.1+cuph*.5),min(.29,tw*.18),cuph,'paint',ext,segments=24)
        for j in range(8):
            a=j*TAU/8
            box('Épiscopes de coupole',(cx+math.sin(a)*.265,cy+math.cos(a)*.265,th+.13+cuph*.45),(.09,.06,.065),'glass',ext)
    for side in [-1,1]:
        rope('Mains courantes',[(side*tw*.49,-tz*.24,th*.47),(side*tw*.54,-tz*.24,th*.56),(side*tw*.54,tz*.14,th*.56),(side*tw*.49,tz*.14,th*.47)],.018,'steel',ext)
    if ident in ['tiger-i','tiger-ii','panzer-iii-j','panzer-iv-h','centurion-mk3']:
        box('Coffre arrière de tourelle',(0,-tz*.55,th*.49),(tw*.78,.43,th*.46),'paint',ext)
    if ident=='panzer-iv-h':
        for side in [-1,1]:
            box('Schürzen de tourelle',(side*tw*.62,-tz*.12,th*.49),(.025,tz*.86,th*.78),'paint',ext)
    if ident in ['m48a3','m60a1']:
        cyl('Tourelleau du chef',(-tw*.24,-tz*.1,th+.27),.34,.4,'paint',ext,segments=32,r2=.27)
        barrel(ext,(-tw*.24,-tz*.02,th+.33),.65,.022)
    if ident in ['t54-1951','t55a','t62-1972','t72m1']:
        cyl('Projecteur de tourelle',(-tw*.28,tz*.37,th*.54),.18,.24,'paint',ext,'Y')
        cyl('Verre du projecteur',(-tw*.28,tz*.37+.13,th*.54),.15,.016,'glass',ext,'Y')
    if ident=='amx13-75':
        # Rear loading drums and oscillating upper shell, no loader seat.
        box('Niche arrière oscillante',(0,-tz*.49,th*.55),(tw*.81,tz*.48,th*.58),'paint',ext)
        for side in [-1,1]:cyl('Tourillons de tourelle oscillante',(side*tw*.47,0,th*.33),.2,.09,'steel',ext,'X')
    if ident=='t54-1951':cyl('Ventilateur de toit',(tw*.18,tz*.22,th+.13),.18,.1,'paint',ext)
    return pivot


def standard(root,record):
    d,g=record['dimensions'],record['geometry']
    W,L,H=d['width'],d['lengthHull'],d['height']
    ident=record['id'];r=g['radius'];tw=g['trackWidth'];hh=g['hullHeight']
    ext=group('EXTERIOR_HULL',root)
    covered=ident in ['churchill-vii','b1-bis','somua-s35']
    interleave=ident in ['tiger-i','tiger-ii','panther-g']
    trackL=L*.95
    high=(hh*.85 if ident!='somua-s35' else hh*.54) if covered else None
    track_loop(ext,W,trackL,tw,r,100,g['wheels'],interleave,covered,high)
    bodyW=W-2*tw*.74
    if ident in ['tiger-i','panzer-iii-j','panzer-iv-h','cromwell-iv','churchill-vii']:
        rings=[(.47 if ident=='tiger-i' else .22,octagon(bodyW*.83,L*.89,.06)),(hh*.54,octagon(bodyW,L,.035)),(hh,octagon(bodyW*.96,L*.81,.05))]
    else:
        rings=[(.22,octagon(bodyW*.75,L*.8,.12)),(hh*.52,octagon(bodyW,L,.09)),(hh,octagon(bodyW*.86,L*.70,.13))]
    geo('Caisse','paint',ext).loft((0,0,0),rings)
    equipment(ext,W,L,hh*.81,record)
    driver=next((v for v in record['crew'] if v['role']=='driver'),{})
    driverX=bodyW*.23*({'left':-1,'right':1}.get(driver.get('side'),0))
    hatch(ext,(driverX,L*.25,hh+.04),.28,True)
    box('Épiscope conducteur',(driverX,L*.28,hh+.105),(.22,.15,.1),'paint',ext)
    box('Verre conducteur',(driverX,L*.36,hh+.1),(.17,.015,.05),'glass',ext)
    if record['id'] in ['m4a3-75','panzer-iii-j','panzer-iv-h','tiger-i','kv1-1941','b1-bis','somua-s35']:
        cyl('Rotule avant',(bodyW*.25,L*.39,hh*.69),.15,.12,'paint',ext,'Y')
        barrel(ext,(bodyW*.25,L*.42,hh*.69),.18,.021)
    # Distinct hull details by historical running gear architecture.
    if ident=='m4a3-75':
        for side in [-1,1]:
            for j in range(3):
                y=-L*.27+j*L*.27
                box('Bogie VVSS',(side*(W/2-tw*.5),y,r*1.77),(tw*.73,.63,.24),'paint',ext)
                for dx in [-.12,.12]:cyl('Ressorts VVSS',(side*(W/2-tw*.5)+dx,y,r*1.99),.07,.28,'steel',ext)
    if covered:
        for side in [-1,1]:
            x=side*(W*.5-tw*.5)
            box('Jupes latérales',(x,0,high*.6),(tw*.97,L*.85,high*.54),'paint',ext)
            for j in range(8):
                y=-L*.36+L*.103*j
                box('Joints de panneaux',(side*(W*.5+.002),y,high*.6),(.012,.012,high*.51),'dark',ext)
    if ident=='b1-bis':
        box('Masque du 75 mm de caisse',(bodyW*.27,L*.41,hh*.55),(.5,.4,.52),'paint',ext)
        barrel(ext,(bodyW*.27,L*.45,hh*.55),.64,.075)
        box('Cabine du conducteur',(-bodyW*.25,L*.29,hh+.14),(.67,.61,.3),'paint',ext)
        for j in range(18):
            box('Grille de refroidissement B1',(-W*.502,-L*.15+j*.075,hh*.59),(.03,.033,.49),'dark',ext)
    if ident=='panzer-iv-h':
        for side in [-1,1]:
            for j in range(5):
                box('Schürzen de caisse',(side*(W*.5+.06),-L*.34+j*L*.17,1.3),(.019,L*.165,.87),'paint',ext)
    if ident in ['tiger-ii','panther-g']:
        for side in [-1,1]:
            box('Échappement arrière',(side*W*.15,-L*.46,hh*.85),(.3,.18,.84),'steel',ext)
    if ident in ['t54-1951','t55a','t62-1972','t72m1']:
        for side in [-1,1]:
            for y in [-L*.12,-L*.29]:
                box('Réservoirs latéraux',(side*(W*.5-tw*.5),y,hh*.85),(tw*.81,L*.14,.25),'paint',ext)
        for side in [-1,1]:
            cyl('Bidons arrière',(side*W*.24,-L*.52,hh*.57),.22,.75,'paint',ext,'X')
    if ident=='t72m1':
        for side in [-1,1]:
            for j in range(5):
                box('Écrans latéraux',(side*W*.5,-L*.32+j*L*.16,hh*.68),(.025,L*.154,.56),'rubber',ext)
    if ident=='type97-chi-ha':
        box('Grille de capot',(0,-L*.3,hh+.01),(W*.38,L*.22,.035),'dark',ext)
        for side in [-1,1]:cyl('Silencieux latéraux',(side*W*.39,-L*.26,hh*.85),.12,.87,'steel',ext,'Y')
    th=g['turretHeight'];ty=g['turretOffset'];tz=g['turretLength']
    return turret(root,record,W,L,hh,g['turretWidth'],ty,th,tz)


def ft(root,record):
    d=record['dimensions'];W,L,H=d['width'],d['lengthHull'],d['height']
    ext=group('EXTERIOR_HULL',root)
    tw=.34
    track_loop(ext,W,L*.87,tw,.16,82,9,skipShoes=True)
    # Upper tracks climb to the large forward idler. The lower running
    # wheels are deliberately kept small, as on the photographic reference.
    for side in [-1,1]:
        x=side*(W/2-tw/2)
        front=1.37
        path=[(-L*.38,.49),(-L*.32,.7),(front,1.17)]
        path.extend([(front+math.sin(j*math.pi/16)*.37,.8+math.cos(j*math.pi/16)*.37) for j in range(1,17)])
        path.extend([(L*.25,.029),(-L*.32,.029),(-L*.4,.29),(-L*.38,.49)])
        path_shoes(ext,'Patins FT',x,path,tw,32)
        for j in range(6):
            y=-L*.30+j*L*.12
            z=.7+(y+L*.32)/(front+L*.32)*.47-.08
            cyl('Rouleaux porteurs FT',(x,y,z),.07,tw*.56,'steel',ext,'X',20)
    bodyW=W-tw*1.9
    geo('Caisse rivetée','paint',ext).loft((0,0,0),[(.50,octagon(bodyW*.8,L*.78,.06)),(.94,octagon(bodyW,L,.02)),(1.36,octagon(bodyW*.81,L*.65,.04))])
    for side in [-1,1]:
        box('Longerons de suspension',(side*(W/2-.16),0,.53),(.13,L*.65,.12),'paint',ext)
        for y in [-L*.2,L*.12]:
            cyl('Ressort de suspension',(side*(W/2-.09),y,.89),.055,.45,'steel',ext)
            for z in range(8):cyl('Spire',(side*(W/2-.09),y,.73+z*.043),.072,.021,'steel',ext)
        # Larger front guide wheel above the small running wheels.
        cyl('Roue de tension avant',(side*.7,1.37,.8),.37,.29,'paint',ext,'X')
    hatch(ext,(0,L*.29,1.25),.3,True)
    for side in [-1,1]:
        for y in [-L*.3,-L*.1,L*.1,L*.3]:
            for z in [.55,.85,1.12]:cyl('Rivets latéraux',(side*bodyW*.49,y,z),.018,.02,'steel',ext,'X',8)
    # Distinct trailing trench-crossing tail. 4.10 m hull, 5 m with tail.
    tail=(record['dimensions'].get('lengthOverall') or 5)-L
    if tail>.2:
        for side in [-1,1]:
            rope('Queue de franchissement',[(side*.3,-L*.42,.63),(side*.34,-L*.5-tail*.65,.43),(side*.27,-L*.5-tail+.035,.56)],.035,'paint',ext)
        box('Patin de queue',(0,-L*.5-tail*.74,.44),(.65,tail*.47,.055),'paint',ext,angle=-.2)
    p=group('PIVOT_TURRET',root);p.location=(0,L*.02,1.34)
    t=group('EXTERIOR_TURRET',p)
    cyl('Tourelle Girod',(0,0,.3),.48,.61,'paint',t,segments=32,r2=.4)
    cyl('Tourelle sommet',(0,0,.67),.29,.17,'paint',t,segments=24,r2=.23)
    box('Masque',(0,.45,.32),(.28,.11,.25),'paint',t)
    barrel(t,(0,.45,.32),.63,.036)
    hatch(t,(0,0,.77),.2)
    for i in range(24):
        a=i*TAU/24
        cyl('Rivets de tourelle',(.465*math.sin(a),.465*math.cos(a),.065),.016,.025,'steel',t,segments=8)
    return p


def rhomboid(root,record):
    d=record['dimensions'];W,L,H=d['width'],d['lengthHull'],d['height']
    ext=group('EXTERIOR_HULL',root)
    # Continuous angular rhomboidal track, distinctive high forward horn.
    path=[(-L*.49,H*.23),(-L*.36,H*.08),(L*.23,H*.08),(L*.495,H*.79),(L*.38,H*.95),(-L*.23,H*.91),(-L*.49,H*.33)]
    tw=.52
    for side in [-1,1]:
        x=side*(W*.32)
        path_shoes(ext,'Patins rhomboïdaux',x,path+[path[0]],tw,90)
        # Slabs with the same outline. Triangulate the convex side polygon.
        vertices=[(sx,y,z) for sx in [x-tw*.37,x+tw*.37] for y,z in path]
        count=len(path)
        faces=[tuple(reversed(range(count))),tuple(range(count,count*2))]
        faces += [(i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count)]
        geo('Flancs de chenilles','paint',ext).add(vertices,faces)
        # Side sponson with its own gun, rather than a rotating turret.
        sx=side*(W/2-.45)
        box('Casemate latérale',(sx,L*.05,H*.47),(.87,1.72,.92),'paint',ext)
        box('Porte latérale',(side*(W/2-.007),-L*.06,H*.43),(.025,.66,.66),'paint',ext)
        for k in range(8):
            y=-L*.30+k*L*.078
            cyl('Roulement intérieur',(x,y,H*.22),.15,tw*.48,'steel',ext,'X',20)
        gun=group('PIVOT_SPONSON_'+str(side),ext)
        gun.location=(sx,L*.78/4,H*.49)
        gun.rotation_euler.z=-side*.3
        barrel(gun,(0,0,0),.9,.05)
        for i in range(13):
            y=-L*.22+i*L*.035
            for z in [H*.31,H*.7]:cyl('Rivets des flancs',(x+side*tw*.385,y,z),.025,.022,'steel',ext,'X',8)
    box('Caisse centrale',(0,-L*.025,H*.44),(W*.52,L*.77,H*.64),'paint',ext)
    box('Cabine de conduite',(0,L*.28,H*.77),(W*.42,.85,H*.27),'paint',ext)
    for x in [-.3,.3]:box('Volet de vision',(x,L*.28+.43,H*.79),(.32,.03,.13),'dark',ext)
    box('Trappe supérieure',(0,-L*.07,H*.78),(.76,1.25,.05),'paint',ext)
    cyl('Échappement',(0,-L*.23,H*.80),.075,L*.42,'steel',ext,'Y')
    if record['id']=='mark-v-male':
        box('Kiosque arrière Mark V',(0,-L*.22,H*.84),(W*.38,1.15,.42),'paint',ext)
    return None


def casemate(root,record):
    d=record['dimensions'];W,L,H=d['width'],d['lengthHull'],d['height']
    ident=record['id'];ext=group('EXTERIOR_HULL',root)
    if ident=='a7v':
        trackL=L*.81;radius=.24;wheels=15;hullbase=.51
    elif ident=='saint-chamond':
        trackL=L*.55;radius=.33;wheels=9;hullbase=.63
    else:trackL=L*.75;radius=.31;wheels=7;hullbase=.6
    track_loop(ext,W*.91,trackL,.34,radius,94,wheels)
    top=H-(.42 if ident in ['a7v','saint-chamond'] else .12)
    front=L*.5;rear=-L*.5
    geo('Casemate principale','paint',ext).loft((0,0,0),[(hullbase,octagon(W*.94,L,.035)),(top*.58,octagon(W,L*.94,.075)),(top,octagon(W*.9,L*.9,.10))])
    if ident=='a7v':
        box('Cabine supérieure',(0,L*.025,H-.23),(W*.57,L*.29,.46),'paint',ext)
        for side in [-1,1]:
            box('Portes latérales',(side*W*.495,-L*.08,top*.55),(.035,.75,1.12),'paint',ext)
            for j in range(3):
                box('Sabords latéraux',(side*W*.497,-L*.26+j*L*.24,top*.65),(.025,.37,.22),'dark',ext)
                cyl('Rotules latérales',(side*W*.51,-L*.26+j*L*.24,top*.65),.11,.07,'steel',ext,'X')
    elif ident=='saint-chamond':
        for side in [-1,1]:cyl('Tourelleaux de vision',(side*W*.25,L*.23,top+.19),.29,.38,'paint',ext,segments=16)
        for side in [-1,1]:
            for j in range(4):box('Volets des flancs',(side*W*.488,-L*.31+j*L*.21,top*.73),(.025,.37,.22),'dark',ext)
    else:
        # Offset front weapon and the prominent trench-crossing nose.
        geo('Éperon avant','paint',ext).add([(-W*.36,L*.45,.65),(W*.36,L*.45,.65),(0,L*.65,.83),(-W*.36,L*.45,1.08),(W*.36,L*.45,1.08)],[(0,1,2),(0,2,3),(1,4,2),(2,4,3),(0,3,4,1)])
        hatch(ext,(-W*.2,L*.26,top+.04),.27,True)
    gunx=W*.27 if ident=='schneider-ca1' else 0
    box('Masque frontal',(gunx,L*.465,top*.53),(.5,.19,.47),'paint',ext)
    barrel(ext,(gunx,L*.49,top*.53),record['geometry']['gunLength'],record['geometry']['gunRadius'])
    for side in [-1,1]:
        for j in range(19):
            y=-L*.43+j*L*.047
            for z in [hullbase+.13,top*.6,top-.12]:cyl('Rivets de casemate',(side*W*.485,y,z),.024,.025,'steel',ext,'X',8)
    return None


def interior(root,record,turretRoot):
    """Topology-only research volumes with explicit uncertainty on every node.

    No fabricated radios, gauges, wiring, ammunition or hidden fittings.
    This layer is orange so that an estimated volume is visibly distinguishable.
    """
    d,g=record['dimensions'],record['geometry'];W,L,H=d['width'],d['lengthHull'],d['height']
    inner=group('INTERIOR_LAYOUT',root)
    inner['status']='Topology study. No measured interior coordinates. Not 1:1.'
    # The rear motor envelope is a study volume, except front-engine A7V's
    # central power unit, and the two petrol-electric machines in St Chamond.
    engineY=-L*.31;engineX=0
    if record['id'] in ['a7v','mark-iv-male','mark-v-male']:engineY=0
    if record['id']=='amx13-75':engineY=L*.25;engineX=W*.19
    box('ESTIMATE_Engine_envelope',(engineX,engineY,.74),(W*.4,L*.24,.72),'engine',inner)
    if record['id']=='saint-chamond':
        box('ESTIMATE_Electric_transmission',(0,-L*.02,.64),(W*.4,L*.21,.48),'engine',inner)
    box('ESTIMATE_Floor',(0,L*.05,.37),(W*.57,L*.63,.045),'interior',inner)
    turretInner=None
    if turretRoot:
        turretInner=group('INTERIOR_TURRET',turretRoot)
        cyl('ESTIMATE_Turret_floor',(0,0,-.55),g['turretWidth']*.34,.045,'interior',turretInner)
    crew=record['crew']
    bins={}
    for i,seat in enumerate(crew):
        compartment=seat.get('compartment','hull');side=seat.get('side')
        key=(compartment,side);index=bins.get(key,0);bins[key]=index+1
        sign=-1 if side=='left' else 1 if side=='right' else 0
        isTurret=compartment=='turret' and turretInner
        parent=turretInner if isTurret else inner
        sx=sign*min(.57,W*.2)
        if isTurret:
            sy=(.2 if 'gunner' in seat['role'] or 'tireur' in seat['role'] else -.35)-index*.55
            sz=-.35
        else:
            sy=L*.31-index*.6
            if compartment in ['sponson','casemate']:sy=L*.05-index*.55
            sz=.65 if H>2 else .46
        name='SEAT_'+seat['role']
        seatRoot=group(name,parent)
        seatRoot.location=(sx,sy,sz)
        seatRoot['confidence']='Estimated position from compartment topology, unmeasured.'
        box('ESTIMATE_Seat_'+seat['role'],(0,0,0),(.38,.4,.075),'seat',seatRoot)
        if record['id']=='renault-ft' and seat['role']=='driver':
            box('ESTIMATE_Canvas_backstrap',(0,-.19,.25),(.38,.012,.09),'seat',seatRoot)
        else:box('ESTIMATE_Back_'+seat['role'],(0,-.19,.25),(.38,.055,.46),'seat',seatRoot)
        socket=group('SOCKET_'+seat['role'],seatRoot)
        socket.location=(0,0,.65)
        socket['purpose']='Eye reference, estimated. Does not certify ergonomics.'
        seat['studyPosition']={'x':sx,'forward':sy,'up':sz,'relativeTo':'turret' if isTurret else 'hull'}
    return inner


def flush():
    parentByName={o.name:o for o in bpy.data.objects}
    totalVerts=totalTriangles=0
    for (name,matName,parent),g in PARTS.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(g.verts,[],g.faces);mesh.update()
        obj=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        if parent:obj.parent=parentByName[parent]
        mesh.materials.append(MATERIALS[matName])
        uv=mesh.uv_layers.new(name='SurfaceUV')
        for p,smooth in zip(mesh.polygons,g.smooth):
            p.use_smooth=smooth
            normal=p.normal;axis=max(range(3),key=lambda j:abs(normal[j]))
            axes=[j for j in range(3) if j!=axis]
            for loop in p.loop_indices:
                pt=mesh.vertices[mesh.loops[loop].vertex_index].co
                uv.data[loop].uv=(pt[axes[0]]*.7,pt[axes[1]]*.7)
        if matName not in ['interior','seat'] and len(mesh.polygons)<15000:
            mod=obj.modifiers.new('Arêtes usinées','BEVEL');mod.width=.006;mod.segments=2
            mod.limit_method='ANGLE';mod.angle_limit=.6
            mod=obj.modifiers.new('Normales pondérées','WEIGHTED_NORMAL');mod.keep_sharp=True
        totalVerts+=len(mesh.vertices)
        mesh.calc_loop_triangles();totalTriangles+=len(mesh.loop_triangles)
    return totalVerts,totalTriangles


def exterior_bounds():
    vertices=[]
    deps=bpy.context.evaluated_depsgraph_get()
    for obj in bpy.data.objects:
        if obj.type!='MESH' or obj.name.startswith(('ESTIMATE_','STUDIO')):continue
        evaluated=obj.evaluated_get(deps)
        vertices.extend(evaluated.matrix_world@v.co for v in evaluated.data.vertices)
    return ([min(v[j] for v in vertices) for j in range(3)],
            [max(v[j] for v in vertices) for j in range(3)])


def render_setup(record):
    scene=bpy.context.scene
    scene.render.engine='CYCLES';scene.cycles.samples=20
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1200;scene.render.resolution_y=800;scene.render.resolution_percentage=100
    scene.world.color=(.2,.2,.2)
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.025))
    plane=bpy.context.object;plane.name='STUDIO_GROUND'
    plane.data.materials.append(material('Studio',(.11,.12,.105),.8,0))
    target=Vector((0,0,record['dimensions']['height']*.43))
    for loc,power,size in [((4,1,10),2100,7),((-5,0,5),1100,5),((0,-7,7),1800,5)]:
        data=bpy.data.lights.new('Softbox','AREA');data.energy=power;data.shape='DISK';data.size=size
        lamp=bpy.data.objects.new('Softbox',data);scene.collection.objects.link(lamp);lamp.location=loc
        lamp.rotation_euler=(target-lamp.location).to_track_quat('-Z','Y').to_euler()
    camera=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',camera);scene.collection.objects.link(cam)
    L=record['dimensions']['lengthHull'];cam.location=(L*.91,L*.92,L*.63)
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    camera.type='ORTHO';camera.ortho_scale=L*1.48;scene.camera=cam
    scene.view_settings.view_transform='AgX'
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath=str(BLENDS/(record['id']+'.png'))
    bpy.ops.render.render(write_still=True)


def build(record):
    global PARTS,CURRENT
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PARTS={};CURRENT=record
    scene=bpy.context.scene;scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
    finishes(record)
    root=group(record['id'])
    root['variant']=record['name'];root['scale']='One Blender unit = one metre'
    root['fidelity']='Research mesh, exterior surfaces approximate, interior layout unmeasured.'
    root['sources']=json.dumps(record['sources'],ensure_ascii=False)
    if record['layout']=='ft':p=ft(root,record)
    elif record['layout']=='rhomboid':p=rhomboid(root,record)
    elif record['layout'] in ['a7v','casemate']:p=casemate(root,record)
    else:p=standard(root,record)
    interior(root,record,p)
    verts,triangles=flush()
    # Calibrate the exterior envelope in metres, not its individual surfaces.
    # Retain this transform in the report. It is not a fidelity certificate.
    bpy.context.view_layer.update()
    beforeMin,beforeMax=exterior_bounds()
    beforeSize=[b-a for a,b in zip(beforeMin,beforeMax)]
    targetW=record['dimensions'].get('widthWithSkirts',record['dimensions']['width'])
    targetH=record['dimensions']['height']
    targetL=record['dimensions'].get('lengthOverall')
    root.scale=(targetW/beforeSize[0],targetL/beforeSize[1] if targetL else 1,targetH/beforeSize[2])
    root.location.z=-beforeMin[2]*root.scale.z
    root['envelopeCalibration']='Affine fit to published envelope. Individual surfaces unverified.'
    bpy.context.view_layer.update()
    # Export all actual geometry and sockets, no lighting or studio mesh.
    bpy.ops.export_scene.gltf(filepath=str(OUT/(record['id']+'.glb')),export_format='GLB',
        export_extras=True,export_apply=True,export_yup=True,export_cameras=False,export_lights=False)
    if args.render:render_setup(record)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_distance=record['dimensions']['lengthHull']*1.6
            area.spaces.active.region_3d.view_location=(0,0,record['dimensions']['height']*.5)
            area.spaces.active.clip_end=1000
    bpy.ops.wm.save_as_mainfile(filepath=str(BLENDS/(record['id']+'.blend')),compress=True)
    # Measure evaluated, exported vertices independently of the source values.
    mins,maxs=exterior_bounds()
    report={'id':record['id'],'units':'metres','blender':bpy.app.version_string,'sourceDimensions':record['dimensions'],
        'meshExteriorBoundsBlender':{'min':mins,'max':maxs,'size':[b-a for a,b in zip(mins,maxs)]},
        'verticesBeforeModifiers':verts,'trianglesBeforeModifiers':triangles,
        'interiorStatus':'topology-only estimated volumes','surfaceFidelity':'unverified',
        'calibration':{'scaleXYZ':list(root.scale),'boundsBefore':beforeSize,'method':'Affine exterior envelope fit only'},
        'metricScale':1,'glbBytes':(OUT/(record['id']+'.glb')).stat().st_size}
    (BLENDS/(record['id']+'.json')).write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print('MODEL_COMPLETE',record['id'],triangles,report['glbBytes'],flush=True)


if __name__=='__main__':
    catalog=json.loads((ROOT/'assets/vehicles/catalog.json').read_text())
    ids=args.ids.split(',') if args.ids else []
    for record in catalog:
        if not ids or record['id'] in ids:build(record)
