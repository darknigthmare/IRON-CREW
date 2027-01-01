"""Renault FT, conical Girod turret, 37 mm. Blender axes are X right, Y forward.

Primary reference: Lt Goutay, Manuel pratique du char Renault (printed pages)
https://archive.org/details/manuel-pratique-du-char-renault-goutay
7–8: envelope, clearance, track width, gauge and axle separation.
11–17: armour classes, crew, controls, compartment arrangement, towing tail.
18–23: wooden idler (fig. 5), suspension (figs. 6–8), return rollers and links.
61: hand-operated air pump in reach of driver, mounting position estimated.
Visual reference: https://commons.wikimedia.org/wiki/File:FT_17.jpg (silhouette,
access panels and paint layout only). No scan or photograph is incorporated.

This is an original spatial study. Unlisted dimensions, sight lines, fastener
patterns, fittings, colours and seat positions are estimates. The cutaway
illustrates the component order, not a fully reconstructed drivetrain.
"""
import math
from math import sin, cos, tau, atan2, pi
import bpy
import numpy as np
from mathutils import Vector


def coatings(b):
    # The colours are a study based on the museum vehicle, not factory swatches.
    mats = b.finishes
    for name, label, colour, rough, metallic in (
        ('olive', 'Châssis · vert grisé', (.099,.112,.062), .75,.26),
        ('bronze', 'Laiton patiné', (.36,.205,.065), .48,.61),
        ('iron', 'Acier bruni', (.082,.072,.054), .47,.68),
        ('wear', 'Fer poli par contact', (.26,.244,.193), .56,.68),
        ('wood', 'Bois assemblé', (.2,.115,.058), .84,.02),
        ('rim', 'Bandage métallique', (.085,.077,.064), .66,.49),
        ('linen', 'Sangle de toile', (.27,.203,.104), .92,.02),
        ('hide', 'Coussin de cuir', (.10,.049,.023), .52,.02),
        ('lining', 'Parois · teinte estimée', (.325,.303,.228), .75,.19),
        ('camo', 'Livrée trois tons · évocation', (.21,.24,.135), .75,.22),
    ):
        mats[name] = b.material(label,colour,rough,metallic)
    n = 512
    v,u = np.mgrid[:n,:n] * tau/n
    rng = np.random.default_rng(1918)
    noise = rng.normal(0,.026,u.shape)
    waves = np.sin(2*u + .73*np.sin(v)+.37*np.sin(2*v+u))
    waves += .45*np.cos(2*v-u) + .075*np.sin(6*u+5*v) + noise*.22
    index = np.where(waves>.52, 1, np.where(waves<-.43, 2, 0))
    index[np.minimum(abs(waves-.52),abs(waves+.43))<.035] = 3
    palette = np.array([[.15,.168,.093],[.346,.253,.129],[.167,.078,.045],[.07,.064,.043]])
    pixels = np.ones((n,n,4),dtype=np.float32)
    pixels[:,:,:3] = palette[index]*(.99+noise*2+.055*np.cos(6*u+4*v))[:,:,None]
    pixels[rng.random(u.shape)>.994,:3] *= .41
    image = bpy.data.images.new('FT · peinture procédurale',n,n,alpha=True)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    tree = mats['camo'].node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Base Color'])
    # Mottled interior enamel with a sparse pattern of dark pinholes.
    n = 256
    v,u = np.mgrid[:n,:n]*tau/n
    worn = .92 + .048*np.sin(3*u+np.sin(2*v)) + .019*np.cos(4*v-u)
    worn += rng.normal(0,.039,u.shape)
    worn[rng.random(u.shape)>.995] *= .33
    pixels = np.ones((n,n,4),dtype=np.float32)
    pixels[:,:,:3] = worn[:,:,None] * np.array([.325,.303,.228])
    image = bpy.data.images.new('FT · émail intérieur',n,n,alpha=True)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    tree = mats['lining'].node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Base Color'])


class Parts:
    """Primitives batched by material and subassembly for the shared exporter."""
    def __init__(self,b,parent):
        self.b,self.parent = b,parent

    def box(self,name,p,size,mat='olive',angle=0):
        self.b.box(name,p,size,mat,self.parent,angle)

    def disc(self,name,p,r,d,mat='olive',axis='X',n=20,r2=None):
        self.b.cyl(name,p,r,d,mat,self.parent,axis,n,r2)

    def pipe(self,name,points,r=.012,mat='iron'):
        self.b.rope(name,points,r,mat,self.parent)

    def plate(self,name,pts,offset,mat='camo'):
        """Extrude a thin panel while preserving its inside surface."""
        points = list(map(Vector,pts))
        if (points[1]-points[0]).cross(points[2]-points[0]).dot(Vector(offset))<0:
            points.reverse()
        n = len(points)
        faces = [tuple(reversed(range(n))),tuple(range(n,n*2))]
        faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        self.b.geo(name,mat,self.parent).add(points+[p+Vector(offset) for p in points],faces)

    def flank(self,name,x,outline,depth,mat='olive'):
        self.plate(name,[(x,y,z) for y,z in outline],(depth,0,0),mat)

    def strip(self,name,x,width,a,b,t,mat='olive'):
        angle = atan2(b[1]-a[1],b[0]-a[0])
        self.box(name,(x,(a[0]+b[0])/2,(a[1]+b[1])/2),(width,math.dist(a,b),t),mat,angle)

    def stud(self,p,normal=(0,0,1),r=.012,mat='iron'):
        # Low polygon domed head, with a tucked-in base. No hidden cap.
        rot = Vector(normal).to_track_quat('Z','Y').to_matrix()
        verts = [(r*rad*cos(j*tau/8),r*rad*sin(j*tau/8),r*z)
                 for z,rad in [(-.22,1),(.28,.95),(.66,.62)] for j in range(8)]
        faces = [(k+i,k+(i+1)%8,k+(i+1)%8+8,k+i+8) for k in (0,8) for i in range(8)]
        faces.append(tuple(range(16,24)))
        self.b.geo('Fixations bombées',mat,self.parent).add(verts,faces,p,rot,True)

    def turn(self,name,p,sections,mat='olive',axis='Z',n=56):
        self.b.geo(name,mat,self.parent).lathe(p,sections,axis,n)


