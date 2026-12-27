import json,re,sys
sys.path.insert(0,'.')
from vm import get, verse_lines
rows=[json.loads(l) for l in open('scenes6.jsonl') if l.strip()]
issues=[]
# common english words that look like names but aren't proper nouns
STOP=set("""I A An The In On At By For With To From Of And Or But As It He She They We You His Her Their This That These Those
There Here Now Then When Where What Which Who Whom Whose Why How All Any Both Each Few More Most Other Some Such No Nor Not Only
Own Same So Than Too Very Can Will Just Should Now Upon Once Here There When Where Why How All Also Because While During Before After
Above Below Under Over Between Among Through Throughout Against Toward Towards Within Without Since Until Whether Yet One Two
Man Men Woman Women Boy Girl Child Children Father Mother Brother Sister Son Daughter King Queen Priest Prophet Lord God
Hands Hand Eyes Eye Head Heart Face Feet Foot Feet Voice Words Word Light Fire Water Cloud Smoke Stone Stones Wood Iron Bronze
Gold Silver Sheep Goats Ox Oxen Donkey Donkeys Horse Horses Cart Cart Boat Ship City Town Wall Walls Gate Gates Street Road
Path Field Fields Tree Trees Ant Ants Bee Bees Fly Flies Lion Lions Horse Camel Sheepfold Tent Tents House Houses Courtyard
Street Streets Lamp Lamps Candle Day Days Night Nights Morning Evening Noon Dusk Dawn Sun Moon Star Stars Sky Earth Land Sea
Water Wind Rain Snow Dust Sand Stone Rock Rocks Clay Bread Wine Oil Milk Honey Salt Meat Fish Bird Birds Wing Wings
Old Young Man Woman Boy Girl Uncle Cousin Brother Neighbor Neighbour Servant Master King Prince Ruler Officer
Work Works Working Hand Hands Head Heads Heart Hearts Mind Eyes Face Voices Word Words Gift Gifts
New Old Great Small High Low Long Short Deep Wide Narrow Strong Weak Rich Poor
Left Right Up Down Back Front Near Far East West North South
Bit Lot Far Less Much Many More Most First Last Next
One Thing Ways Word Work Place Land House Time Times Day Days Year Years Part Parts Side Sides End Ends
Keep Held Held Held Held Held Held Held
Place Places Point Points Line Lines Circle Round Square
Late Early Long Short Far Near High Low
Sun Moon Star Sky Cloud Light Dark Shadow Shadow
Get Gets Getting Went Gone Come Comes Coming
Came Saw See Seen Look Looks Looking
Say Says Said Speak Speaks Spoke Speak
Make Makes Made Made Made
""".split())
for r in rows:
    b=r['book']; ch=r['chapter']
    sc=r['scene']
    x=get(b,ch)
    txt=' '.join(t for n,t in verse_lines(x))
    words=re.findall(r"\b[A-Z][a-zA-Z'’-]+\b", sc)
    seen=set()
    for w in words:
        if w in STOP or w in seen: continue
        seen.add(w)
        # skip color/material adjectives common in scenes: check if lowercase form used elsewhere
        if w.lower() in STOP: continue
        if w not in txt:
            issues.append((b,ch,'EN NAME?',w))
for i in issues: print(i)
print('total',len(issues))
