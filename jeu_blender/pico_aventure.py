"""
PICO AVENTURE - un petit jeu de plateforme 2.5D jouable directement dans Blender
==================================================================================

Personnage, ennemis et niveau originaux, construits entierement en Python.
Compatible Blender 4.2+ (teste avec Blender 5.3).

UTILISATION
-----------
1. Ouvre Blender, va dans l'onglet "Scripting".
2. Ouvre ce fichier dans l'editeur de texte (Text > Open) puis clique "Run Script"
   (ou Alt+P). Le niveau est construit dans la collection "PicoNiveau".
   (Ou plus simple : ouvre directement pico_aventure.blend et autorise les scripts.)
3. Dans une vue 3D, appuie sur N pour ouvrir la barre laterale, onglet "Jeu",
   puis clique sur "Jouer"  (ou F3 > "Pico : Jouer").

Ligne de commande (genere un fichier .blend pret a jouer) :
    blender -b -P pico_aventure.py -- --save pico_aventure.blend

COMMANDES
---------
    Fleches / Q-D / A-D   se deplacer
    Espace / Haut / Z / W sauter (maintenir = sauter plus haut)
    Maj                   courir
    R                     recommencer
    P                     pause
    Echap                 quitter le jeu

BUT : ramasse les gemmes, saute sur les Ronces (ennemis violets) pour les ecraser,
frappe les caisses a rune par en dessous et atteins le drapeau au bout du niveau !
"""

import math
import sys
import time

import bmesh
import bpy
import blf
from mathutils import Matrix

COLL_NAME = "PicoNiveau"

# --------------------------------------------------------------------------------------
# Parametres de jeu
# --------------------------------------------------------------------------------------
GRAVITE = 32.0
VITESSE_MARCHE = 6.0
VITESSE_COURSE = 9.5
ACCEL_SOL = 45.0
ACCEL_AIR = 25.0
VITESSE_SAUT = 13.0
VITESSE_CHUTE_MAX = 25.0
TEMPS_COYOTE = 0.10
TAMPON_SAUT = 0.12
VIES_DEPART = 3
JOUEUR_DEMI_LARGEUR = 0.35
JOUEUR_HAUTEUR = 0.95
ENNEMI_DEMI_LARGEUR = 0.45
ENNEMI_HAUTEUR = 0.7
LIMITE_GAUCHE = -5.0
ZONE_MORTE = -10.0


# ======================================================================================
# 1) CONSTRUCTION DU NIVEAU
# ======================================================================================

def _materiau(nom, couleur, rugosite=0.6, emission=0.0, metal=0.0):
    mat = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    rgba = (*couleur, 1.0)
    mat.diffuse_color = rgba  # couleur utilisee par la vue "Solid"
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = rugosite
        bsdf.inputs["Metallic"].default_value = metal
        if emission > 0:
            bsdf.inputs["Emission Color"].default_value = rgba
            bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def _creer_mats():
    return {
        "terre": _materiau("Pico_Terre", (0.45, 0.26, 0.13)),
        "herbe": _materiau("Pico_Herbe", (0.30, 0.72, 0.25)),
        "pierre": _materiau("Pico_Pierre", (0.55, 0.55, 0.60), 0.8),
        "caisse": _materiau("Pico_Caisse", (0.85, 0.55, 0.20), 0.5),
        "caisse_vide": _materiau("Pico_CaisseVide", (0.35, 0.30, 0.28), 0.9),
        "rune": _materiau("Pico_Rune", (0.20, 0.95, 0.90), 0.2, emission=3.0),
        "corps": _materiau("Pico_Corps", (0.10, 0.70, 0.65), 0.4),
        "ventre": _materiau("Pico_Ventre", (0.98, 0.92, 0.75), 0.5),
        "echarpe": _materiau("Pico_Echarpe", (1.00, 0.80, 0.10), 0.5),
        "pied": _materiau("Pico_Pied", (0.95, 0.45, 0.15), 0.5),
        "feuille": _materiau("Pico_Feuille", (0.40, 0.85, 0.20), 0.5),
        "blanc": _materiau("Pico_Blanc", (1.0, 1.0, 1.0), 0.3),
        "noir": _materiau("Pico_Noir", (0.02, 0.02, 0.03), 0.2),
        "ronce": _materiau("Pico_Ronce", (0.50, 0.20, 0.65), 0.5),
        "epine": _materiau("Pico_Epine", (0.95, 0.85, 0.95), 0.4),
        "gemme": _materiau("Pico_Gemme", (1.00, 0.25, 0.60), 0.1, emission=2.0),
        "plateforme": _materiau("Pico_Plateforme", (0.25, 0.45, 0.95), 0.4),
        "mat_drapeau": _materiau("Pico_Mat", (0.85, 0.85, 0.85), 0.3, metal=0.8),
        "drapeau": _materiau("Pico_Drapeau", (0.20, 0.85, 0.40), 0.5),
        "lanterne": _materiau("Pico_Lanterne", (1.0, 0.75, 0.30), 0.3, emission=4.0),
        "colline": _materiau("Pico_Colline", (0.35, 0.62, 0.35), 0.9),
        "nuage": _materiau("Pico_Nuage", (1.0, 1.0, 1.0), 1.0),
        "tronc": _materiau("Pico_Tronc", (0.40, 0.25, 0.12), 0.9),
        "phare": _materiau("Pico_Phare", (0.95, 0.95, 0.90), 0.6),
        "phare_bande": _materiau("Pico_PhareBande", (0.20, 0.55, 0.90), 0.6),
    }