def track_path(front,rear):
    # Approximate the two wheel arcs with a dense sampling, then split the
    # closed loop into 32 connected rigid shoes. The flat run rests on cleats.
    a,b = -.12,2.50
    path = [(rear-.048,.889)]
    path += [(front+.5*sin(u),.725+.5*cos(u)) for u in np.linspace(a,b,85)]
    path += [(1.025,.033),(-.887,.033)]
    path += [(rear+.42*sin(u),.47+.42*cos(u)) for u in np.linspace(3.54, tau+a,85)]
    path.append(path[0])
    path = np.array(path)
    distance = np.r_[0,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]
    return path,distance


def running_gear(p,features):
    front = features['idlerSprocketWheelbase']/2
    rear = -front
    width = features['trackWidth']
    path,distance = track_path(front,rear)
    samples = np.linspace(0,distance[-1],features['trackLinksPerSide']+1)
    links = np.stack([np.interp(samples,distance,c) for c in path.T],axis=1)
    for side in (-1,1):
        x = side*features['trackGauge']/2
        for a,b in zip(links,links[1:]):
            y,z = (a+b)/2
            dy,dz = b-a
            angle = atan2(dz,dy)
            length = math.hypot(dy,dz)
            def shoe(name,along,height,dimensions,mat):
                pos = (x,y+along*cos(angle)-height*sin(angle),z+along*sin(angle)+height*cos(angle))
                p.box(name,pos,dimensions,mat,angle)
            shoe('Tuiles',0,0,(width,length-.006,.028),'track')
            shoe('Saillies des patins',-.36*length,.023,(width-.006,.025,.02),'wear')
            shoe('Maillons intérieurs',0,-.025,(.102,length*.87,.027),'iron')
            p.disc('Axes de patins',(x,*a),.015,.247,'rim',n=10)
        # Iron tyre around a timber idler with a mosaic of wedges, fig. 5.
        p.disc('Cercles de renvoi',(x,front,.725),.457,.162,'rim',n=56)
        p.disc('Poulie en bois',(x,front,.725),.439,.172,'wood',n=56)
        for i in range(16):
            u = i*tau/16
            points = [(front+r*cos(a),.725+r*sin(a)) for r,a in
                      [(.142,u-.19),(.434,u-.19),(.434,u+.19),(.142,u+.19)]]
            p.flank('Mosaïque de renvoi',x+.086*side,points,.006*side,'olive')
            p.stud((x+.093*side,front+.385*cos(u),.725+.385*sin(u)),(side,0,0))
        p.disc('Palier de renvoi',(x,front,.725),.15,.21,'olive',n=36)
        p.disc('Axe de renvoi',(x,front,.725),.061,.286,'iron')
        p.disc('Écrou de renvoi',(x,front,.725),.032,.32,'bronze',n=6)
        for y,z,r,depth,mat in [(rear,.47,.357,.14,'iron'),(rear,.47,.308,.151,'olive'),
                                (rear,.47,.234,.163,'rim'),(rear,.47,.119,.265,'olive')]:
            p.disc('Barbotin',(x,y,z),r,depth,mat,n=40)
        for i in range(features['sprocketTeeth']):
            u = i*tau/features['sprocketTeeth']
            p.box('Denture',(x,rear+.366*sin(u),.47+.366*cos(u)),(.118,.068,.071),'wear',-u)
            p.stud((x+side*.081,rear+.263*sin(u),.47+.263*cos(u)),(side,0,0),.014,'wear')
        for i in range(features['upperRollersPerSide']):
            y = rear+.19+i*.417
            z = .769+.122*(y-rear)
            p.disc('Rouleaux porteurs',(x,y,z),.075,.141,'rim')
            p.disc('Axes des rouleaux',(x,y,z),.028,.24,'iron',n=12)
        p.strip('Longeronnet',x+.089*side,.028,(-1.38,.73),(.937,1.015),.084)
        # Groups of 2+2 at the rear and 2+3 at the front. See fig. 7.
        for start,count in [(-.89,2),(-.42,2),(.052,2),(.515,3)]:
            for i in range(count):
                y = start+.215*i
                p.disc('Galets en acier',(x,y,.185),.102,.165,'rim',n=24)
                p.disc('Flasques des galets',(x,y,.185),.084,.177)
                p.disc('Axe de galet',(x,y,.185),.035,.243,'iron',n=12)
            end = start+(count-1)*.215
            p.flank('Chariots',x+.09*side,[(start-.048,.191),(start,.149),(end,.149),
                    (end+.048,.191),(end,.23),((start+end)/2,.292),(start,.23)],.014*side)
        for y,count in ((-.54,12),(.45,8)):
            for j in range(count):
                p.box('Ressorts à lames',(x,y,.305+.008*j),(.096,.87-.045*j,.007),'rim')
            p.box('Étriers',(x,y,.339),(.148,.107,.166))
        outline = [(-1.47,.34),(-1.37,.252),(1.047,.252),(1.58,.563),
                   (1.58,.624),(-1.37,.564),(-1.47,.50)]
        for direction in (-1,1):
            p.flank('Longerons',x+direction*.109,outline,direction*.015,'camo')
        for y in (-1.258,-.486,.468,1.038):
            p.flank('Renforts latéraux',x+side*.124,[(y-.054,.298),(y+.054,.298),
                    (y+.069,.562),(y-.069,.562)],side*.009,'olive')
            for z in (.326,.43,.532):
                p.stud((x+side*.134,y,z),(side,0,0),.014,'wear')
        for j in range(2):
            z = .268+j*.296
            p.strip('Lisses du longeron',x+side*.126,.015,(-1.32,z),(1.04,z+.038*j),.018,'olive')
        p.strip('Entretoises',x,.256,(-1.376,.565),(1.58,.625),.02)
        for i in range(17):
            y = -1.32+.17*i
            p.stud((x+side*.125,y,.52+.02*(y+1.32)),(side,0,0))
            if y<1:p.stud((x+side*.125,y,.294),(side,0,0))
        p.box('Supports des paliers',(x+side*.122,1.33,.65),(.045,.344,.055),'iron')
        p.strip('Fourche de tension',x+side*.119,.031,(.79,.742),(1.4,.725),.032,'wear')
        p.box('Support guide',(x,.77,.624),(.265,.193,.058))
        p.disc('Tige de suspension',(x,.77,.828),.038,.402,'iron','Z')
        p.pipe('Ressort de suspension',[(x+.069*cos(u),.77+.069*sin(u),.665+.0055*u)
                                      for u in np.linspace(0,8*tau,99)],.014,'wear')
        for z in (.658,.955):
            p.disc('Plateaux du ressort',(x,.77,z),.086,.034,'olive','Z')
        p.strip('Appui de suspension',side*.575,.198,(.77,.951),(.77,1.028),.145)
        p.disc('Axe transversal arrière',(side*.51,rear,.47),.079,.242,'iron')
        p.box('Palier arrière',(x,rear,.671),(.189,.111,.256))



