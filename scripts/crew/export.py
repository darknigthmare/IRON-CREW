"""Compile les ressources graphiques CC0 de MakeHuman en pièces GLB du Bélier.
Entrées et provenance dans docs/EQUIPAGE.md. Aucun code de MakeHuman requis.
"""
import json
import struct
import sys
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[2] / "src/crew"
OUT.mkdir(exist_ok=True)
CLOTH = "clothes/male_worksuit01/male_worksuit01"
BROW = "eyebrows/eyebrow001/eyebrow001"


def obj(name):
    verts, uv, faces = [], [], {}
    group = "mesh"
    for line in (SRC / (name + ".obj")).read_text().splitlines():
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            verts.append(p[1:4])
        elif p[0] == "vt":
            uv.append(p[1:3])
        elif p[0] == "g":
            group = p[1]
        elif p[0] == "f":
            face = [tuple(int(n)-1 for n in x.split("/")[:2]) for x in p[1:]]
            for i in range(2, len(face)):
                faces.setdefault(group, []).append([face[0], face[i-1], face[i]])
    return np.array(verts, float), np.array(uv, float), {g: np.array(f) for g, f in faces.items()}


BASE, UV, GROUPS = obj("base")


def displacement(name):
    target = np.loadtxt(SRC / (name + ".target"))
    d = np.zeros_like(BASE)
    d[target[:, 0].astype(int)] = target[:, 1:]
    return d


def fit(name, body):
    vertices, uv, groups = obj(name)
    proxy = (SRC / (name + ".mhclo")).read_text()
    scale = []
    for axis, key in enumerate("xyz"):
        a, b, ref = proxy.split(key + "_scale ")[1].splitlines()[0].split()
        scale.append(abs(body[int(a), axis] - body[int(b), axis]) / float(ref))
    binding = np.loadtxt(proxy.split("verts 0")[1].strip().splitlines()[:len(vertices)])
    anchors = body[binding[:, :3].astype(int)]
    points = (anchors * binding[:, 3:6, None]).sum(1) + binding[:, 6:] * scale
    return points, uv, np.concatenate(list(groups.values()))


def normals(positions, triangles):
    a, b, c = positions[triangles].transpose(1, 0, 2)
    n = np.cross(b-a, c-a)
    out = np.zeros_like(positions)
    for i in range(3):
        np.add.at(out, triangles[:, i], n)
    return out / np.maximum(1e-12, np.linalg.norm(out, axis=1, keepdims=True))


def head_map(path, coords):
    # Ne conserver que les îlots UV de la tête, avec marge de filtrage mip.
    image = Image.open(path).convert("RGB")
    mask = Image.new("L", image.size)
    pen = ImageDraw.Draw(mask)
    for tri in coords:
        pen.polygon([(x * image.width, (1-y) * image.height) for x, y in tri], fill=255)
    mask = mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MaxFilter(5))
    return Image.composite(image, Image.new("RGB", image.size, "#886958"), mask)


