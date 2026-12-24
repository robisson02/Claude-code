"""Grand-Étal : ses décors sont peints ; ici, le signe de son secret."""
from composer import *


def excali_beurre():
    """Une motte de beurre sur sa planche, et un manche doré qui en dépasse."""
    s = Scene(); motte = prendre("i:beurre-motte", large=440, c1="#F2CE63"); s.pose(motte, 0, 0)
    couteau = prendre("o:couteau", haut=300, c1="#EDB52E", c2="#3D5DA8").rotate(171, Image.BICUBIC, expand=True); couteau = couteau.crop(couteau.getbbox())
    # On ne voit que le manche et un doigt de lame ; le beurre remonte un peu autour
    s.pose(prendre("i:argile", large=92, c1="#F6DC86"), 26, 214, .3).pose(tranche(couteau, y1=.52), 26, 244, .2)
    return s.pose(tranche(prendre("i:argile", large=80, c1="#F6DC86"), y0=.45), 28, 214, .15)


RECETTES = {"secret-grand-etal-excali-beurre": excali_beurre}