def hull(h,front,record):
    # Goutay pp. 11, 14–17. The shell is hollow all the way from pedal box
    # to engine bay. Lower hatches, visor and cupola ports are actual openings.
    dims = record['dimensions']
    bottom = record['measuredFeatures']['hullClearance']
    aft = front-dims['lengthHull']
    end = front-dims['lengthOverall']
    half = .49
    deck = 1.342
    h.box('Fond de caisse',(0,-.335,bottom+.003),(.98,2.67,.006),'olive')
    h.plate('Plancher avant',[(-.49,1,.5),(.49,1,.5),(.234,1.79,.596),
                              (-.234,1.79,.596)],(0,0,.008))
    h.strip('Fond arrière',0,.98,(-1.67,.506),(aft+.009,.889),.008)
    h.box('Tableau arrière',(0,aft+.008,.978),(.986,.016,.186),'camo')
    h.plate('Nez',[(-.227,1.79,.594),(.227,1.79,.594),(.318,1.79,.89),
                   (-.318,1.79,.89)],(0,.016,0))
    for x in (-.174,-.087,0,.087,.174):
        h.stud((x,1.807,.63),(0,1,0),.014,'olive')
    # Observation shutter mounted above the paired, sloping entry doors.
    for z,depth in [(1.135,.121),(1.291,.10)]:
        h.box('Volet du mécanicien',(0,1.147,z),(.626,.016,depth),'camo')
    h.box('Casquette de vision',(0,1.17,1.252),(.25,.05,.016),'iron')
    for s in (-1,1):
        h.box('Joues de visière',(s*.202,1.147,1.218),(.224,.016,.05),'camo')
        h.disc('Charnières du volet',(s*.186,1.165,1.336),.022,.177,'olive')
        for x in (.127,.249):
            h.box('Ferrures du volet',(s*x,1.164,1.311),(.027,.018,.065),'olive')
            h.stud((s*x,1.174,1.29),(0,1,0))
        for z in (1.11,1.18,1.254):
            h.stud((s*.286,1.155,z),(0,1,0),.011,'olive')
        h.strip('Portes jumelles',s*.157,.309,(1.148,1.077),(1.798,.89),.008,'camo')
        for y in (1.235,1.635):
            z = 1.081-(y-1.148)*.287
            h.strip('Pentures',s*.263,.125,(y,z),(y+.047,z-.0135),.016)
            h.stud((s*.227,y+.017,z+.004))
            h.disc('Gonds',(s*.315,y+.024,z+.002),.016,.098,'iron','Y')
        h.pipe('Anneaux des portes',[(s*.066,1.374,1.014),(s*.066,1.387,1.054),
                       (s*.066,1.492,1.024),(s*.066,1.51,.977)],.009,'olive')
        # Front shoulders slope in plan. The observation slit crosses each face.
        def cheek(f):
            return (.49-.175*f,.807+.34*f)
        def panel(f0,f1,z0,z1):
            x0,y0 = cheek(f0)
            x1,y1 = cheek(f1)
            h.plate('Joues avant',[(s*x0,y0,z0),(s*x1,y1,z0),(s*x1,y1,z1),
                     (s*x0,y0,z1)],(.014*s,.007,0))
        panel(0,1,1.071,1.198)
        panel(0,1,1.238,deck)
        panel(0,.24,1.198,1.238)
        panel(.77,1,1.198,1.238)
        for f in (.1,.885):
            x,y = cheek(f)
            for z in (1.109,1.193,1.302):
                h.stud(((x+.015)*s,y+.007,z),(s,.5,0),.013,'olive')
        h.flank('Carrosserie',s*half,[(aft+.015,.889),(-1.67,.502),(1,.502),
                (.807,1.075),(.807,deck),(-.273,deck),(aft+.015,1.069)],s*.016,'camo')
        points = [(s*.49,.807,1.075),(s*.49,1,.502),(s*.234,1.79,.596),
                  (s*.313,1.79,.89),(s*.313,1.147,1.075)]
        # Avoid automatic n-gon triangulation twisting the mirrored plate.
        for a,b,c in ((0,1,4),(1,3,4),(1,2,3)):
            h.plate('Épaulements',[points[a],points[b],points[c]],(.012*s,0,0))
        for i in range(20):
            y = -1.986+i*.143
            z = deck-.036+min(0,y+.273)*.144
            h.stud((s*.507,y,z),(s,0,0),.012,'olive')
            if y> -1.667:h.stud((s*.507,y,.55),(s,0,0))
        for y in (-1.077,-.273,.737):
            h.box('Éclisses latérales',(s*.509,y,.919),(.015,.083,.566),'olive')
            for j in range(6):
                h.stud((s*.52,y,.686+j*.091),(s,0,0),.012)
        # Roof panel cut around the turret ring. Build as flat sectors.
        h.plate('Toit de conduite',[(0,.815,deck),(s*.49,.804,deck),
                (s*.316,1.15,deck),(0,1.15,deck)],(0,0,.006))
        h.strip('Trappes moteur',.247*s,.486,(-.273,1.342),(aft+.001,1.065),.008,'camo')
        for y in (-.65,-1.23,-1.76):
            z = 1.347+(y+.273)*.144
            h.box('Pentures moteur',(s*.412,y,z),(.172,.053,.019),'olive',.144)
            h.disc('Gonds moteur',(s*.488,y,z),.016,.115,'iron','Y')
            h.stud((s*.356,y,z+.008))
        h.pipe('Poignées moteur',[(s*.194,-1,1.235),(s*.194,-1,1.293),
                     (s*.194,-1.155,1.271),(s*.194,-1.155,1.216)],.011,'iron')
    # Deck around through-hole. Irregular rear edge meets the engine covers.
    for i in range(64):
        def ring(j,r):
            u = j*tau/64
            return (r*cos(u),.325+r*sin(u),deck)
        def frame(j):
            x,y,_ = ring(j,1)
            y -= .325
            scale = min(.49/max(abs(x),1e-6),(.49 if y>0 else .598)/max(abs(y),1e-6))
            return ring(j,scale)
        pts = [ring(i,.449),frame(i),frame(i+1),ring(i+1,.449)]
        h.plate('Toit de caisse',pts,(0,0,.006),'olive')
    h.strip('Lanterneau',0,.189,(-.293,1.366),(aft+.081,1.103),.063)
    for y in (-.486,-.823):
        h.disc('Bouchons protégés',(0,y,1.399+(y+.29)*.144),.064,.026,'iron','Z')
    # In the absence of a numbered hull, side and routing of this silencer
    # are illustrative. No exhaust pipe is inferred inside the crew space.
    h.disc('Pot d’échappement',(-.598,-1.333,1.076),.081,.799,'iron','Y')
    for y in (-1.648,-1.01):
        h.disc('Colliers',(-.598,y,1.076),.089,.046,'olive','Y')
        h.box('Pattes du pot',(-.537,y,1.076),(.1,.047,.045),'olive')
    h.pipe('Conduit',[(-.477,-.769,1.134),(-.555,-.804,1.134),(-.598,-.847,1.076),
             (-.598,-1,1.076)],.032,'iron')
    h.turn('Échappement',(-.598,-1.9,1.076),[(.023,.124),(.023,0),(.031,0),(.031,.21)],'iron','Y',20)
    for s in (-1,1):
        h.pipe('Manilles avant',[(s*.216,1.725,.703),(s*.217,1.83,.689),
                 (s*.217,1.846,.66),(s*.217,1.83,.622),(s*.216,1.725,.615)],.015)
    # Detachable tail assembly. Rear chains and their shackles are stowed
    # on the tail (Goutay p. 17), and hidden together for a no-tail view.
    tail = h.b.group('FT_TAIL',h.parent)
    tail['lengthAdded'] = dims['lengthOverall']-dims['lengthHull']
    h = Parts(h.b,tail)
    h.disc('Traverse arrière',(0,end+.17,.793),.031,.654,'olive')
    profile = [(aft+.098,.97),(aft-.26,.949),(end+.28,.878),(end+.08,.79),
               (end+.007,.691),(end+.007,.634),(end+.08,.578),(end+.32,.53),
               (aft-.27,.503),(aft+.248,.653)]
    for a,c in zip(profile[3:],profile[4:]):
        h.strip('Patin de queue',0,.655,a,c,.014)
    for s in (-1,1):
        h.flank('Queue amovible',s*.319,profile,s*.011,'camo')
        for a,c in zip(profile,profile[1:]):
            h.strip('Cornières de queue',s*.317,.053,a,c,.014)
            h.stud((s*.331,max(a[0],end+.024),a[1]),(s,0,0))
        for y,z in ((aft+.048,.911),(aft+.136,.704)):
            h.disc('Broches de queue',(s*.367,y,z),.038,.246,'iron')
        h.pipe('Manilles arrière',[(s*.216,aft,.965),(s*.217,aft-.105,.951),
                 (s*.217,aft-.121,.922),(s*.217,aft-.105,.884),(s*.216,aft,.877)],.015)
        # Linked chain draped down from the rear attachment onto the skid.
        for j in range(13):
            y = aft-.118-.049*j
            z = .91-.352*sin(min(j/8,1)*pi/2)
            a = atan2(.069*cos(min(j/8,1)*pi/2),.049)
            points = []
            for u in np.linspace(0,tau,13):
                dy,dx = .033*cos(u),.016*sin(u)
                dz = dx if j%2 else 0
                points.append((s*.216+(0 if j%2 else dx),y+cos(a)*dy-sin(a)*dz,z+sin(a)*dy+cos(a)*dz))
            h.pipe('Chaînes de queue',points,.005,'wear')