class GLB:
    def __init__(self):
        self.binary = bytearray()
        self.data = dict(asset=dict(version="2.0", generator="IRON CREW"),
                         scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                         materials=[], textures=[], images=[], accessors=[], bufferViews=[])

    def chunk(self, data):
        views = self.data["bufferViews"]
        views.append(dict(buffer=0, byteOffset=len(self.binary), byteLength=len(data)))
        self.binary.extend(data)
        self.binary.extend(bytes(-len(data) % 4))
        return len(views)-1

    def attribute(self, values, index=False):
        array = np.ascontiguousarray(values, dtype="<u2" if index else "<f4")
        assert np.isfinite(array).all()
        acc = dict(bufferView=self.chunk(array.tobytes()), componentType=5123 if index else 5126,
                   count=len(array), type="SCALAR" if index else "VEC"+str(array.shape[1]))
        if not index:
            acc.update(min=array.min(0).tolist(), max=array.max(0).tolist())
        self.data["accessors"].append(acc)
        return len(self.data["accessors"])-1

    def texture(self, image, limit, alpha=False):
        out = BytesIO()
        image.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        if alpha:
            image.save(out, "PNG", optimize=True)
        else:
            image.convert("RGB").save(out, "JPEG", quality=91, optimize=True)
        idx = len(self.data["images"])
        self.data["images"].append(dict(bufferView=self.chunk(out.getvalue()),
                                        mimeType="image/png" if alpha else "image/jpeg"))
        self.data["textures"].append(dict(source=idx))
        return dict(index=idx)

    def mesh(self, name, positions, uv, triangles, material, morphs=None):
        ids, idx = np.unique(triangles.reshape(-1, 2), axis=0, return_inverse=True)
        assert len(ids) < 65536
        v, t = ids.T
        n = normals(positions, triangles[:, :, 0])
        coords = uv[t] * [1, -1] + [0, 1]
        attributes = dict(POSITION=self.attribute(positions[v]), NORMAL=self.attribute(n[v]),
                          TEXCOORD_0=self.attribute(coords))
        prim = dict(attributes=attributes, indices=self.attribute(idx.flatten(), True), material=material)
        mesh = dict(name=name, primitives=[prim])
        if morphs:
            mesh.update(weights=[0]*len(morphs), extras=dict(targetNames=list(morphs)))
            prim["targets"] = []
            for delta in morphs.values():
                changed = np.flatnonzero(np.any(delta[v] != 0, axis=1))
                if len(changed) < len(v)//2:
                    # glTF sparse évite d'expédier un tampon vide pour tout le crâne.
                    values = delta[v[changed]].astype("<f4")
                    sparse = dict(count=len(changed),
                                  indices=dict(bufferView=self.chunk(changed.astype("<u2").tobytes()),
                                               componentType=5123),
                                  values=dict(bufferView=self.chunk(values.tobytes())))
                    acc = dict(count=len(v), componentType=5126, type="VEC3", sparse=sparse,
                               min=np.minimum(0, values.min(0)).tolist(),
                               max=np.maximum(0, values.max(0)).tolist())
                    self.data["accessors"].append(acc)
                    prim["targets"].append(dict(POSITION=len(self.data["accessors"])-1))
                else:
                    prim["targets"].append(dict(POSITION=self.attribute(delta[v]),
                        NORMAL=self.attribute(normals(positions+delta, triangles[:, :, 0])[v]-n[v])))
        index = len(self.data["nodes"])
        self.data["meshes"].append(mesh)
        self.data["nodes"].append(dict(name=name, mesh=index))
        self.data["scenes"][0]["nodes"].append(index)

    def save(self, name):
        self.data["buffers"] = [dict(byteLength=len(self.binary))]
        meta = json.dumps(self.data, separators=(",", ":")).encode()
        meta += b" " * (-len(meta) % 4)
        blob = (struct.pack("<4sIII4s", b"glTF", 2, 28+len(meta)+len(self.binary), len(meta), b"JSON")
                + meta + struct.pack("<I4s", len(self.binary), b"BIN\0") + self.binary)
        print(name, len(blob), "octets")
        (OUT / (name+".glb")).write_bytes(blob)


def pbr(texture, roughness, **options):
    return dict(pbrMetallicRoughness=dict(baseColorTexture=texture, metallicFactor=0,
                                         roughnessFactor=roughness), **options)


def origin(body):
    return body[GROUPS["joint-l-eye"][:, :, 0]].mean(axis=(0, 1)) * [0, 1, 1]


def head(role, ancestry, gender, height, older=False):
    name = ancestry+"-"+gender+"-"
    body = BASE + displacement(name+"young")
    if older:
        body = body * 0.48 + (BASE+displacement(name+"old")) * 0.52
    factor = height / np.ptp(body[GROUPS["body"][:, :, 0], 1])
    scale = np.array([-factor, factor, -factor])
    center = origin(body)
    p = (body-center) * scale
    faces = GROUPS["body"]
    faces = faces[(p[faces[:, :, 0], 1].min(1) > -0.162) &
                  (abs(p[faces[:, :, 0], 0]).max(1) < 0.1)]
    folder = ("middleage" if older else "young")+"_"+ancestry+"_"+gender
    tex = head_map(next((SRC/"skins"/folder).glob("*.png")), UV[faces[:, :, 1]])
    file = GLB()
    file.data["asset"]["extras"] = dict(statureMetres=height, eyeLevelMetres=float(-p[GROUPS["body"][:,:,0],1].min()))
    iris = {"commander": "grey", "loader": "green"}.get(role, "brownlight")
    file.data["materials"] = [
        pbr(file.texture(tex, 1536), .64),
        pbr(file.texture(Image.open(SRC/f"eyes/materials/{iris}_eye.png"), 256), .24),
        pbr(file.texture(Image.open(SRC/(BROW+".png")), 256, True), .92,
            doubleSided=True, alphaMode="MASK", alphaCutoff=.21)]
    blink = sum(displacement(ancestry+"-eye-"+side+"-closure") for side in ["left","right"])
    file.mesh("Face", p, UV, faces, 0, dict(Blink=blink*scale, Speech=displacement(ancestry+"-mouth-open")*scale))
    for i, (name, proxy) in enumerate([("Eyes", "high-poly"), ("Brows", BROW)], 1):
        a, b, c = fit(proxy, body)
        if name == "Eyes":
            # La coque transparente de la cornée référence le coin vide de l'atlas.
            # L'éclat spéculaire est porté directement par l'iris en jeu.
            c = c[~((b[c[:,:,1], 0].mean(1) > .84) & (b[c[:,:,1], 1].mean(1) < .16))]
        file.mesh(name, (a-center)*scale, b, c, i)
    file.save(role)


