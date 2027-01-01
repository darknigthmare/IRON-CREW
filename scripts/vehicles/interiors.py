"""Blender compartment studies, metres, +Y forward, Z up.

The catalogue provides crew roles, sides and compartment relationships.
Dimensions of the furnishings, posture, instruments and all internal coordinates
are illustrative. No source specifies the complete interiors. The dedicated FT
model has a separate builder. Geometry is pooled by parent and finish.
"""
from math import sin, cos, pi, tau
from mathutils import Matrix, Vector

SIDES = (-1, 1)
CONFIDENCE = 'Estimated spatial study. Unmeasured furnishings and eye points.'
FRONT_TRANSMISSION = {'tiger-i', 'tiger-ii', 'panzer-iii-j', 'panzer-iv-h', 'panther-g', 'm4a3-75'}
RADIO_LOADERS = {'churchill-vii', 'cromwell-iv', 'amx30b2'}


class Parts:
    """Small geometry batches. ESTIMATE_ also excludes them from shell calibration."""
    def __init__(self, owner, geo, label):
        self.owner, self.geo, self.label = owner, geo, label

    def mesh(self, finish):
        return self.geo('ESTIMATE_' + self.label + '_' + finish, finish, self.owner)

    def block(self, pos, size, finish='acrylic', tilt=0):
        self.mesh(finish).box(pos, size, Matrix.Rotation(tilt, 3, 'X') if tilt else None)

    def disc(self, pos, radius, depth, finish='steel', axis='Z', steps=12):
        self.mesh(finish).cylinder(pos, radius, depth, axis, steps)

    def pipe(self, points, radius=.012, finish='steel', steps=6):
        # Open at the ends. Used for rails, instrument stems and grab handles.
        verts, faces = [], []
        for a, b in zip(points, points[1:]):
            d = Vector(b) - Vector(a)
            if d.length < .0001:
                continue
            rot = d.to_track_quat('Z', 'Y')
            start = len(verts)
            for pt in (a, b):
                for i in range(steps):
                    t = i * tau / steps
                    verts.append(Vector(pt) + rot @ Vector((radius*cos(t), radius*sin(t), 0)))
            for i in range(steps):
                u, v = start + i, start + (i + 1) % steps
                faces.append((u, v, v + steps, u + steps))
        self.mesh(finish).add(verts, faces, smooth=True)

    def rim(self, pos, r, depth, width, finish='steel', axis='Z', steps=24):
        z = depth / 2
        path = [(r-width, -z), (r, -z), (r, z), (r-width, z), (r-width, -z)]
        self.mesh(finish).lathe(pos, path, axis, steps)

    def grip(self, x, y, z):
        self.pipe([(x-.09,y,z), (x-.08,y-.04,z), (x+.08,y-.04,z), (x+.09,y,z)])
        self.block((x,y-.04,z), (.125,.029,.03), 'rubber')