def shell(p,name,z0,z1,r0,r1,thickness,mat='camo',start=0,stop=tau,n=64,cy=0):
    """Hollow tapered segment, useful for apertures and separate doors."""
    rings = [(r0,z0),(r1,z1),(r1-thickness,z1),(r0-thickness,z0)]
    vertices = [(r*cos(u),cy+r*sin(u),z) for u in np.linspace(start,stop,n+1)
                for r,z in rings]
    faces = [(4*i+k,4*i+4+k,4*i+4+(k+1)%4,4*i+(k+1)%4)
             for i in range(n) for k in range(4)]
    if stop-start<tau-.0001:
        faces.extend([(0,1,2,3),(4*n+3,4*n+2,4*n+1,4*n)])
    p.b.geo(name,mat,p.parent).add(vertices,faces)


def turret(b,root):
    pivot = b.group('PIVOT_TURRET',root)
    pivot.location = (0,.325,1.35)
    t = Parts(b,b.group('EXTERIOR_TURRET',pivot))
    t.turn('Couronne',(0,0,0),[(.448,.028),(.448,-.007),(.515,-.007),(.531,.004),
                               (.531,.018),(.525,.029),(.448,.028)],'iron')
    t.turn('Collerette',(0,0,0),[(.476,.023),(.53,.023),(.537,.033),(.521,.055),(.476,.055)],'olive')
    # The cast side shell is interrupted at the front mantle and two rear doors.
    for sign in (-1,1):
        start,stop = (-.794,1.132) if sign==1 else (pi-1.132,pi+.794)
        shell(t,'Moulage Girod',.044,.48,.519,.409,.022,'camo',start,stop,26)
        a = -pi/2 if sign==1 else -pi/2-.777
        # The paired exit doors each have a narrow, through-cut observation port.
        def door(z0,z1,start=0,end=.777):
            r = lambda z:.537-.253*z
            shell(t,'Portes de secours',z0,z1,r(z0),r(z1),.019,'camo',
                  a+start+.003,a+end-.003,max(2,round(10*(end-start))))
        door(.043,.303)
        door(.331,.483)
        door(.303,.331,0,.228)
        door(.303,.331,.546,.777)
        for z in (.115,.392):
            r = .543-.253*z
            x,y = sign*.7*r,-.714*r
            t.disc('Gonds des portes',(x,y,z),.023,.119,'olive','Z',16)
            t.pipe('Pentures de secours',[(x+sign*.055,y+.052,z),(x,y,z),
                   (x-sign*.067,y-.052,z)],.017,'olive')
        t.pipe('Poignées de secours',[(sign*.099,-.492,.145),(sign*.099,-.539,.145),
               (sign*.099,-.516,.25),(sign*.099,-.465,.25)],.01,'iron')
    for j in range(32):
        u = j*tau/32
        t.stud((.522*cos(u),.522*sin(u),.052),(cos(u),sin(u),.25),.01,'olive')
    # Circular shoulder transitions into sloping roof with open cupola throat.
    t.turn('Toiture moulée',(0,0,0),[(.411,.466),(.411,.481),(.402,.494),(.37,.507),
              (.27,.54),(.204,.558),(.18,.555),(.18,.536),(.262,.52),(.386,.478),
              (.39,.461),(.411,.466)],'camo')
    for i in range(12):
        u = tau*i/12
        t.stud((.36*cos(u),.36*sin(u),.512),r=.012,mat='olive')
    shell(t,'Embase de coupole',.536,.612,.208,.186,.018,'olive')
    for i in range(3):
        angle = pi/2 + i*tau/3
        shell(t,'Montants de coupole',.612,.654,.187,.187,.019,'olive',
              angle+.48,angle+tau/3-.48,12)
    # Continuous open view directly through all three gaps. Dome closes above.
    shell(t,'Collerette de coupole',.654,.67,.193,.193,.014,'iron')
    t.turn('Champignon relevable',(0,0,0),[(.18,.655),(.238,.655),(.238,.668),(.234,.708),
              (.219,.741),(.194,.762),(.152,.778),(.09,.788),(.024,.79),(.024,.772),
              (.084,.77),(.17,.751),(.21,.721),(.217,.667),(.18,.667),(.18,.655)],'camo')
    t.disc('Obturateur de fanion',(0,0,.781),.031,.01,'iron','Z')
    for i in range(8):
        u = tau*i/8
        t.stud((.231*cos(u),.231*sin(u),.714),(cos(u),sin(u),.48),.009,'olive')
    # Front frame around the gun instead of a solid turret intersecting crew.
    t.plate('Front de tourelle',[(-.23,.465,.038),(.23,.465,.038),(.187,.358,.488),
            (-.187,.358,.488)],(0,.026,0))
    t.box('Embase du masque',(0,.459,.262),(.356,.067,.309),'olive',.211)
    for x in (-.148,.148):
        for z in (.15,.261,.389):
            t.stud((x,.496-(z-.261)*.215,z),(0,1,.215),.013)
    gun = b.group('PIVOT_GUN',t.parent)
    gun.location = (0,.482,.301)
    g = Parts(b,gun)
    g.box('Masque extérieur',(0,.017,0),(.253,.105,.195),'iron')
    g.disc('Tourillons',(0,.05,0),.074,.271,'olive')
    # Bore diameter follows the nominal 37 mm calibre. Outside profile estimated.
    g.turn('Canon court de 37',(0,.075,0),[(.063,0),(.06,.083),(.048,.102),
           (.038,.249),(.036,.391),(.032,.4),(.0185,.4),(.0185,.215)],'iron','Y',40)
    g.turn('Bague de bouche',(0,.075,0),[(.036,.351),(.038,.354),(.038,.398),
           (.035,.402),(.0185,.402),(.0185,.392)],'wear','Y',40)
    g.disc('Ombre de bouche',(0,.31,0),.018,.006,'dark','Y')
    for s in (-1,1):
        g.disc('Manchons latéraux',(s*.091,.137,.049),.03,.187,'iron','Y')
        g.disc('Extrémités des manchons',(s*.091,.233,.049),.018,.009,'rim','Y')
    return pivot


