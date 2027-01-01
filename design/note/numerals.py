"""Cuts the wide figures amounts are set in, from Anek Latin's variable font (SIL Open Font License).

Run: python3 design/note/numerals.py "AnekLatin[wdth,wght].ttf" apps/mobile/assets/font/RupezaNumerals.ttf
Get the source from https://github.com/google/fonts/tree/main/ofl/aneklatin. Needs fonttools.
"""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

source, target = sys.argv[1:]
font = instancer.instantiateVariableFont(TTFont(source), {"wdth": 112, "wght": 600})
options = subset.Options()
# No kerning: an amount is sized from its characters' own widths, and digits must not shift as others are typed.
options.layout_features = []
options.drop_tables += ["GPOS", "GSUB", "GDEF", "kern"]
options.name_IDs = ["*"]
cut = subset.Subsetter(options)
cut.populate(text="0123456789₹,.+-− ")
cut.subset(font)
for record in list(font["name"].names):
    if record.nameID in (1, 3, 4, 6, 16):
        font["name"].setName("RupezaNumerals", record.nameID, record.platformID, record.platEncID, record.langID)
font.save(target)

em, widths, names = font["head"].unitsPerEm, font["hmtx"], font.getBestCmap()
print({char: round(widths[names[ord(char)]][0] / em, 3) for char in "₹0123456789,."})