def rounded_pad(p, width, depth, height, z, back_angle=None):
    """Stitched seat profile with radiused corners and a raised outer welt."""
    outline = []
    for i, (sx, sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for j in range(3):
            a = (i + j*.5) * pi/2
            outline.append((sx*(width/2-.034)+.034*cos(a), sy*(depth/2-.034)+.034*sin(a)))
    rot = Matrix.Rotation(back_angle, 3, 'X') if back_angle else None
    center = (0, -.185 - .18*sin(back_angle-pi/2), z) if rot else (0,0,z)
    for mat, sections in [('hide', [(-.5,.9),(-.28,1),(.26,1),(.5,.91)]),
                          ('welt', [(.17,1.005),(.24,1.005)])]:
        pts, faces = [], []
        n = len(outline)
        for k, (v, s) in enumerate(sections):
            pts += [(x*s, y*s, v*height) for x,y in outline]
            if k:
                for i in range(n):
                    a, b = (k-1)*n+i, (k-1)*n+(i+1)%n
                    faces.append((a,b,b+n,a+n))
        if mat == 'hide':
            faces.extend([tuple(reversed(range(n))),tuple(range(len(pts)-n,len(pts)))])
        p.mesh(mat).add(pts,faces,center,rot,True)


def handwheel(p, x, y, z, radius):
    p.rim((x,y,z),radius,.026,.015,'rubber','Y')
    p.disc((x,y,z),.031,.076,'brass','Y')
    for i in range(3):
        a = i*tau/3 + pi/2
        p.pipe([(x,y,z),(x+radius*.94*cos(a),y,z+radius*.94*sin(a))],.012)


def gauges(p, height, vintage):
    # Abstract dials with no real scales or operating instructions.
    z = height - .235
    p.block((0,.445,z),(.47,.115,.196),'engine')
    p.block((0,.383,z),(.443,.014,.173),'steel')
    for x,r,a in [(-.123,.042,2.1),(0,.064,1.2),(.123,.042,.6)]:
        p.disc((x,.37,z),r,.019,'brass' if vintage else 'acrylic','Y',20)
        p.disc((x,.358,z),r*.85,.008,'dark','Y',20)
        p.pipe([(x,.35,z),(x+cos(a)*r*.69,.35,z+sin(a)*r*.69)],.003,'enamel',4)
        for j in range(8):
            b = -.45 + j*.56
            p.block((x+cos(b)*r*.71,.351,z+sin(b)*r*.71),(.004,.003,.006),'enamel')
    for x in (-.202,.202):
        for dz in (-.059,.059):
            p.disc((x,.37,z+dz),.008,.013,'brass','Y',6)
        p.pipe([(x,.45,z-.08),(x,.48,-.10)],.016)


def radio(p, z):
    p.block((0,.382,z),(.385,.165,.22),'field')
    p.block((0,.29,z),(.36,.026,.196),'engine')
    p.block((0,.376,z-.128),(.424,.227,.03),'steel')
    for s in SIDES:
        p.pipe([(s*.154,.401,z-.133),(s*.154,.376,-.07),(s*.154,.057,-.07)],.014)
        for h in (.071,-.081):
            p.disc((s*.139,.271,z+h),.009,.014,'brass','Y',6)
    for i in range(5):
        p.block((.09,.269,z+.019+i*.012),(.073,.008,.006),'dark')
    p.disc((.025,.269,z+.041),.015,.021,'lens','Y',12)
    p.pipe([(-.131,.481,z),(-.137,.52,z+.075),(.137,.52,z+.075),(.137,.481,z)],.013,'rubber')
    p.block((-.05,.272,z+.045),(.18,.015,.04),'brass')
    for j in range(7):
        p.block((-.118+j*.022,.262,z+.045),(.004,.004,.023 if j%2 else .013),'dark')
    for dx in [-.12,-.046,.028,.115]:
        p.disc((dx,.26,z-.045),.024,.04,'rubber','Y')
        p.disc((dx,.237,z-.045),.011,.008,'steel','Y',8)
    for x in [-.174,.174]:
        p.pipe([(x,.28,z-.077),(x,.226,z-.07),(x,.226,z+.07),(x,.28,z+.077)],.009,'brass')
    p.pipe([(-.15,.282,z-.08),(-.185,.25,z-.24),(-.12,.19,z-.295),(.05,.21,z-.26),(.14,.28,z-.08)],.008,'rubber')


def optics(p, eye, paired):
    # Framed eyepieces over a small cradle.
    p.block((0,.38,eye-.101),(.24,.18,.245),'field')
    p.block((0,.309,eye+.024),(.25,.132,.062),'rubber')
    for x in ([-.048,.048] if paired else [0]):
        p.disc((x,.258,eye-.048),.044,.092,'steel','Y')
        p.rim((x,.205,eye-.048),.051,.045,.013,'rubber','Y',16)
        p.disc((x,.204,eye-.048),.036,.016,'lens','Y',16)
    p.pipe([(-.078,.385,eye-.13),(-.088,.4,.06),(.088,.4,.06),(.078,.385,eye-.13)],.02)
    p.grip(0,.29,eye-.176)
    for s in SIDES:
        p.disc((s*.096,.291,eye-.104),.009,.019,'brass','Y',6)
        p.disc((s*.137,.327,eye-.074),.036,.056,'steel','X')
        p.disc((s*.163,.327,eye-.074),.028,.051,'rubber','X')
    p.pipe([(.114,.334,eye-.17),(.14,.362,.181),(.101,.389,.072),(.091,.254,-.047)],.009,'rubber')
    p.pipe([(-.077,.395,.065),(-.077,.376,-.071),(-.077,.035,-.071)],.018)


def station(p, role, ident, eye, support, vintage):
    """Attachments use local seat coordinates with every operator facing +Y."""
    loader = role.startswith('loader')
    compact = vintage and role not in ('commander','driver')
    reclined = ident == 'chieftain-mk5' and role == 'driver'
    width = .319 if loader or compact else .37
    if compact:
        p.block((0,0,0),(.31,.245,.053),'hide')
    else:
        rounded_pad(p,width,.345,.079,0)
        if not loader:
            rounded_pad(p,width-.034,.39,.066,.235,pi/2+(.53 if reclined else .11))
        else:
            p.pipe([(-.146,-.145,0),(-.146,-.183,.215),(.146,-.183,.215),(.146,-.145,0)],.014)
            p.block((0,-.183,.174),(.32,.021,.081),'hide')
    p.block((0,0,-.054),(width-.027,.266,.036),'steel')
    if ident == 't34-85' and loader:
        for x in (-.13,.13):
            p.pipe([(x,.06,-.045),(x,-.15,-.04),(x,-.22,.47)],.017)
    else:
        p.disc((0,0,-support/2),.044,support,'steel')
        p.disc((0,0,-support+.012),.117,.027,'engine')
        p.disc((0,0,-.107),.06,.105,'field')
    if role == 'driver':
        gauges(p, eye, vintage)
        for x in (-.1,.1):
            p.block((x,.37,-support+.08),(.127,.146,.028),'rubber',.53)
        if ident in ('tiger-i','tiger-ii','m48a3','m60a1','a7v','b1-bis'):
            p.pipe([(0,.41,-.09),(0,.226,eye-.415)],.021)
            handwheel(p,0,.225,eye-.415,.132)
        else:
            for sign in SIDES:
                x = sign*.195
                p.pipe([(x,.26,-support+.02),(x,.223,.126),(x,.15,.246)],.014)
                p.pipe([(x,.15,.246),(x,.128,.339)],.022,'rubber')
        p.block((0,.488,eye-.033),(.313,.062,.107),'rubber')
        p.block((0,.455,eye-.033),(.264,.012,.06),'lens')
        p.block((0,.528,eye-.049),(.417,.077,.172),'field')
        p.block((0,.46,eye+.031),(.348,.14,.026),'rubber',-.152)
        for s in SIDES:
            p.pipe([(s*.163,.466,eye-.025),(s*.163,.426,eye-.174)],.021)
            p.disc((s*.184,.481,eye-.048),.015,.022,'brass','Y',6)
            p.pipe([(s*.184,.407,eye-.24),(s*.257,.441,eye-.219),
                    (s*.291,.46,eye-.159),(s*.316,.468,eye-.053),
                    (s*.311,.482,eye+.112)],.011,'rubber')
            p.block((s*.127,.442,eye-.368),(.146,.086,.061),'field')
            for i in range(3):
                x = s*(.08+i*.039)
                p.disc((x,.391,eye-.368),.014,.028,'steel','Y',8)
                p.pipe([(x,.379,eye-.368),(x,.359,eye-.352-i*.009)],.006,'brass')
    elif role == 'radio' or (loader and ident in RADIO_LOADERS):
        radio(p,eye-.21)
    elif role == 'commander':
        if vintage:
            p.block((0,.38,eye-.067),(.33,.041,.108),'rubber')
            p.block((0,.356,eye-.067),(.267,.014,.046),'lens')
        else:
            optics(p,eye,True)
        p.block((0,.285,eye-.368),(.325,.161,.026),'field',.17)
        p.block((-.02,.278,eye-.35),(.22,.133,.008),'chart',.17)
        p.block((-.099,.276,eye-.343),(.024,.135,.009),'brass',.17)
        p.pipe([(0,.259,eye-.383),(0,.269,.074),(0,0,-.076)],.014)
        for dx in (-.051,.023,.049):
            p.block((dx,.278,eye-.345),(.002,.124,.004),'brass',.17)
    elif role.startswith(('gunner','machinegunner','aimer')) or role=='assistant':
        if compact:
            if ident.startswith('mark-'):
                p.block((0,.412,eye-.021),(.272,.142,.118),'field')
                p.block((0,.331,eye-.021),(.219,.025,.048),'lens')
                for s in SIDES:
                    p.pipe([(s*.094,.418,eye-.069),(s*.094,.381,eye-.179),(0,.317,eye-.18)],.012)
            p.disc((0,.277,eye-.184),.064,.154,'field','Y')
            p.disc((0,.194,eye-.184),.036,.035,'rubber','Y')
            p.grip(0,.242,eye-.275)
        else:
            optics(p,eye,ident in ('m48a3','m60a1','chieftain-mk5'))
            if ident in ('t54-1951','t55a','t62-1972','t72m1'):
                p.disc((.189,.294,eye-.184),.059,.094,'steel','Y',16)
                p.disc((.189,.243,eye-.184),.049,.011,'rubber','Y',16)
                for j in range(7):
                    a = j*pi/6
                    p.block((.189+.036*cos(a),.234,eye-.184+.036*sin(a)),(.005,.006,.007),'enamel')
            handwheel(p,-.091,.204,eye-.335,.088)
            p.pipe([(.08,.38,.07),(.125,.22,.102),(.125,.195,.242)],.022,'rubber')
    elif loader:
        p.block((0,.316,.145),(.296,.09,.157),'field')
        p.block((0,.307,.221),(.313,.13,.024),'welt')
        p.grip(0,.262,.122)
        for s in SIDES:
            p.pipe([(s*.114,.303,.121),(s*.114,.299,-.069),(s*.114,.027,-.069)],.015)
            p.block((s*.095,.259,.202),(.033,.022,.053),'brass')
        p.pipe([(-.149,.345,.221),(-.149,.333,.38),(.149,.333,.38),(.149,.345,.221)],.012)
    else:
        p.block((0,.31,.095),(.263,.18,.14),'field')
        for x in (-.065,.065):
            p.pipe([(x,.31,.161),(x,.22,.285)],.012)
            p.disc((x,.22,.289),.026,.061,'rubber','X')

def power_unit(p, x, y, base, width, length, height, transverse=False):
    """Visual mass only. Cover seams, pipes and reservoirs do not model internals."""
    p.block((x,y,base+height*.36),(width*.91,length*.89,height*.65),'engine')
    p.block((x,y,base+height*.68),(width,length,.055),'steel')
    for s in SIDES:
        z = base + height*.814
        dx = x+s*width*.256
        p.block((dx,y,z),(width*.39,length*.83,height*.223),'field')
        for j in range(7):
            p.block((dx,y+(j-3)*length*.095,base+height*.935),(width*.338,.028,.019),'steel')
        p.pipe([(dx,y-length*.37,z),(dx,y-length*.46,z),(x+s*width*.404,y-length*.47,base+.123)],.028,'brass')
    p.disc((x,y,base+height*.886),min(.067,width*.07),length*.8,'rubber','Y')
    p.disc((x+width*.29,y+length*.31,base+height*.969),width*.05,.048,'brass')
    if transverse:
        p.disc((x,y-length*.45,base+height*.46),.107,width*.77,'steel','X')


def drive_train(p, ident, w, l, floor, roof):
    half = roof-floor
    if ident == 'a7v':
        for s in SIDES:
            power_unit(p,s*.314,0,floor,.571,1.81,.787)
        p.block((0,0,floor+.858),(1.39,1.56,.088),'steel')
        for x in (-.6,.6):
            for y in (-.665,.665):
                p.pipe([(x,y,floor+.862),(x,y,floor)],.033)
    elif ident in ('mark-iv-male','mark-v-male'):
        power_unit(p,0,.03,floor,.842,2.214,.881)
        p.disc((0,-1.333,floor+.327),.251,.615,'field','Y')
        p.disc((0,-1.758,floor+.352),.178,1.416,'steel','X')
        for s in SIDES:
            p.disc((s*.54,-1.758,floor+.352),.227,.174,'field','X')
    elif ident == 'saint-chamond':
        power_unit(p,0,-.18,floor,.764,1.554,.726)
        p.disc((0,-1.406,floor+.426),.328,.991,'engine','Y',18)
        for j in range(5):
            p.disc((0,-1.057-j*.183,floor+.426),.354,.027,'steel','Y',18)
    elif ident == 'schneider-ca1':
        power_unit(p,-.531,l*.262,floor,.562,1.285,.74)
    elif ident == 'amx13-75':
        power_unit(p,w*.489,l*.229,floor,w*.731,l*.27,half*.74)
        p.block((0,l*.236,floor+half/2),(.026,l*.34,half),'acrylic')
    else:
        rear = -l*.288
        power_unit(p,0,rear,floor,1.51*w,l*.198,half*.713,
                   ident in ('t54-1951','t55a','t62-1972','t72m1'))
        wall = -l*.178
        p.block((0,wall,floor+half*.413),(1.9*w,.035,half*.827),'acrylic')
        p.block((0,wall+.02,floor+half*.435),(.795,.035,half*.606),'field')
        for x in (-.337,.337):
            for j in range(3):
                p.disc((x,wall+.045,floor+half*(.192+.246*j)),.017,.02,'brass','Y',6)
        for j in range(7):
            p.block((0,wall+.053,floor+half*(.259+.055*j)),(.538,.015,.022),'steel')
        if ident in FRONT_TRANSMISSION:
            p.disc((0,.03*l,floor+.094),.071,.473*l,'steel','Y')
            p.block((0,.281*l,floor+.18),(.396,.75,.354),'engine')
            p.disc((0,.335*l,floor+.23),.095,w*1.52,'steel','X')
        if ident == 'cromwell-iv':
            p.block((0,.288*l,floor+half/2),(.041,.194*l,half),'field')
        if ident == 'm4a3-75':
            for x in (-.41,.41):
                p.block((x,.03*l,floor+.075),(.51,.22*l,.14),'field')
                p.grip(x,.141*l,floor+.104)


def hull_shell(p, liner, w, y0, y1, floor, roof, opening=None):
    """An inward facing ceiling. Keep the turret passage open in seat view."""
    length, mid, depth = y1-y0, (y1+y0)/2, roof-floor
    p.block((0,mid,floor-.031),(w*2,length,.062),'field')
    for side in SIDES:
        x = side*w
        p.block((x*.967,mid,floor+.027),(.046,length,.076),'steel')
        liner.block((x,mid,floor+depth/2),(.042,length,depth),'acrylic')
        for j in range(6):
            y = y0+length*(j+.5)/6
            liner.block((x*.973,y,floor+depth/2),(.042,.05,depth),'field')
            for z in (.12,.59,.9):
                liner.disc((x*.944,y,floor+z*depth),.015,.034,'steel','X',6)
        liner.pipe([(x*.92,y0+.15,roof-.135),(x*.928,y1-.19,roof-.135)],.019,'brass')
        liner.pipe([(x*.927,y0+.15,roof-.183),(x*.923,y1-.19,roof-.183)],.016,'rubber')
        for y in (y0+length*.23,y0+length*.66):
            liner.block((x*.948,y,floor+.29),(.076,.65,.31),'field')
            liner.block((x*.909,y,floor+.46),(.14,.686,.04),'steel')
    for y in (y0,y1):
        liner.block((0,y,floor+depth/2),(2*w,.042,depth),'acrylic')
        for x in (-.82*w,0,.82*w):
            liner.block((x,y+(mid-y)*.011,floor+depth/2),(.034,.061,depth),'field')
    for j in range(13):
        y = y0+length*(j+.5)/13
        p.block((0,y,floor+.003),(w*1.88,.014,.006),'steel')
        for x in (-w*.884,w*.884):
            p.disc((x,y,floor+.008),.013,.009,'brass','Z',6)
    if opening:
        y,r = opening
        # Annulus clipped to a square. Each edge shares its exact corner.
        verts, faces = [], []
        for i in range(32):
            a = tau*i/32
            s = w/max(abs(cos(a)),abs(sin(a)))
            verts += [(v*cos(a), y+v*sin(a), roof) for v in (r,s)]
            j = 2*((i+1)%32)
            faces.append((2*i,j,j+1,2*i+1))
        liner.mesh('acrylic').add(verts,faces)
        for a,b in [(y0,y-w),(y+w,y1)]:
            if b>a:
                liner.block((0,(a+b)/2,roof+.016),(w*2,b-a,.032),'acrylic')
    else:
        liner.block((0,mid,roof+.016),(w*2,length,.032),'acrylic')
    for y in (y0+.13*length,y1-.078*length):
        liner.block((0,y,roof-.014),(1.98*w,.043,.041),'field')
        for s in SIDES:
            liner.block((s*w*.658,y,roof-.037),(.235,.132,.066),'steel')
            liner.block((s*w*.658,y,roof-.076),(.181,.092,.019),'enamel')


def turret_shell(p, liner, ident, g, ring, floor):
    tw, tl = g['turretWidth'], g['turretLength']
    top = g['turretHeight']*.93
    # Inward-facing shell, hollow connection down into the hull.
    levels = [(top,.84), (top*.65,.961), (.134,1), (0,.899)]
    sections = []
    for z, scale in levels:
        sections.append((z,[(cos(a)*tw*.454*scale,-sin(a)*tl*.447*scale)
                            for a in (i*tau/32 for i in range(32))]))
    sections.append((-.025,[(ring*cos(i*tau/32),-ring*sin(i*tau/32)) for i in range(32)]))
    liner.mesh('acrylic').loft((0,0,0),sections[::-1],False)
    liner.mesh('acrylic').loft((0,0,0),[(top,sections[0][1][::-1]),
                                             (top+.027,sections[0][1][::-1])])
    p.rim((0,0,-.014),ring+.033,.09,.062,'steel','Z',36)
    p.rim((0,0,-.073),ring+.05,.041,.09,'field','Z',36)
    for i in range(20):
        a = i*tau/20
        p.disc((ring*cos(a),ring*sin(a),.04),.019,.034,'brass','Z',6)
    if ident != 't34-85':
        p.disc((0,0,floor),ring*.952,.04,'field','Z',32)
        p.rim((0,0,floor+.033),ring*.944,.051,.041)
        for a in [.91,2.32,3.994,5.451]:
            p.pipe([(cos(a)*ring*.922,sin(a)*ring*.922,floor),
                    (cos(a)*ring,sin(a)*ring,-.051)],.02)
    # Restrained central volume indicating where the gun passes through the crew space.
    z = min(g['gunHeight']-g['hullHeight'],top*.56)
    width = min(tw*.163,.361)
    p.block((0,tl*.182,z),(width,.244*tl,.251),'engine')
    p.block((0,tl*.076,z),(width*1.09,.075,.264),'steel')
    p.disc((0,tl*.343,z),width*.4,tl*.173,'field','Y')
    for s in SIDES:
        p.disc((s*width*.467,tl*.247,z+.11),.042,.239*tl,'steel','Y')
        liner.pipe([(tw*s*.259,-tl*.191,top-.012),(tw*s*.259,-tl*.161,top-.098),
                    (tw*s*.259,tl*.13,top-.098),(tw*s*.259,tl*.16,top-.012)],.017)
        liner.block((s*tw*.297,0,top-.061),(.084,.236,.071),'enamel')
    liner.rim((0,0,top-.039),tw*.126,.084,.034,'field')
    for s in SIDES:
        # Vent cables and clips follow the inside wall instead of crossing the sightline.
        points = [(tw*.40*s*cos(a),tl*.404*sin(a),.128+top*.21)
                  for a in ((i-6)*pi/14 for i in range(13))]
        liner.pipe(points,.014,'rubber')
        for x,y,z in points[1::3]:
            liner.block((x,y,z),(.049,.041,.067),'field')
        x,y = s*tw*.223,tl*.299
        liner.block((x,y,.15),(.316,.144,.186),'field')
        liner.block((x,y-.012,.255),(.332,.176,.039),'steel')
        liner.grip(x,y-.074,.154)
        for dx in (-.122,.122):
            liner.block((x+dx,y-.067,.179),(.026,.028,.141),'brass')
    # Catalogue-specific cues. Their dimensions and mounting details are illustrative.
    if ident == 't54-1951':
        liner.disc((.458,.428,top-.049),.156,.116,'field','Z',16)
        for i in range(-2,3):
            liner.block((.458,.428+i*.037,top-.109),(.214,.018,.02),'steel')
    if ident == 't55a':
        for s in SIDES:
            for j in range(4):
                liner.block((s*.832,j*.205-.303,top-.16),(.079,.196,.231),'hide')
    if ident == 't62-1972':
        liner.rim((tw*.176,-.078,top-.058),.219,.079,.043,'steel','Z',24)
    if ident in ('m48a3','m60a1'):
        liner.rim((tw*.177,-tl*.097,top-.047),.238,.094,.035,'field')
        for j in range(6):
            a = tau*j/6
            liner.disc((tw*.177+.215*cos(a),-tl*.097+.215*sin(a),top-.113),.031,.057,'steel')
    if ident == 't34-85':
        p.block((-.429,-.759,.197),(.32,.213,.213),'field')
        for x in (-.523,-.431,-.337):
            p.disc((x,-.641,.192),.026,.041,'rubber','Y',10)
        p.pipe([(-.546,-.644,.162),(-.617,-.632,.045),(-.45,-.569,-.018)],.009,'rubber')
    if ident == 't72m1':
        # Covered floor carousel. Segmented cover plates are an impression only.
        p.disc((0,0,floor-.122),ring*.916,.171,'engine','Z',32)
        p.disc((0,0,floor+.041),ring*.719,.036,'steel','Z',32)
        p.rim((0,0,floor+.068),ring*.736,.029,.045,'brass','Z',32)
        p.disc((0,0,floor+.071),ring*.231,.048,'field','Z',16)
        for i in range(8):
            a = tau*i/8
            p.pipe([(cos(a)*ring*.21,sin(a)*ring*.21,floor+.06),
                    (cos(a)*ring*.691,sin(a)*ring*.691,floor+.06)],.008,'rubber')
    if ident == 'amx13-75':
        # Automatic loading occupies the rear bustle rather than a fourth seat.
        for s in SIDES:
            for dy, r, length, mat in [(-1.07,.228,.62,'field'),(-.789,.241,.044,'steel'),
                                       (-1.354,.241,.048,'steel'),(-.751,.108,.055,'brass')]:
                p.disc((s*.301,dy,.345),r,length,mat,'Y',20)
    if ident == 'tiger-ii':
        p.block((0,-.30*tl,.265),(.38*tw,.29,.315),'field')
        for x in (-.294,0,.294):
            p.grip(x,-.3*tl+.18,.248)

def early_layout(ident, role, side, l, w, floor):
    # Role identifiers encode the paired positions around each early vehicle.
    # Return seat coordinates, facing angle around Z, and estimated support height.
    if ident in ('mark-iv-male','mark-v-male'):
        if role == 'driver':
            return .313,l*.27,1.252,0,.365
        if role == 'commander':
            return (-.33,l*.27,1.25,0,.365) if ident=='mark-iv-male' else (0,-l*.224,1.246,pi,.366)
        if role.startswith('gunner'):
            return side*1.019,.635,.849,-side*1.211,.849-floor
        if role.startswith('loader'):
            return side*1.07,-.173,.812,-side*1.385,.812-floor
        return side*.713,-1.301,.817,pi if role.startswith('gearsman') else -side*pi/2,.817-floor
    if ident == 'a7v':
        if role in ('driver','commander'):
            return (.371 if role=='driver' else -.371),.136,1.991,0,.345
        if role in ('mechanic','signal'):
            return 0,1.42 if role=='mechanic' else -1.32,1.064,pi if role=='signal' else 0,.378
        if role in ('gunner','loader'):
            return (-.333 if role=='gunner' else .333),2.491,1.083,0,.396
        row = (int(role.split('-')[-1])-6)//4
        y = [2.002,.067,-2.16][row] + (.292 if role.startswith('gunner') else -.292)
        return side*.97,y,1.074,-side*pi/2,.392
    if ident == 'schneider-ca1':
        return {
            'driver': (.017,1.922,1.066,0,.378),
            'gunner': (.167,1.024,1.054,-.514,.366),
            'loader': (.175,.201,1.038,-.415,.35),
            'machinegunner-l': (-.414,-.662,1.068,pi/2,.38),
            'machinegunner-r': (.414,-.662,1.068,-pi/2,.38),
            'mechanic': (0,-1.727,1.049,0,.361),
        }[role]
    return {
        'driver': (-.536,2.664,1.08,0,.358),
        'aimer': (-.313,1.807,1.067,0,.345),
        'gunner': (.307,2.034,1.081,0,.359),
        'loader': (.397,1.163,1.068,0,.346),
        'machinegunner-f': (.757,2.81,1.05,0,.328),
        'machinegunner-l': (-.749,-.607,1.058,pi/2,.336),
        'machinegunner-r': (.749,-.607,1.058,-pi/2,.336),
        'machinegunner-b': (0,-2.719,1.062,pi,.34),
    }[role]


def positions(record, seat, w, l, floor, ring, deck):
    ident, role = record['id'], seat['role']
    side = {'left':-1, 'right':1}.get(seat.get('side'),0)
    if not ring:
        return early_layout(ident,role,side,l,w,floor)
    if seat['compartment'] == 'turret':
        if not seat.get('side'):  # Cromwell layout hypothesis, side not sourced.
            side = 1 if role=='loader' else -1
        x = side*min(.59,ring*.515)
        y = {'gunner':ring*.265,'commander':-.431*ring,'loader':-.092*ring}[role]
        if ident in ('m4a3-75','cromwell-iv') and role=='commander':
            y -= .106
        if ident=='kv1-1941' and role=='loader':
            y = -.485*ring
        if ident in ('type97-chi-ha','amx13-75') and role=='commander':
            y = -.171*ring
        if not side and role == 'commander':
            y = -.455*ring
        z = {'commander':-.225, 'gunner':-.335, 'loader':-.357}[role]
        if ident == 'centurion-mk3' and role=='gunner':
            z -= .041
        return x,y,z,0,z-deck-.013
    x = side * min(.572,w*.503)
    y = .267*l
    if ident == 'b1-bis' and role != 'driver':
        y = .149*l if role == 'radio' else .173*l
        x = -.483 if role == 'radio' else .455
    if ident == 'amx13-75':
        y = .212*l
    if ident == 'kv1-1941' and role=='radio':
        x = -.64
    z = min(floor+.416,record['geometry']['hullHeight']-.725)
    return x,y,z,0,z-floor


def early_details(p, liner, ident, w, l, floor, roof):
    # Raised control stations and an open frame for the casemate mechanism.
    if ident in ('mark-iv-male','mark-v-male'):
        for y in ([l*.27,-l*.224] if ident=='mark-v-male' else [l*.27]):
            p.block((0,y,.846),(1.403,.914,.072),'field')
            for x in (-.6,.6):
                p.block((x,y,.631),(.061,.862,.363),'steel')
        for s in SIDES:
            p.disc((s*1.417,.675,1.203),.125,.536,'steel','X')
            liner.block((s*1.257,1.491,1.161),(.712,.08,.914),'field')
            liner.block((s*1.257,-.812,1.161),(.712,.08,.914),'field')
    else:
        x = w*.52 if ident=='schneider-ca1' else 0
        p.disc((x,l*.375,1.411),.131,.796,'steel','Y',16)
        p.block((x,l*.311,1.411),(.278,.225,.264),'engine')
    for s in SIDES:
        for i in range(10):
            y = (i-4.5)*l*.074
            p.block((s*w*.942,y,floor+.158),(.052,.058,.308),'steel')
        for j in range(3):
            y = (j-1)*l*.271
            liner.block((s*w*.949,y,floor+.84),(.048,.44,.264),'steel')
            liner.block((s*w*.924,y,floor+.86),(.029,.31,.073),'lens')


def build_interior(root, record, turret_root, group, geo, material, materials):
    ident, g, d = record['id'], record['geometry'], record['dimensions']
    l, width = d['lengthHull'], d['width']
    vintage = turret_root is None
    tanned = vintage or record['year'] < 1946
    finishes = {
        'acrylic': ('Peinture intérieure', (.368,.327,.246) if vintage else (.54,.536,.438), .68, .14),
        'field': ('Émail de protection', (.141,.164,.125) if tanned else (.13,.193,.18), .52, .31),
        'hide': ('Garniture', (.193,.082,.041) if tanned else (.063,.04,.027), .76, .019),
        'welt': ('Passepoil', (.343,.211,.125), .86, .08),
        'brass': ('Métal patiné', (.465,.262,.074), .39, .55),
        'chart': ('Papier', (.669,.588,.366), .96, .01),
        'enamel': ('Porcelaine', (.83,.798,.591), .358, .237),
        'lens': ('Verre optique', (.079,.327,.341), .178, .433),
    }
    for key, (title, tint, rough, metal) in finishes.items():
        materials[key] = material('Étude · '+title, tint, rough, metal)
    inner = group('INTERIOR_LAYOUT',root)
    inner['status'] = CONFIDENCE
    inner['scope'] = 'Seat topology and visual proxies, no functional mechanisms.'
    panels = group('LINER_HULL',inner)
    panels['purpose'] = 'Seat view only. Hide LINER_* for section views.'
    hull = Parts(inner,geo,'Hull')
    liner = Parts(panels,geo,'Lining')
    ring = deck = 0
    turret = None
    if vintage:
        floor, roof, w = {
            'mark-iv-male': (.354,2.108,width*.412),
            'mark-v-male': (.354,2.174,width*.412),
            'a7v': (.686,2.885,width*.447),
            'schneider-ca1': (.688,2.054,width*.441),
            'saint-chamond': (.722,1.945,width*.446),
        }[ident]
        hull_shell(hull,liner,w,-l*.392,l*.428,floor,roof)
        early_details(hull,liner,ident,w,l,floor,roof)
    else:
        floor, roof, w = .328, g['hullHeight']-.032, width*.304
        ring = min(g['turretWidth']*.402,w*.944)
        deck = max(-.796,floor+.052-g['hullHeight'])
        if ident=='t72m1':
            deck = floor+.226-g['hullHeight']
        hull_shell(hull,liner,w,-l*.406,l*.406,floor,roof,(g['turretOffset'],ring))
        turret = group('INTERIOR_TURRET',turret_root)
        turret['status'] = CONFIDENCE
        basket = Parts(turret,geo,'Basket')
        turret_shell(basket,Parts(group('LINER_TURRET',turret),geo,'Dome'),ident,g,ring,deck)
    drive_train(hull,ident,w,l,floor,roof)
    for seat in record['crew']:
        role = seat['role']
        in_turret = seat['compartment']=='turret' and turret is not None
        parent = turret if in_turret else inner
        x,y,z,angle,support = positions(record,seat,w,l,floor,ring,deck)
        eye = .586 if vintage else (.577 if in_turret else min(.604,roof-z-.133))
        if ident=='chieftain-mk5' and role=='driver':
            eye = .49
        ref = group('SEAT_'+role,parent)
        ref['confidence'] = CONFIDENCE
        ref['role'] = seat['label']
        ref.location = (x,y,z)
        ref.rotation_euler.z = angle
        station(Parts(ref,geo,role),role,ident,eye,support,vintage)
        socket = group('SOCKET_'+role,ref)
        socket.location = (0,-.139 if ident=='chieftain-mk5' and role=='driver' else 0,eye)
        socket['purpose'] = 'Eye reference, estimated. Does not certify ergonomics.'
        seat['studyPosition'] = {'x':x, 'forward':y, 'up':z, 'relativeTo':'turret' if in_turret else 'hull'}
    return inner