def seat(b,parent,role,location,height):
    dock = b.group('SEAT_'+role,parent)
    dock.location = location
    dock['confidence'] = 'Position estimée, non relevée. Commandes et portée de vue indicatives.'
    eye = b.group('SOCKET_'+role,dock)
    eye.location = (0,0,height)
    eye['purpose'] = 'Œil de visite. Hauteur choisie pour observer par la fente. Non mesurée.'
    return Parts(b,dock)


def interior(b,root,pivot):
    inside = b.group('INTERIOR_LAYOUT',root)
    inside['status'] = 'Goutay pp. 11–17. Organes décrits, dimensions et positionnement estimés.'
    p = Parts(b,inside)
    driver = seat(b,inside,'driver',(0,.822,.59),.628)
    # Leather cushion and textile backstrap in place of a rigid backrest.
    driver.box('ESTIMATE_Socle',(0,0,-.041),(.391,.36,.056),'iron')
    driver.box('ESTIMATE_Coussin cuir',(0,0,.006),(.423,.389,.072),'hide')
    for s in (-1,1):
        driver.pipe('ESTIMATE_Passepoil',[(s*.204,-.182,.035),(s*.204,.182,.035),
                    (0,.182,.035)],.004,'linen')
        driver.pipe('ESTIMATE_Attaches sangle',[(s*.427,-.24,.006),(s*.422,-.249,.285),
                    (s*.438,-.25,.408)],.014,'iron')
        driver.disc('ESTIMATE_Boucles',(s*.422,-.244,.312),.02,.124,'bronze','Z')
    for i in range(12):
        def strap(j):
            x = j/6-1
            return (.42*x,-.29+.046*x*x)
        a,c = strap(i),strap(i+1)
        driver.plate('ESTIMATE_Sangle toile',[(*a,.248),(*c,.248),(*c,.364),
                     (*a,.364)],(0,.007,0),'linen')
    p.box('ESTIMATE_Faux plancher',(0,.23,.541),(.864,1.246,.02),'rim')
    p.strip('ESTIMATE_Plancher avant',0,.541,(.795,.541),(1.74,.613),.016,'rim')
    for i in range(44):
        y = -.354+i*.046
        p.box('ESTIMATE_Tôle striée',(0,y,.553+max(0,y-.795)*.076),
              (.736 if y<.793 else .496,.009,.009),'wear',.076)
    for s in (-1,1):
        for y in (-.193,.508):
            p.box('ESTIMATE_Nervures',(s*.474,y,.922),(.031,.039,.731),'lining')
        # Side bins beneath the gunner, simplified closed lids only.
        p.box('ESTIMATE_Casiers de bord',(s*.382,.115,.792),(.174,.735,.463),'olive')
        for i in range(5):
            y = -.174+i*.145
            p.box('ESTIMATE_Couvercles',(s*.292,y,.8),(.014,.136,.397),'lining')
            p.box('ESTIMATE_Loquets',(s*.275,y,.911),(.023,.055,.04),'iron')
        # Two long steering levers and separate throttle / selector levers.
        p.box('ESTIMATE_Socles de direction',(s*.23,1.148,.621),(.069,.152,.091),'iron')
        p.disc('ESTIMATE_Pivots de direction',(s*.23,1.14,.647),.041,.092,'bronze')
        p.pipe('ESTIMATE_Leviers de direction',[(s*.23,1.14,.634),(s*.229,1.196,.749),
               (s*.196,1.114,.911),(s*.196,1.112,1.023)],.014,'wear')
        p.disc('ESTIMATE_Poignées',(s*.196,1.112,.963),.022,.119,'hide','Z')
        for z in (.915,1.015):
            p.disc('ESTIMATE_Viroles',(s*.196,1.112,z),.024,.012,'bronze','Z')
        p.box('ESTIMATE_Carter leviers',(s*.304,.921,.635),(.096,.243,.133),'olive')
        p.box('ESTIMATE_Coulisses',(s*.304,.921,.706),(.035,.166,.012),'dark')
        p.pipe('ESTIMATE_Manettes',[(s*.304,.955,.686),(s*.271,.938,.833)],.012,'iron')
        p.disc('ESTIMATE_Pommeaux',(s*.271,.938,.848),.026,.041,'wood','Z')
        # Shutters below the three observation slits.
        for z in (1.118,1.157):
            p.stud((s*.139,1.136,z),(0,-1,0),.014,'bronze')
        p.box('ESTIMATE_Guides visière',(s*.108,1.128,1.165),(.022,.02,.159),'wear')
        p.box('ESTIMATE_Brides de visière',(s*.306,1.127,1.212),(.032,.026,.267),'olive')
        for z in (1.116,1.218,1.302):
            p.stud((s*.306,1.114,z),(0,-1,0),.012,'wear')
        # Internal door latches and sliding bolts, location illustrative.
        p.plate('ESTIMATE_Plaques de verrou',[(s*.132,1.218,1.044),(s*.239,1.218,1.044),
                (s*.239,1.333,1.011),(s*.132,1.333,1.011)],(0,0,-.013),'olive')
        p.disc('ESTIMATE_Verrous',(s*.215,1.267,1.004),.015,.145,'wear')
        p.pipe('ESTIMATE_Poignées de verrou',[(s*.168,1.267,1.004),(s*.168,1.264,.977),
               (s*.092,1.264,.977)],.011,'iron')
    p.box('ESTIMATE_Obturateur frontal',(0,1.126,1.156),(.2,.017,.063),'olive')
    p.disc('ESTIMATE_Vis moletée',(0,1.108,1.157),.021,.031,'bronze','Y')
    for x in (-.137,0,.137):
        p.pipe('ESTIMATE_Tiges de pédales',[(x,1.422,.599),(x,1.57,.685)],.018,'iron')
        p.box('ESTIMATE_Pédales',(x,1.57,.691),(.094,.137,.027),'wear',.91)
        for j in range(4):
            p.box('ESTIMATE_Rainures de pédales',(x,1.531+.018*j,.67+.023*j),
                  (.083,.008,.009),'rim',.91)
    # Goutay p. 61 locates the auxiliary hand pump within reach, with no
    # specific side indicated. Its pipe disappears under the raised floor.
    p.disc('ESTIMATE_Pompe à main',(-.34,1.019,.817),.033,.247,'bronze','Z')
    for z in (.721,.911):
        p.disc('ESTIMATE_Brides pompe',(-.34,1.019,z),.039,.02,'iron','Z')
        p.box('ESTIMATE_Support pompe',(-.38,1.019,z),(.076,.03,.021),'iron')
    p.disc('ESTIMATE_Tige de pompe',(-.34,1.019,.962),.009,.12,'wear','Z')
    p.disc('ESTIMATE_Poignée de pompe',(-.34,1.019,1.021),.016,.103,'wood')
    p.pipe('ESTIMATE_Conduit de pompe',[(-.34,1.019,.697),(-.34,1.019,.626),
           (-.326,.937,.61),(-.267,.758,.594),(-.267,.72,.54)],.008,'bronze')
    # Rear bulkhead with two ventilation shutters, tank and cooling equipment.
    p.box('ESTIMATE_Cloison moteur',(0,-.263,.937),(.961,.022,.791),'lining')
    for s in (-1,1):
        p.box('ESTIMATE_Volets de cloison',(s*.302,-.239,1.091),(.197,.027,.328),'olive')
        for j in range(7):
            p.box('ESTIMATE_Ouïes',(s*.302,-.21,.977+j*.037),(.163,.029,.015),'rim',-.48)
        for z in (.611,.789,.991,1.221):
            p.stud((s*.136,-.251,z),(0,1,0),.014)
    p.box('ESTIMATE_Réservoir',(0,-.427,.927),(.688,.288,.628),'engine')
    for x in (-.197,.197):
        p.box('ESTIMATE_Cerclages',(x,-.427,.927),(.041,.298,.636),'iron')
    p.disc('ESTIMATE_Ventilateur',(0,-.685,.915),.164,.118,'iron','Y')
    p.box('ESTIMATE_Radiateur',(0,-.799,.905),(.657,.105,.501),'rim')
    for j in range(21):
        p.box('ESTIMATE_Ailettes',(-.3+j*.03,-.798,.905),(.008,.127,.493),'wear')
    p.box('ESTIMATE_Boîte',(0,-1.082,.785),(.416,.374,.321),'engine')
    p.disc('ESTIMATE_Transmission',(0,-1.319,.77),.084,.623,'iron')
    p.box('ESTIMATE_Bloc moteur',(0,-1.659,.847),(.36,.615,.381),'engine')
    for j in range(4):
        p.disc('ESTIMATE_Cylindres',(0,-1.911+j*.143,1.044),.069,.093,'iron','Z')
    turret_inner = b.group('INTERIOR_TURRET',pivot)
    turret_inner['status'] = 'Chef debout ou semi-accroupi. Aucun siège rigide documenté ici.'
    seat(b,turret_inner,'commander',(0,-.044,-.059),.692)
    q = Parts(b,turret_inner)
    q.turn('ESTIMATE_Chemin de roulement',(0,0,0),[(.44,.006),(.44,-.027),(.453,-.027),
           (.453,.006),(.44,.006)],'wear')
    for i in range(12):
        u = tau*i/12 + pi/12
        q.stud((.219*cos(u),.219*sin(u),.532),(0,0,-1),.012,'iron')
    for i in range(3):
        for v in (-.58,.58):
            u = pi/2 + tau*i/3 + v
            q.stud((.168*cos(u),.168*sin(u),.631),(-cos(u),-sin(u),0),.008,'wear')
    q.box('ESTIMATE_Enveloppe de culasse',(0,.334,.301),(.144,.217,.138),'rim')
    q.disc('ESTIMATE_Bague de culasse',(0,.229,.301),.054,.031,'wear','Y')
    q.disc('ESTIMATE_Fond de culasse',(0,.208,.301),.038,.017,'iron','Y')
    for s in (-1,1):
        q.box('ESTIMATE_Ferrures du masque',(s*.116,.407,.295),(.03,.055,.254),'iron')
        q.disc('ESTIMATE_Axes du masque',(s*.116,.371,.305),.029,.032,'wear','Y')
        q.disc('ESTIMATE_Écrous de masque',(s*.116,.353,.305),.017,.015,'bronze','Y',6)
        for z in (.203,.386):
            q.stud((s*.116,.377,z),(0,-1,0),.012,'wear')
        for z in (.246,.355):
            q.stud((s*.058,.222,z),(0,-1,0),.009,'wear')
        q.pipe('ESTIMATE_Prises',[(s*.103,.397,.319),(s*.121,.256,.334),
                (s*.121,.24,.209),(s*.096,.352,.181)],.016,'iron')
        q.disc('ESTIMATE_Poignées de masque',(s*.121,.252,.263),.022,.101,'wood','Z')
    q.pipe('ESTIMATE_Serrage tourelle',[(.335,.25,.006),(.307,.198,.083),(.262,.158,.083)],.015)
    q.disc('ESTIMATE_Molette',(.262,.158,.083),.025,.052,'bronze','Z')