def _forme(nom, type_forme, dims, mat, coll, loc=(0, 0, 0), parent=None, rot=(0, 0, 0)):
    """Cree un objet maillage simple (box / sphere / cyl / cone / gemme)."""
    bm = bmesh.new()
    lisse = False
    if type_forme == "box":
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((*dims, 1.0)))
    elif type_forme == "sphere":
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=1.0,
                                  matrix=Matrix.Diagonal((*dims, 1.0)))
        lisse = True
    elif type_forme == "cyl":
        r, h = dims
        bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=r, radius2=r, depth=h)
        lisse = True
    elif type_forme == "cone":
        r1, r2, h = dims
        bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r1, radius2=r2, depth=h)
    elif type_forme == "gemme":
        r = dims[0]
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r, radius2=0.0,
                              depth=r * 1.1, matrix=Matrix.Translation((0, 0, r * 0.55)))
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.0, radius2=r,
                              depth=r * 1.1, matrix=Matrix.Translation((0, 0, -r * 0.55)))
    if lisse:
        for f in bm.faces:
            f.smooth = True
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(nom, me)
    coll.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    if parent is not None:
        ob.parent = parent
    return ob


def _vide(nom, coll, loc=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(nom, None)
    ob.empty_display_size = 0.3
    coll.objects.link(ob)
    ob.location = loc
    if parent is not None:
        ob.parent = parent
    return ob


def _marquer(ob, type_jeu, **props):
    """Enregistre le role de l'objet et sa position de depart (pour recommencer)."""
    ob["pico_type"] = type_jeu
    for k, v in props.items():
        ob[k] = v
    return ob


def _sauver_depart(coll):
    for ob in coll.all_objects:
        ob["p_loc"] = list(ob.location)
        ob["p_rot"] = list(ob.rotation_euler)
        ob["p_scale"] = list(ob.scale)


def _solide(nom, cx, cz, hx, hz, mat, coll, profondeur=2.0, kind="solide", **props):
    ob = _forme(nom, "box", (hx * 2, profondeur, hz * 2), mat, coll, loc=(cx, 0, cz))
    return _marquer(ob, kind, hx=hx, hz=hz, **props)


def _construire_pico(m, coll, x, z):
    """Pico : une petite boule turquoise avec une echarpe jaune et une pousse sur la tete."""
    racine = _marquer(_vide("Pico", coll, (x, 0, z)), "joueur")
    visuel = _marquer(_vide("Pico_Visuel", coll, (0, 0, 0), racine), "joueur_visuel")
    _forme("Pico_CorpsBoule", "sphere", (0.42, 0.40, 0.40), m["corps"], coll, (0, 0, 0.52), visuel)
    _forme("Pico_VentreTache", "sphere", (0.26, 0.10, 0.24), m["ventre"], coll, (0.06, -0.33, 0.42), visuel)
    _forme("Pico_Echarpe", "cyl", (0.40, 0.10), m["echarpe"], coll, (0, 0, 0.70), visuel)
    _forme("Pico_EcharpePan", "box", (0.10, 0.06, 0.28), m["echarpe"], coll, (-0.38, -0.05, 0.58), visuel,
           rot=(0, 0.4, 0))
    for i, dx in enumerate((-0.02, 0.20)):
        _forme(f"Pico_Oeil{i}", "sphere", (0.10, 0.06, 0.14), m["blanc"], coll, (dx, -0.36, 0.66), visuel)
        _forme(f"Pico_Pupille{i}", "sphere", (0.05, 0.04, 0.08), m["noir"], coll, (dx + 0.03, -0.41, 0.66), visuel)
    _forme("Pico_Tige", "cyl", (0.03, 0.22), m["feuille"], coll, (0, 0, 0.98), visuel)
    _forme("Pico_Feuille", "sphere", (0.16, 0.05, 0.07), m["feuille"], coll, (0.10, 0, 1.08), visuel,
           rot=(0, -0.5, 0))
    for i, dx in enumerate((-0.15, 0.15)):
        pied = _forme(f"Pico_Pied{i}", "sphere", (0.15, 0.12, 0.08), m["pied"], coll, (dx, 0, 0.07), visuel)
        _marquer(pied, "joueur_pied", base_x=dx, phase=i * math.pi)
    return racine


def _construire_ronce(m, coll, nom, x, z, mini, maxi, vitesse=2.0):
    """Ronce : un ennemi violet trapu couvert d'epines."""
    racine = _marquer(_vide(nom, coll, (x, 0, z)), "ennemi", mini=mini, maxi=maxi, vitesse=vitesse)
    visuel = _marquer(_vide(nom + "_Visuel", coll, (0, 0, 0), racine), "ennemi_visuel")
    _forme(nom + "_Corps", "sphere", (0.48, 0.42, 0.36), m["ronce"], coll, (0, 0, 0.36), visuel)
    for i in range(5):
        a = -0.9 + i * 0.45
        _forme(f"{nom}_Epine{i}", "cone", (0.08, 0.0, 0.25), m["epine"], coll,
               (math.sin(a) * 0.42, 0.05, 0.36 + math.cos(a) * 0.36), visuel, rot=(0, a, 0))
    for i, dx in enumerate((-0.15, 0.15)):
        _forme(f"{nom}_Oeil{i}", "sphere", (0.09, 0.05, 0.08), m["blanc"], coll, (dx, -0.38, 0.45), visuel)
        _forme(f"{nom}_Pup{i}", "sphere", (0.04, 0.03, 0.05), m["noir"], coll, (dx, -0.42, 0.44), visuel)
        _forme(f"{nom}_Sourcil{i}", "box", (0.16, 0.03, 0.04), m["noir"], coll, (dx, -0.40, 0.56), visuel,
               rot=(0, 0.45 if dx < 0 else -0.45, 0))
    return racine


def _gemme(m, coll, nom, x, z, type_jeu="gemme"):
    ob = _forme(nom, "gemme", (0.26,), m["gemme"], coll, (x, 0, z))
    return _marquer(ob, type_jeu)


def construire_niveau():
    # --- nettoyage de l'ancien niveau -------------------------------------------------
    ancienne = bpy.data.collections.get(COLL_NAME)
    if ancienne:
        for ob in list(ancienne.all_objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(ancienne)
    for me in [me for me in bpy.data.meshes if me.users == 0]:
        bpy.data.meshes.remove(me)

    scene = bpy.context.scene
    coll = bpy.data.collections.new(COLL_NAME)
    scene.collection.children.link(coll)
    m = _creer_mats()

    # --- sol (avec des trous) ---------------------------------------------------------
    segments_sol = [(-6, 26), (29, 46), (52, 62), (66, 92), (96, 126)]
    for i, (x0, x1) in enumerate(segments_sol):
        cx, hx = (x0 + x1) / 2, (x1 - x0) / 2
        sol = _solide(f"Sol{i}", cx, -2.0, hx, 2.0, m["terre"], coll, profondeur=3.0)
        _forme(f"Sol{i}_Herbe", "box", (hx * 2 + 0.1, 3.1, 0.3), m["herbe"], coll, (0, 0, 1.9), sol)

    # --- blocs, caisses a rune, piliers, plateformes ---------------------------------
    def caisse(nom, x, z):
        c = _solide(nom, x, z, 0.5, 0.5, m["caisse"], coll, profondeur=1.0, kind="caisse",
                    mat_plein=m["caisse"].name, mat_vide=m["caisse_vide"].name)
        rune = _forme(nom + "_Rune", "gemme", (0.18,), m["rune"], coll, (0, -0.52, 0), c, rot=(math.pi / 2, 0, 0))
        _marquer(rune, "rune")
        bonus = _gemme(m, coll, nom + "_Bonus", x, z + 0.4, "gemme_bonus")
        bonus.scale = (0, 0, 0)
        c["bonus"] = bonus.name
        c["rune"] = rune.name

    def bloc(nom, x, z):
        _solide(nom, x, z, 0.5, 0.5, m["pierre"], coll, profondeur=1.0)

    bloc("Bloc1", 9, 3.5)
    caisse("Caisse1", 10, 3.5)
    bloc("Bloc2", 11, 3.5)
    caisse("Caisse2", 16, 3.5)
    _solide("Pilier1", 19.5, 0.8, 0.8, 0.8, m["pierre"], coll)
    _solide("Plateforme1", 30, 1.95, 2.0, 0.25, m["pierre"], coll)
    _solide("Plateforme2", 35.5, 3.95, 1.5, 0.25, m["pierre"], coll)
    _solide("Ascenseur", 49, -0.25, 1.3, 0.25, m["plateforme"], coll, kind="mobile",
            amplitude=2.0, vitesse=1.2)
    bloc("Bloc3", 56, 3.5)
    caisse("Caisse3", 57, 3.5)
    bloc("Bloc4", 58, 3.5)
    _solide("Pilier2", 72, 0.75, 0.8, 0.75, m["pierre"], coll)
    _solide("Pilier3", 79, 1.2, 0.8, 1.2, m["pierre"], coll)
    for i in range(6):
        _solide(f"Marche{i}", 85.5 + i, (i + 1) / 2, 0.5, (i + 1) / 2, m["pierre"], coll)
    caisse("Caisse4", 103, 3.5)

    # --- le heros -------------------------------------------------------------------
    _construire_pico(m, coll, 0, 0)

    # --- ennemis ----------------------------------------------------------------------
    _construire_ronce(m, coll, "Ronce1", 14, 0, 12.0, 18.0)
    _construire_ronce(m, coll, "Ronce2", 40, 0, 30.0, 45.0, 2.5)
    _construire_ronce(m, coll, "Ronce3", 57, 0, 53.0, 59.5)
    _construire_ronce(m, coll, "Ronce4", 75, 0, 73.5, 77.5, 1.6)
    _construire_ronce(m, coll, "Ronce5", 104, 0, 98.0, 110.0, 2.8)
    _construire_ronce(m, coll, "Ronce6", 108, 0, 98.0, 112.0, 2.2)

    # --- gemmes -----------------------------------------------------------------------
    positions = [(4, 1.2), (5.5, 1.8), (7, 1.2),
                 (19.5, 2.5), (27.5, 2.5),
                 (29, 3.0), (30, 3.3), (31, 3.0), (35, 5.0), (36, 5.0),
                 (49, 2.0),
                 (64, 2.2),
                 (72, 2.5), (79, 3.4),
                 (86.5, 3.0), (88.5, 5.0), (90.5, 7.0), (93, 7.5), (95, 6.5),
                 (100, 1.0), (101, 1.0), (102, 1.0), (110, 2.0), (112, 2.5), (114, 2.0)]
    for i, (x, z) in enumerate(positions):
        _gemme(m, coll, f"Gemme{i:02d}", x, z)

    # --- point de passage : une lanterne ---------------------------------------------
    lant = _marquer(_vide("Lanterne", coll, (67, 0, 0)), "checkpoint")
    _forme("Lanterne_Poteau", "cyl", (0.06, 1.6), m["tronc"], coll, (0, 0.6, 0.8), lant)
    _forme("Lanterne_Lumiere", "sphere", (0.22, 0.22, 0.28), m["lanterne"], coll, (0, 0.6, 1.75), lant)

    # --- arrivee : mat + drapeau + phare ---------------------------------------------
    arrivee = _marquer(_vide("Arrivee", coll, (118, 0, 0)), "arrivee")
    _forme("Arrivee_Mat", "cyl", (0.08, 7.0), m["mat_drapeau"], coll, (0, 0, 3.5), arrivee)
    _forme("Arrivee_Boule", "sphere", (0.2, 0.2, 0.2), m["echarpe"], coll, (0, 0, 7.1), arrivee)
    drapeau = _forme("Arrivee_Drapeau", "box", (1.2, 0.05, 0.8), m["drapeau"], coll, (0.65, 0, 6.4), arrivee)
    _marquer(drapeau, "drapeau")
    _forme("Arrivee_Socle", "box", (0.8, 0.8, 0.4), m["pierre"], coll, (0, 0, 0.2), arrivee)
    for i in range(4):
        _forme(f"Phare{i}", "cyl", (1.4 - i * 0.12, 1.5), m["phare" if i % 2 == 0 else "phare_bande"], coll,
               (123, 2.5, 0.75 + i * 1.5))
    _forme("Phare_Feu", "sphere", (0.7, 0.7, 0.7), m["lanterne"], coll, (123, 2.5, 6.6))

    # --- decor : collines, arbres, nuages ---------------------------------------------
    for i in range(14):
        x = -5 + i * 10 + (i % 3) * 2
        r = 4 + (i * 7) % 5
        _forme(f"Colline{i}", "sphere", (r, 2.0, r * 0.7), m["colline"], coll, (x, 12, -1))
    for i in range(10):
        x = 2 + i * 12.5
        if any(x0 + 1 < x < x1 - 1 for x0, x1 in segments_sol):
            _forme(f"Arbre{i}_Tronc", "cyl", (0.2, 2.0), m["tronc"], coll, (x, 3.5, 1.0))
            _forme(f"Arbre{i}_Feuilles", "sphere", (1.1, 1.1, 1.3), m["herbe"], coll, (x, 3.5, 2.6))
    for i in range(10):
        x = i * 13 + 3
        z = 9 + (i % 3) * 1.5
        for j, (dx, dz, r) in enumerate(((0, 0, 1.0), (1.0, 0.2, 0.8), (-1.0, 0.1, 0.75), (0.4, 0.6, 0.7))):
            _forme(f"Nuage{i}_{j}", "sphere", (r * 1.2, 0.6, r), m["nuage"], coll, (x + dx, 15, z + dz))

    # --- camera, lumieres, monde -------------------------------------------------------
    cam_data = bpy.data.cameras.new("Pico_Camera")
    cam_data.lens = 35
    cam = bpy.data.objects.new("Pico_Camera", cam_data)
    coll.objects.link(cam)
    cam.location = (5, -22, 4)
    cam.rotation_euler = (math.radians(88), 0, 0)
    _marquer(cam, "camera")
    scene.camera = cam

    soleil_data = bpy.data.lights.new("Pico_Soleil", "SUN")
    soleil_data.energy = 3.0
    soleil = bpy.data.objects.new("Pico_Soleil", soleil_data)
    coll.objects.link(soleil)
    soleil.rotation_euler = (math.radians(50), math.radians(-25), math.radians(20))

    monde = scene.world or bpy.data.worlds.new("Pico_Monde")
    scene.world = monde
    if bpy.app.version < (5, 0, 0):
        monde.use_nodes = True
    fond = monde.node_tree.nodes.get("Background")
    if fond:
        fond.inputs["Color"].default_value = (0.45, 0.70, 1.0, 1.0)
        fond.inputs["Strength"].default_value = 0.6
    monde.color = (0.45, 0.70, 1.0)

    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    _sauver_depart(coll)
    return coll


# ======================================================================================
# 2) LOGIQUE DU JEU (independante de l'interface : testable sans fenetre)
# ======================================================================================

class Boite:
    __slots__ = ("ob", "kind", "cx", "cz", "hx", "hz", "base_x", "amp", "vit", "dx", "utilisee")

    def __init__(self, ob):
        self.ob = ob
        self.kind = ob["pico_type"]
        self.cx, self.cz = ob["p_loc"][0], ob["p_loc"][2]
        self.hx, self.hz = float(ob["hx"]), float(ob["hz"])
        self.base_x = self.cx
        self.amp = float(ob.get("amplitude", 0.0))
        self.vit = float(ob.get("vitesse", 0.0))
        self.dx = 0.0
        self.utilisee = False

    @property
    def x0(self):
        return self.cx - self.hx

    @property
    def x1(self):
        return self.cx + self.hx

    @property
    def z0(self):
        return self.cz - self.hz

    @property
    def z1(self):
        return self.cz + self.hz


class Ennemi:
    def __init__(self, ob):
        self.ob = ob
        self.visuel = next(c for c in ob.children if c.get("pico_type") == "ennemi_visuel")
        self.x, self.z = ob["p_loc"][0], ob["p_loc"][2]
        self.mini, self.maxi = float(ob["mini"]), float(ob["maxi"])
        self.vitesse = float(ob["vitesse"])
        self.dir = -1.0
        self.etat = "vivant"   # vivant -> ecrase -> parti
        self.minuteur = 0.0


class Jeu:
    def __init__(self):
        coll = bpy.data.collections.get(COLL_NAME)
        if coll is None:
            raise RuntimeError("Niveau introuvable : lance d'abord le script pour le construire.")
        self.objets = [ob for ob in coll.all_objects if "pico_type" in ob]
        self.reinitialiser()

    # ------------------------------------------------------------------------------
    def _restaurer_scene(self):
        for ob in self.objets:
            if "p_loc" in ob:
                ob.location = ob["p_loc"]
                ob.rotation_euler = ob["p_rot"]
                ob.scale = ob["p_scale"]
            if ob["pico_type"] == "caisse":
                ob.material_slots[0].material = bpy.data.materials[ob["mat_plein"]]

    def reinitialiser(self):
        self._restaurer_scene()
        par_type = {}
        for ob in self.objets:
            par_type.setdefault(ob["pico_type"], []).append(ob)

        self.joueur = par_type["joueur"][0]
        self.visuel = par_type["joueur_visuel"][0]
        self.pieds = par_type.get("joueur_pied", [])
        self.camera = par_type["camera"][0]
        self.solides = [Boite(o) for k in ("solide", "caisse", "mobile") for o in par_type.get(k, [])]
        self.mobiles = [b for b in self.solides if b.kind == "mobile"]
        self.ennemis = [Ennemi(o) for o in par_type.get("ennemi", [])]
        self.gemmes = list(par_type.get("gemme", []))
        self.total_gemmes = len(self.gemmes) + len(par_type.get("caisse", []))
        self.effets = []   # gemmes bonus qui sortent des caisses
        self.checkpoint = par_type["checkpoint"][0] if "checkpoint" in par_type else None
        self.arrivee = par_type["arrivee"][0]
        self.drapeau = par_type["drapeau"][0]

        self.x, self.z = self.joueur["p_loc"][0], self.joueur["p_loc"][2]
        self.depart = (self.x, self.z)
        self.vx = self.vz = 0.0
        self.au_sol = False
        self.support = None
        self.coyote = 0.0
        self.tampon_saut = 0.0
        self.saut_tenu = False
        self.direction = 1.0
        self.invincible = 0.0
        self.vies = VIES_DEPART
        self.gemmes_ramassees = 0
        self.chrono = 0.0
        self.t = 0.0
        self.etat = "jeu"   # jeu | pause | victoire | perdu
        self.message = "C'est parti !"
        self.message_t = 1.5
        self.cam_x, self.cam_z = self.x + 3, 4.0

    # ------------------------------------------------------------------------------
    @staticmethod
    def _chevauche(ax0, ax1, az0, az1, b):
        return ax0 < b.x1 and ax1 > b.x0 and az0 < b.z1 and az1 > b.z0

    def appuyer_saut(self):
        self.tampon_saut = TAMPON_SAUT

    def basculer_pause(self):
        if self.etat == "jeu":
            self.etat = "pause"
        elif self.etat == "pause":
            self.etat = "jeu"

    def _blesser(self):
        if self.invincible > 0:
            return
        self.vies -= 1
        if self.vies <= 0:
            self.etat = "perdu"
            self.message = ""
            return
        self.x, self.z = self.depart
        self.vx = self.vz = 0.0
        self.invincible = 2.0
        self.message, self.message_t = "Aie !", 1.0

    def _frapper_caisse(self, b):
        b.utilisee = True
        b.ob.material_slots[0].material = bpy.data.materials[b.ob["mat_vide"]]
        bpy.data.objects[b.ob["rune"]].scale = (0, 0, 0)
        bonus = bpy.data.objects[b.ob["bonus"]]
        bonus.scale = (1, 1, 1)
        self.effets.append([bonus, 0.0, b.cz + 0.6])
        self.gemmes_ramassees += 1

    # ------------------------------------------------------------------------------
    def etape(self, dt, gauche, droite, saut_tenu, course):
        dt = min(dt, 1 / 30)
        self.t += dt
        self.message_t = max(0.0, self.message_t - dt)
        if self.etat == "pause":
            return
        self._animer_decor(dt)
        if self.etat != "jeu":
            self._mettre_a_jour_visuels(dt)
            return
        self.chrono += dt

        # plateformes mobiles (et on emporte le joueur s'il est dessus)
        for b in self.mobiles:
            nx = b.base_x + b.amp * math.sin(self.t * b.vit)
            b.dx, b.cx = nx - b.cx, nx
            b.ob.location.x = nx
        if self.au_sol and self.support is not None and self.support.kind == "mobile":
            self.x += self.support.dx

        # deplacement horizontal
        entree = (1.0 if droite else 0.0) - (1.0 if gauche else 0.0)
        vmax = VITESSE_COURSE if course else VITESSE_MARCHE
        accel = ACCEL_SOL if self.au_sol else ACCEL_AIR
        cible = entree * vmax
        if self.vx < cible:
            self.vx = min(cible, self.vx + accel * dt)
        elif self.vx > cible:
            self.vx = max(cible, self.vx - accel * dt)
        if entree:
            self.direction = entree

        hw, h = JOUEUR_DEMI_LARGEUR, JOUEUR_HAUTEUR
        self.x += self.vx * dt
        for b in self.solides:
            if self._chevauche(self.x - hw, self.x + hw, self.z + 0.01, self.z + h, b):
                if self.x < b.cx:
                    self.x = b.x0 - hw - 1e-4
                else:
                    self.x = b.x1 + hw + 1e-4
                self.vx = 0.0
        if self.x < LIMITE_GAUCHE:
            self.x, self.vx = LIMITE_GAUCHE, 0.0

        # saut (avec "coyote time" et tampon de saut)
        self.coyote = TEMPS_COYOTE if self.au_sol else max(0.0, self.coyote - dt)
        self.tampon_saut = max(0.0, self.tampon_saut - dt)
        if self.tampon_saut > 0 and self.coyote > 0:
            self.vz = VITESSE_SAUT + abs(self.vx) * 0.15
            self.tampon_saut = self.coyote = 0.0
            self.au_sol = False

        # gravite (plus forte si on relache le bouton de saut -> saut variable)
        g = GRAVITE * (1.0 if (saut_tenu and self.vz > 0) else 1.8)
        self.vz = max(-VITESSE_CHUTE_MAX, self.vz - g * dt)
        self.z += self.vz * dt
        self.au_sol, self.support = False, None
        caisse_frappee = None
        for b in self.solides:
            if self._chevauche(self.x - hw, self.x + hw, self.z, self.z + h, b):
                if self.vz <= 0 and self.z + h * 0.5 > b.cz:
                    self.z, self.vz = b.z1, 0.0
                    self.au_sol, self.support = True, b
                elif self.vz > 0:
                    self.z, self.vz = b.z0 - h, 0.0
                    if b.kind == "caisse" and not b.utilisee:
                        if caisse_frappee is None or abs(b.cx - self.x) < abs(caisse_frappee.cx - self.x):
                            caisse_frappee = b
        if caisse_frappee is not None:
            self._frapper_caisse(caisse_frappee)

        # ennemis
        self.invincible = max(0.0, self.invincible - dt)
        for e in self.ennemis:
            if e.etat == "vivant":
                e.x += e.dir * e.vitesse * dt
                if e.x < e.mini:
                    e.x, e.dir = e.mini, 1.0
                elif e.x > e.maxi:
                    e.x, e.dir = e.maxi, -1.0
                if (abs(e.x - self.x) < ENNEMI_DEMI_LARGEUR + hw
                        and self.z < e.z + ENNEMI_HAUTEUR and self.z + h > e.z):
                    if self.vz < 0 and self.z > e.z + ENNEMI_HAUTEUR * 0.35:
                        e.etat, e.minuteur = "ecrase", 0.5
                        self.vz = 10.0 if saut_tenu else 7.0
                        self.message, self.message_t = "Ecrase !", 0.6
                    else:
                        self._blesser()
            elif e.etat == "ecrase":
                e.minuteur -= dt
                if e.minuteur <= 0:
                    e.etat = "parti"

        # gemmes
        for gm in list(self.gemmes):
            if abs(gm.location.x - self.x) < 0.6 and abs(gm.location.z - (self.z + 0.5)) < 0.8:
                gm.scale = (0, 0, 0)
                self.gemmes.remove(gm)
                self.gemmes_ramassees += 1

        # chute dans un trou
        if self.z < ZONE_MORTE:
            self.invincible = 0.0
            self._blesser()

        # point de passage
        if self.checkpoint is not None and self.x > self.checkpoint.location.x and self.depart[0] < self.checkpoint.location.x:
            self.depart = (self.checkpoint.location.x, 0.0)
            self.message, self.message_t = "Point de passage !", 1.5

        # arrivee
        if self.x >= self.arrivee.location.x - 0.3:
            self.x = self.arrivee.location.x - 0.3
            self.vx = 0.0
            self.etat = "victoire"

        self._mettre_a_jour_visuels(dt)

    # ------------------------------------------------------------------------------
    def _animer_decor(self, dt):
        for gm in self.gemmes:
            gm.rotation_euler.z = self.t * 2.5
        for eff in list(self.effets):
            ob, age, z0 = eff
            age += dt
            eff[1] = age
            ob.location.z = z0 + min(age, 0.35) * 4.0
            ob.rotation_euler.z = age * 12
            if age > 0.6:
                ob.scale = (0, 0, 0)
                self.effets.remove(eff)
        if self.etat == "victoire":
            d = self.drapeau
            d.location.z = max(1.0, d.location.z - dt * 4.0)

    def _mettre_a_jour_visuels(self, dt):
        self.joueur.location = (self.x, 0.0, self.z)
        clignote = self.invincible > 0 and int(self.t * 12) % 2 == 0
        s = 0.0 if clignote else 1.0
        etire = 1.0 + max(-0.15, min(0.15, self.vz * 0.012)) if not self.au_sol else 1.0
        self.visuel.scale = (self.direction * s / etire ** 0.5, s, s * etire)
        course = self.au_sol and abs(self.vx) > 0.5
        self.visuel.location.z = abs(math.sin(self.t * 14)) * 0.08 if course else 0.0
        for p in self.pieds:
            balance = math.sin(self.t * 16 + p["phase"]) * 0.15 if course else 0.0
            p.location.x = p["base_x"] + balance
            p.location.z = 0.07 + (max(0.0, balance) * 0.4 if course else 0.0)

        for e in self.ennemis:
            if e.etat == "vivant":
                e.ob.location = (e.x, 0.0, e.z)
                e.visuel.scale = (-e.dir, 1.0, 1.0 + math.sin(self.t * 10 + e.x) * 0.06)
            elif e.etat == "ecrase":
                e.visuel.scale = (1.3, 1.0, 0.25)
            else:
                e.visuel.scale = (0, 0, 0)

        # camera qui suit le joueur en douceur
        k = min(1.0, dt * 5.0)
        self.cam_x += ((self.x + 3.0 * self.direction) - self.cam_x) * k
        self.cam_z += (max(4.0, self.z + 2.5) - self.cam_z) * k * 0.6
        self.cam_x = max(6.0, min(114.0, self.cam_x))
        self.camera.location = (self.cam_x, -22.0, self.cam_z)

    def textes_hud(self):
        lignes = [f"Gemmes : {self.gemmes_ramassees}/{self.total_gemmes}",
                  f"Vies : {self.vies}",
                  f"Temps : {self.chrono:5.1f} s"]
        centre = ""
        sous_titre = ""
        if self.etat == "pause":
            centre, sous_titre = "PAUSE", "P pour reprendre"
        elif self.etat == "victoire":
            centre = "VICTOIRE !"
            sous_titre = f"{self.gemmes_ramassees}/{self.total_gemmes} gemmes en {self.chrono:.1f} s  -  R pour rejouer"
        elif self.etat == "perdu":
            centre, sous_titre = "PERDU...", "R pour recommencer"
        elif self.message_t > 0:
            centre = self.message
        return lignes, centre, sous_titre


# ======================================================================================
# 3) INTEGRATION DANS BLENDER : operateur modal, HUD et panneau
# ======================================================================================

TOUCHES_GAUCHE = {"LEFT_ARROW", "Q", "A"}
TOUCHES_DROITE = {"RIGHT_ARROW", "D"}
TOUCHES_SAUT = {"SPACE", "UP_ARROW", "Z", "W"}
TOUCHES_COURSE = {"LEFT_SHIFT", "RIGHT_SHIFT"}
TOUCHES_JEU = TOUCHES_GAUCHE | TOUCHES_DROITE | TOUCHES_SAUT | TOUCHES_COURSE | {"R", "P", "ESC"}


def _dessiner_hud(op, _context):
    jeu = op.jeu
    if jeu is None:
        return
    lignes, centre, sous_titre = jeu.textes_hud()
    font = 0
    blf.enable(font, blf.SHADOW)
    blf.shadow(font, 3, 0.0, 0.0, 0.0, 0.8)
    blf.shadow_offset(font, 2, -2)
    region = bpy.context.region
    larg, haut = region.width, region.height
    blf.size(font, 26)
    blf.color(font, 1.0, 1.0, 1.0, 1.0)
    for i, txt in enumerate(lignes):
        blf.position(font, 30, haut - 50 - i * 34, 0)
        blf.draw(font, txt)
    if centre:
        blf.size(font, 64)
        blf.color(font, 1.0, 0.85, 0.2, 1.0)
        w, _h = blf.dimensions(font, centre)
        blf.position(font, (larg - w) / 2, haut * 0.6, 0)
        blf.draw(font, centre)
    if sous_titre:
        blf.size(font, 24)
        blf.color(font, 1.0, 1.0, 1.0, 1.0)
        w, _h = blf.dimensions(font, sous_titre)
        blf.position(font, (larg - w) / 2, haut * 0.6 - 50, 0)
        blf.draw(font, sous_titre)
    blf.size(font, 16)
    blf.color(font, 1.0, 1.0, 1.0, 0.8)
    aide = "Fleches/QD: bouger   Espace: sauter   Maj: courir   P: pause   R: recommencer   Echap: quitter"
    blf.position(font, 30, 20, 0)
    blf.draw(font, aide)
    blf.disable(font, blf.SHADOW)


class PICO_OT_jouer(bpy.types.Operator):
    """Lancer Pico Aventure dans cette vue 3D"""
    bl_idname = "pico.jouer"
    bl_label = "Pico : Jouer"

    _timer = None
    _hud = None
    jeu = None

    @classmethod
    def poll(cls, context):
        return context.area is not None and context.area.type == "VIEW_3D"

    def invoke(self, context, event):
        try:
            self.jeu = Jeu()
        except RuntimeError as err:
            self.report({"ERROR"}, str(err))
            return {"CANCELLED"}
        self.touches = set()
        self.area = context.area
        space = context.space_data
        r3d = space.region_3d
        sh = space.shading
        self.sauvegarde = {
            "persp": r3d.view_perspective,
            "type": sh.type, "color_type": sh.color_type, "light": sh.light,
            "shadows": sh.show_shadows, "bg": sh.background_type,
            "bg_color": tuple(sh.background_color), "overlays": space.overlay.show_overlays,
        }
        context.scene.camera = self.jeu.camera
        r3d.view_perspective = "CAMERA"
        sh.type = "SOLID"
        sh.color_type = "MATERIAL"
        sh.light = "STUDIO"
        sh.show_shadows = True
        sh.background_type = "VIEWPORT"
        sh.background_color = (0.45, 0.70, 1.0)
        space.overlay.show_overlays = False
        try:
            bpy.ops.view3d.view_center_camera()
        except RuntimeError:
            pass

        self._dernier = time.perf_counter()
        wm = context.window_manager
        self._timer = wm.event_timer_add(1 / 60, window=context.window)
        self._hud = bpy.types.SpaceView3D.draw_handler_add(_dessiner_hud, (self, context), "WINDOW", "POST_PIXEL")
        wm.modal_handler_add(self)
        return {"RUNNING_MODAL"}

    def _quitter(self, context):
        context.window_manager.event_timer_remove(self._timer)
        bpy.types.SpaceView3D.draw_handler_remove(self._hud, "WINDOW")
        if self.jeu is not None:
            self.jeu._restaurer_scene()
        space = self.area.spaces.active
        s = self.sauvegarde
        space.region_3d.view_perspective = s["persp"]
        sh = space.shading
        sh.type, sh.color_type, sh.light = s["type"], s["color_type"], s["light"]
        sh.show_shadows, sh.background_type, sh.background_color = s["shadows"], s["bg"], s["bg_color"]
        space.overlay.show_overlays = s["overlays"]
        self.jeu = None
        self.area.tag_redraw()
        return {"CANCELLED"}

    def modal(self, context, event):
        if event.type == "TIMER":
            maintenant = time.perf_counter()
            dt, self._dernier = maintenant - self._dernier, maintenant
            t = self.touches
            self.jeu.etape(dt,
                           gauche=bool(t & TOUCHES_GAUCHE),
                           droite=bool(t & TOUCHES_DROITE),
                           saut_tenu=bool(t & TOUCHES_SAUT),
                           course=bool(t & TOUCHES_COURSE))
            self.area.tag_redraw()
            return {"RUNNING_MODAL"}

        if event.type in TOUCHES_JEU:
            if event.value == "PRESS":
                if event.type == "ESC":
                    return self._quitter(context)
                if event.type == "R":
                    self.jeu.reinitialiser()
                elif event.type == "P":
                    self.jeu.basculer_pause()
                elif event.type in TOUCHES_SAUT and event.type not in self.touches:
                    self.jeu.appuyer_saut()
                self.touches.add(event.type)
            elif event.value == "RELEASE":
                self.touches.discard(event.type)
            return {"RUNNING_MODAL"}

        if event.type in {"WINDOW_DEACTIVATE"}:
            self.touches.clear()
        return {"PASS_THROUGH"}


class PICO_OT_construire(bpy.types.Operator):
    """(Re)construire le niveau de Pico Aventure"""
    bl_idname = "pico.construire"
    bl_label = "Pico : Reconstruire le niveau"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        construire_niveau()
        return {"FINISHED"}


class PICO_PT_panneau(bpy.types.Panel):
    bl_label = "Pico Aventure"
    bl_idname = "PICO_PT_panneau"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Jeu"

    def draw(self, context):
        col = self.layout.column(align=True)
        col.scale_y = 1.6
        col.operator("pico.jouer", text="Jouer", icon="PLAY")
        self.layout.operator("pico.construire", text="Reconstruire le niveau", icon="FILE_REFRESH")
        box = self.layout.box()
        for ligne in ("Fleches / Q-D : bouger", "Espace : sauter", "Maj : courir",
                      "P : pause   R : recommencer", "Echap : quitter"):
            box.label(text=ligne)


CLASSES = (PICO_OT_jouer, PICO_OT_construire, PICO_PT_panneau)


def register():
    for cls in CLASSES:
        try:
            bpy.utils.unregister_class(getattr(bpy.types, cls.__name__))
        except (AttributeError, RuntimeError):
            pass
        bpy.utils.register_class(cls)


def unregister():
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)


def _embarquer_script():
    """Copie ce script dans le .blend pour que le jeu marche en rouvrant le fichier."""
    try:
        with open(__file__, encoding="utf-8") as f:
            source = f.read()
    except OSError:
        return
    txt = bpy.data.texts.get("pico_aventure.py") or bpy.data.texts.new("pico_aventure.py")
    txt.from_string(source)
    txt.use_module = True


if __name__ == "__main__":
    register()
    # A l'ouverture d'un .blend, Blender relance ce script : on ne reconstruit pas
    # un niveau deja present (bouton "Reconstruire le niveau" pour forcer).
    if bpy.data.collections.get(COLL_NAME) is None:
        construire_niveau()
        _embarquer_script()
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--save" in argv:
        chemin = bpy.path.abspath(argv[argv.index("--save") + 1])
        bpy.ops.wm.save_as_mainfile(filepath=chemin)
        print(f"Niveau sauvegarde dans {chemin}")
    print("Pico Aventure pret ! Vue 3D > N > onglet 'Jeu' > Jouer")
else:
    register()