def uniform():
    body = BASE + displacement("caucasian-male-young")
    points, uv, triangles = fit(CLOTH, body)
    standing = (points-origin(body)) * [-.1, .1, -.1]
    # Les bras articulés prennent le relais à l'emmanchure.
    x, y, z = standing.T
    keep = (abs(x) < .215) | (y < -.44)
    triangles = triangles[keep[triangles[:,:,0]].all(1)]
    # Le bas du pantalon est rentré dans les bottines.
    cuff = np.clip((-y-1.355)/.16, 0, 1)
    standing[:,0] -= (x-np.sign(x)*.185)*cuff*.66
    standing[:,2] -= (z-.108)*cuff*.66
    seated = standing.copy()
    # Flexion de la hanche et du genou. Le bassin repose sur le coussin.
    hip = np.clip((-y-.57)/.29, 0, 1)
    knee = np.clip((-y-1.04)/.28, 0, 1)
    angle = 1.48*(hip-knee)
    leg = np.clip(-y-.714, 0, .455)
    seated[:, 1] = y + .95*leg - (z-.108)*np.sin(angle)
    seated[:, 2] = .108 + (z-.108)*np.cos(angle) - leg - np.maximum(0, -y-1.17)*.09
    seated[:, 0] *= 1-.22*knee
    # Le pilote allonge les jambes sous le pupitre sans déplacer son bassin.
    driver = seated.copy()
    # La ligne médiane du genou est dix centimètres au-dessus du bassin.
    # Sur la jambe, le tissu tourne autour de la ligne genou-cheville.
    thigh = np.clip((-y-.714)/.455, 0, 1)
    shin = np.clip((-y-1.169)/.428, 0, 1)
    flex = np.clip((-y-1.067)/.215, 0, 1)
    bend = 1.78 * hip - .96 * flex
    driver[:,1] = y + .557*thigh + .102*shin - (z-.108)*np.sin(bend)
    driver[:,2] = .108 + (z-.108)*np.cos(bend) - .448*thigh - .37*shin
    # Deux poses en miroir à l'intérieur du panier. Le genou se tourne
    # légèrement avant le tibia, pour garder les semelles sur le repose-pied.
    def basket(inward):
        p = seated.copy()
        p[:, 0] += .12 * inward * np.clip((-y-.74)/.39,0,1)
        p[:, 2] += .13*thigh + .135*knee*np.clip((-y-1.11)/.44,0,1)
        p[:, 1] += .156 * knee * np.clip((-y-1.19)/.38,0,1)
        return p - seated
    file = GLB()
    base = ImageOps.grayscale(Image.open(SRC/(CLOTH+"_diffuse.png")))
    ao = Image.open(SRC/(CLOTH+"_ao.png")).convert("L")
    cloth = ImageOps.colorize(ImageChops.multiply(base, ao), "#262a21","#7b856a")
    normal = Image.open(SRC/(CLOTH+"_normal.png"))
    file.data["materials"] = [pbr(file.texture(cloth, 1024), .92, doubleSided=True,
                                  normalTexture=file.texture(normal, 1024))]
    file.mesh("Coverall", seated, uv, triangles, 0, dict(Stand=standing-seated, Pedals=driver-seated, Left=basket(-1), Right=basket(1)))
    file.save("uniform")


if __name__ == "__main__":
    uniform()
    head("driver", "african", "male", 1.81)
    head("gunner", "asian", "female", 1.64)
    head("commander", "caucasian", "male", 1.73, True)
    head("loader", "caucasian", "male", 1.75)