def build_ft(root,record,b):
    coatings(b)
    shell_root = b.group('EXTERIOR_HULL',root)
    shell_root['hollow'] = True
    shell_root['reference'] = 'Goutay, Manuel pratique du char Renault, p. 7–8, 11–23, fig. 1–8'
    shell_root['limits'] = 'Dimensions secondaires, angles, ferrures et livrée estimés. Aucune mesure sur photographie.'
    h = Parts(b,shell_root)
    running_gear(h,record['measuredFeatures'])
    # Use the actual front cleat rather than the idler centre to locate the
    # rear face and tail. Scale must stay within 1 mm/m after modifiers.
    front = max(y for name,mat,parent in [('Tuiles','track',shell_root),
                ('Saillies des patins','wear',shell_root)]
                for _,y,_ in b.geo(name,mat,parent).verts)
    hull(h,front,record)
    pivot = turret(b,root)
    interior(b,root,pivot)
    return pivot


def prepare_ft_mesh(name,mesh,mats):
    """Distinguish inner faces without duplicating panels. Leave compound
    details and adjoining sheet metal edges at their authored dimensions."""
    if name in {'Moulage Girod','Portes de secours','Toiture moulée','Champignon relevable',
                'Embase de coupole','Montants de coupole','Front de tourelle'}:
        reference = Vector((0,0,.25))
    elif name in {'Joues de visière','Nez','Volet du mécanicien','Joues avant',
                  'Carrosserie','Épaulements','Portes jumelles','Toit de conduite','Toit de caisse'}:
        reference = Vector((0,.738,.954))
    else:
        reference = None
    if reference is not None:
        mesh.materials.append(mats['lining'])
        for poly in mesh.polygons:
            inner = (reference-poly.center).dot(poly.normal)>.055
            if name=='Épaulements':
                inner = poly.center.x*poly.normal.x < -.055
            if inner:
                poly.material_index=1
            if name in {'Embase de coupole','Montants de coupole','Moulage Girod','Portes de secours'}:
                poly.use_smooth = abs(poly.normal.z)<.35
    # Prevent shrinkage of linked shoes, compound fasteners and tangential
    # surfaces. Bevelling every individual pin triples the exported triangle count.
    if name in {'Longerons','Renforts latéraux','Masque extérieur','Embase du masque',
                'Chariots','Cornières de queue','Lanterneau','Gonds des portes',
                'Cercles de renvoi','Poulie en bois','Galets en acier','Flasques des galets',
                'Barbotin','Rouleaux porteurs','Pot d’échappement','Colliers','Plateaux du ressort',
                'Palier de renvoi','Broches de queue','Supports des paliers'}:
        return .003
    return 0
