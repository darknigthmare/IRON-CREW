"""Tiger I, early cupola. Metric photo study of the Bovington silhouette.

Hard references are in the catalogue. The deck profile, details and fittings
are estimated from the museum's oblique views, not measured plans of 131.
"""
from math import cos, sin, tau, pi, atan2, dist
from mathutils import Matrix


def build_tiger(root, api):
    hull = api.group('EXTERIOR_HULL', root)
    pivot = api.group('PIVOT_TURRET', root)
    pivot.location = (0, -.165, 1.78)
    turret = api.group('EXTERIOR_TURRET', pivot)
    gun = api.group('PIVOT_GUN', turret)
    gun.location = (0, .97, .415)
    box, cyl, geo, rope = api.box, api.cyl, api.geo, api.rope

    def section(name, half_width, profile, parent=hull, finish='paint'):
        # CCW perimeter in the YZ plane.
        size = len(profile)
        pts = [(x,y,z) for x in (-half_width,half_width) for y,z in profile]
        faces = [tuple(reversed(range(size))), tuple(range(size,2*size))]
        for i in range(size):
            j = (i+1) % size
            faces.append((i,j,size+j,size+i))
        geo(name,finish,parent).add(pts,faces)

    def ring(name, origin, r, depth, width, parent, axis='X', finish='paint', segments=32):
        # Annulus with actual opening on both sides.
        shape = [(r-width,-depth*.5),(r,-depth*.5),(r,depth*.5),(r-width,depth*.5),(r-width,-depth*.5)]
        rot = Matrix.Rotation(pi/2,3,'Y') if axis=='X' else Matrix.Identity(3)
        v = [(r*cos(i*tau/segments),r*sin(i*tau/segments),z) for r,z in shape for i in range(segments)]
        faces = []
        for j in range(4):
            for i in range(segments):
                a=j*segments+i
                b=j*segments+(i+1)%segments
                faces.append((a,b,b+segments,a+segments))
        geo(name,finish,parent).add(v,faces,origin,rot)

    section('Caisse inférieure',1.045,
            [(-2.66,.47),(2.54,.47),(3.10,.76),(3.158,1.08),(2.34,1.23),(-2.79,1.23)])
    section('Superstructure',1.493,
            [(-2.79,1.20),(2.34,1.20),(2.27,1.78),(-2.86,1.78)])
    box('Plaque de glacis',(0,2.733,1.155),(2.94,.85,.032),'paint',hull,-.177)
    box('Bandeau de vision',(-.79,2.348,1.475),(.51,.095,.213),'steel',hull)
    box('Fente du conducteur',(-.79,2.401,1.47),(.39,.024,.044),'dark',hull)
    box('Visière',(-.79,2.387,1.57),(.51,.135,.10),'paint',hull,-.27)
    for x in (-1.055,-.525):
        box('Joues de visière',(x,2.38,1.48),(.063,.15,.25),'paint',hull)
    geo('Rotule de caisse','paint',hull).lathe((.79,2.30,1.49),
        [(.195,0),(.194,.055),(.165,.102),(.112,.13),(.054,.14),(.025,.14)],'Y')
    cyl('Tube de caisse',(.79,2.601,1.49),.021,.39,'steel',hull,'Y',16)
    for j in range(12):
        x=(j-5.5)*.136
        box('Maillons de réserve',(x,3.073,.93),(.122,.083,.32),'track',hull)
        for z in (.815,1.044):
            box('Maillons de réserve',(x,3.111,z),(.047,.075,.05),'steel',hull)

    for s in (-1,1):
        for j in range(4):
            y=1.664-j*1.268
            geo('Jupes inclinées','paint',hull).box((s*1.629,y,1.232),(.301,1.258,.023),Matrix.Rotation(s*.42,3,'Y'))
            box('Charnières des jupes',(s*1.49,y,1.297),(.042,1.252,.044),'paint',hull)
            for k in range(5):
                cyl('Attaches de jupe',(s*1.52,y-.55+k*.275,1.302),.014,.028,'steel',hull,'X',6)
        box('Bavettes avant',(s*1.526,2.733,1.153),(.499,.846,.028),'paint',hull,-.17)
        box('Bavettes arrière',(s*1.404,-2.89,1.192),(.717,.32,.022),'paint',hull,.47)
        # Interleaved rubber road wheels, groups of two and three on eight axles.
        for j in range(8):
            y=-1.8025+j*3.605/7
            outer = j%2==0
            planes = [1.146,1.39,1.66] if outer else [1.268,1.532]
            cyl('Axes de suspension',(s*1.32,y,.454),.103,.595,'steel',hull,'X',20)
            for x in planes:
                cyl('Bandages 800 × 75',(s*x,y,.454),.4,.075,'rubber',hull,'X',40)
                cyl('Disques des galets',(s*x,y,.454),.348,.083,'paint',hull,'X',40)
            x=planes[-1]+.049
            ring('Lèvres des galets',(s*x,y,.454),.353,.016,.018,hull)
            cyl('Moyeux de galets',(s*x,y,.454),.121,.059,'paint',hull,'X',28)
            cyl('Chapeaux de galets',(s*(x+.032),y,.454),.068,.022,'paint',hull,'X',24)
            for k in range(8):
                a=tau*k/8
                cyl('Écrous de moyeux',(s*(x+.034),y+.096*cos(a),.454+.096*sin(a)),.013,.018,'steel',hull,'X',6)
        for y,z,r in [(2.597,.712,.375),(-2.491,.561,.31)]:
            for x in (1.178,1.639):
                ring('Jantes ajourées',(s*x,y,z),r,.05,.058,hull,segments=40)
                for k in range(8):
                    a=tau*k/8
                    box('Rayons de roue',(s*x,y+.53*r*cos(a),z+.53*r*sin(a)),(.057,r*.8,.055),'paint',hull,a)
            cyl('Tambours des roues',(s*1.416,y,z),.147,.581,'paint',hull,'X',32)
            cyl('Capuchons des tambours',(s*1.713,y,z),.084,.044,'steel',hull,'X',24)
            for k in range(8):
                a=tau*k/8
                cyl('Écrous des tambours',(s*1.713,y+.121*cos(a),z+.121*sin(a)),.014,.032,'steel',hull,'X',6)
        # Follow the sag in the top run, lift around the drive sprocket.
        path=[(-1.806,.037),(1.803,.037),(2.37,.34)]
        for k in range(26):
            a=-2.12+k*3.83/25
            path.append((2.597+.409*cos(a),.712+.409*sin(a)))
        path += [(2.05,.961),(1.48,.9),(.87,.884),(-.86,.884),(-1.95,.889)]
        for k in range(23):
            a=pi*.5+k*2.505/22
            path.append((-2.491+.344*cos(a),.561+.344*sin(a)))
        path.append(path[0])
        lengths=[dist(a,b) for a,b in zip(path,path[1:])]
        pitch=sum(lengths)/96
        for j in range(96):
            q=j*pitch
            for i,length in enumerate(lengths):
                if q<length:break
                q-=length
            (ay,az),(by,bz)=path[i:i+2]
            y,z=ay+(by-ay)*q/length,az+(bz-az)*q/length
            a=atan2(bz-az,by-ay)
            x=s*1.42
            box('Patins de combat',(x,y,z),(.72,pitch*.89,.034),'track',hull,a)
            box('Crampons',(x,y+.025*sin(a),z-.025*cos(a)),(.669,.031,.024),'steel',hull,a)
            cyl('Axes des maillons',(x,y+pitch*.45*cos(a),z+pitch*.45*sin(a)),.017,.694,'track',hull,'X',8)
        # Deck access panels, grille bars, exhausts, tow cables and hatches.
        for y in (-2.47,-1.80):
            box('Grilles du moteur',(s*.955,y,1.79),(.78,.569,.024),'dark',hull)
            for k in range(14):
                box('Lames de grille',(s*.955,y-.256+k*.0393,1.81),(.76,.013,.024),'paint',hull)
            for dx in (-.35,-.18,0,.18,.35):
                box('Traverses de grille',(s*.955+dx,y,1.82),(.018,.57,.018),'paint',hull)
        x=s*.48
        cyl('Échappements',(x,-3.005,1.292),.134,.93,'steel',hull,'Z',32)
        cyl('Chapeaux des échappements',(x,-3.005,1.822),.151,.03,'paint',hull,'Z',32)
        for dx in (-.094,.094):
            cyl('Supports de chapeaux',(x+dx,-3.005,1.769),.009,.12,'steel',hull,'Z',8)
        for z in (1.02,1.58):
            ring('Colliers d’échappement',(x,-3.005,z),.153,.076,.022,hull,'Z')
        for z in (1.575,1.633):
            rope('Câbles latéraux',[(s*1.51,-2.4,z),(s*1.514,-1.32,z-.043),(s*1.512,1.44,z),(s*1.512,2.05,z+.053)],.012,'steel',hull)
        for y in (-2.41,-1.33,.23,1.45,2.06):
            box('Brides des câbles',(s*1.518,y,1.594),(.043,.047,.208),'paint',hull)
        api.hatch(hull,(s*.785,1.801,1.819),.283)
        box('Capots des épiscopes',(s*.785,1.914,1.887),(.213,.127,.088),'paint',hull)
        box('Épiscopes avant',(s*.785,1.986,1.884),(.164,.019,.041),'glass',hull)
        ring('Manilles avant',(s*.991,3.018,.769),.096,.049,.023,hull)
    box('Panneau central du moteur',(0,-2.16,1.797),(.982,1.20,.04),'paint',hull)
    for j in range(3):
        cyl('Trappes du moteur',(0,-2.55+j*.397,1.832),.16,.037,'paint',hull)

    # The roof is lower than the top of the commander's tall cylindrical cupola.
    cyl('Couronne 1850',(0,0,.04),.925,.08,'steel',turret,'Z',64)
    profile=[(-1.122,.891),(-1.164,-.143)]
    profile += [(1.164*cos(pi+i*pi/32),-.143+1.174*sin(pi+i*pi/32)) for i in range(1,33)]
    profile += [(1.122,.891),(.84,1.034),(-.84,1.034)]
    geo('Paroi cintrée','paint',turret).loft((0,0,0),[(.073,profile),(.857,profile)])
    geo('Plaque de toit','paint',turret).loft((0,0,0),[(.857,profile),(.898,profile)])
    box('Coffre arrière',(0,-1.37,.476),(1.75,.476,.485),'paint',turret)
    box('Couvercle du coffre',(0,-1.38,.732),(1.789,.485,.04),'paint',turret)
    for s in (-1,1):
        box('Fermoirs du coffre',(s*.532,-1.62,.65),(.076,.056,.17),'steel',turret)
        cyl('Trappes de flanc',(s*1.166,-.331,.482),.202,.037,'paint',turret,'X',32)
        box('Supports de tourelle',(s*1.151,.609,.657),(.083,.321,.343),'paint',turret)
        for j in range(3):
            y=.508+j*.106
            z=.792-j*.058
            cyl('Pots latéraux',(s*1.214,y,z),.053,.188,'paint',turret,'Z',18)
            cyl('Ouvertures des pots',(s*1.214,y,z+.095),.045,.003,'dark',turret,'Z',18)
    api.hatch(turret,(.53,.145,.934),.262)
    cyl('Ventilateur',(.31,-.568,.944),.153,.092,'paint',turret)
    cx,cy=-.538,-.473
    cyl('Tourelleau haut',(cx,cy,1.034),.391,.272,'paint',turret,'Z',56)
    cyl('Bord supérieur du tourelleau',(cx,cy,1.179),.397,.037,'paint',turret,'Z',56)
    cyl('Écoutille circulaire',(cx,cy,1.206),.33,.028,'paint',turret,'Z',48)
    for j in range(5):
        a=tau*j/5
        geo('Fentes de vision','dark',turret).box((cx-.391*sin(a),cy+.391*cos(a),1.049),
            (.148,.017,.025),Matrix.Rotation(a,3,'Z'))
    section('Masque galbé',.874,[(-.095,-.323),(.161,-.323),(.224,-.25),(.247,.036),(.202,.305),(.16,.378),(-.094,.378)],gun)
    for x in (-.405,-.327,.497):
        cyl('Orifices du masque',(x,.237,.048),.023,.053,'dark',gun,'Y',16)
    for j in range(10):
        a=tau*j/10
        cyl('Boulons du masque',(.208*cos(a),.305,.208*sin(a)),.022,.059,'steel',gun,'Y',6)
    # Overall end Y = 5.292 m. Hollow side windows on the muzzle.
    end=5.292+.165-.97
    geo('Tube étagé','paint',gun).lathe((0,0,0),
        [(.24,.189),(.24,.289),(.155,.323),(.155,.43),(.135,.462),(.116,1.19),
         (.116,1.227),(.103,1.266),(.094,2.21),(.075,2.26),(.068,end-.47),
         (.089,end-.46),(.089,end-.415),(.107,end-.386),(.044,end-.386),(.044,end-.506)],'Y')
    for start,length,radius in [(.386,.046,.108),(.222,.039,.127),(.057,.057,.127)]:
        a=end-start
        geo('Frein à deux chambres','paint',gun).lathe((0,0,0),
            [(.044,a),(.101,a),(radius,a+.014),(radius,a+length-.014),(.109,a+length),(.044,a+length),(.044,a)],'Y')
    for s in (-1,1):
        box('Ponts du frein',(0,end-.2,s*.087),(.108,.348,.04),'paint',gun)
    return pivot
