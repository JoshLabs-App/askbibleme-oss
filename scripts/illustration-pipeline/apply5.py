# -*- coding: utf-8 -*-
import json, io

FILES = ["rows_a.json","rows_b.json","rows_c.json","rows_d.json","rows_e.json"]

NEW = {
("1PE",4): {"scene": "In the evening street of the city, a band of neighbours carouse at an open doorway among wine jars and clay lamps, and one man gestures mockingly across the way at a small company of plain-cloaked believers who keep apart and silent, their faces lit by a brazier of burning coals against the wall while the rest of the household stays indoors out of the rain."},
("1TI",1): {"scene": "In a lamplit room at Ephesus, the young Timothy in a brown wool tunic stands holding an unrolled scroll while older men in plain robes argue across a low table covered with long written genealogies and inscribed tablets; a lamp flickers among stacked scrolls, their hands gesture sharply over the endless lists of names, and outside the shutter the evening street of the port town passes in dim lamplight."},
("1TI",2): {"scene": "In a lamplit assembly room, several men in plain brown wool tunics stand with arms lifted and open palms, praying without dispute, while women in long modest veils sit or stand quietly nearby with scrolls open on their laps; a clay lamp lights the low benches, and through the shutter the roofs of the city spread under a dusk sky."},
("1TI",3): {"scene": "In the hall of the church, candidates for oversight and service stand in a row before the seated teacher in a brown wool robe; a grey-bearded man with his wife and orderly children at his side waits first, a veiled woman candidate and a young man stand behind him, and a scribe marks names on a tablet beside a single lamp."},
("1TI",4): {"scene": "In a quiet room, a circle of grey-bearded elders in plain undyed wool robes lay their hands on the shoulders of a young man in a brown wool tunic who kneels with his head bowed; a prophecy scroll lies open on a low bench beside a lamp, and beyond the shutter the roofs of the town glow in the late afternoon."},
("HAG",1): {"scene": "On the bare slope in Judah above the ruined temple, a prophet in a rough undyed wool robe stands facing a governor and a high priest in white linen with a blue ephod; behind them the deserted stone walls of the temple stand empty, while nearby fine plastered houses with decorated ceiling beams stand complete, and men carry fresh cedar and cypress beams down the hillside."},
("HAG",2): {"scene": "On the rebuilt foundation of the temple in Judah, the prophet in a rough undyed cloak gestures toward the men at work as the governor and the high priest in white linen stand firm beside him; masons haul blocks up the slope, and at the foot of the platform the old weathered stones of former days lie half-buried in dust and rubble."},
("JOB",5): {"scene": "A grey-bearded friend stands before the seated sufferer and lifts one arm toward the open sky, where dark rain clouds break and a shower falls on the wide fields beyond; the man sits wrapped in a torn cloak, and behind them shepherds lead flocks through the wet grass while the empty tents stand low in the rain."},
("JOB",7): {"scene": "At night the sufferer lies on his sleeping mat in a low tent, thin as a stick, turning from side to side and unable to sleep, his eyes open in the dark; a strange pale glow slides across the tent wall and vanishes, and outside the camp the goats shelter against the cold while his servants sit by the fire and the firelight does not reach his mat."},
("JOB",8): {"scene": "Bildad the Shuhite stands pointing at dry reeds and withered stalks growing out of cracked, barren ground; beside him a house leans on failing walls, its doorway empty and a spider's web strung across the frame, and beyond them the three friends sit apart while the man in the ash heap watches them in silence."},
("JOB",10): {"scene": "The man sits in the dust and holds out his own thin arms and open hands, turning them slowly and studying the skin stretched over bone; behind him his collapsed tent and toppled vessels litter the yard, and a single narrow shaft of light falls across his upturned face while he speaks toward the sky and no one else is near to hear him."},
("JOB",11): {"scene": "Zophar the Naamathite rises and spreads his arms wide at the horizon of the plain, the sea stretching to the right and the mountains to the left; the sufferer remains seated below, small against the vast distance, and a hawk turns slowly overhead in the high, cloudless sky and the whole plain lies utterly quiet beneath them, without a living soul upon it."},
("JOB",12): {"scene": "Job, seated at the ash heap outside his ruined camp, turns to his three friends and then to the living creatures around him, a wild donkey grazing on the slope, sheep on the ridge, a hawk on a rock and fish in the river below, as the wide plain stretches away under a clear sky and distant tents stand scattered on the horizon."},
("JOB",13): {"scene": "The man rises to his feet before his three seated friends and raises one hand to make his case, his voice steady in the open camp; the three friends in plain cloaks look up at him, one half-rising, and behind them the flocks drift across the grazing land while the tent flaps in the wind and a servant leads the sheep past the camp."},
("JOB",14): {"scene": "In a field at the edge of the camp, a felled tree lies on the earth with its root ball torn from the soil, and from the stump fresh green shoots and slender branches push up through the dry ground; the sufferer, in a tattered cloak, stands a little off, watching as a shepherd's boy nudges the soil around the new shoots with his foot."},
("JOB",17): {"scene": "A ragged crowd of men from the village gathers in the dusty lane, one spitting toward the seated sufferer and another laughing with his hand to his mouth; the man, thin and grey, sits with dim unfocused eyes, his body scarcely there, while a few of them turn away and spit as they leave and his body is like a shadow among the stones."},
("JOB",22): {"scene": "At the edge of a rocky stream the sufferer kneels and upcasts his treasure, gold rings, chased ornaments and fine vessels, which clatter into the shallows and sink among the stones; his servant stands watching with a puzzled face, and far off the tent of the ruined camp stands open to the sky and beyond the camp the desert road runs on."},
("JOB",25): {"scene": "Under a wide night sky, a full moon and a thick scatter of stars hang above the plain, and a broad band of cold light pours from the north, turning the pale ground silver; tiny below it, Bildad gestures upward while the sufferer sits among the ashes, his head tilted to the heavens and the cold air raises dust around their feet."},
("JOB",30): {"scene": "In the dusty lane outside the ash heap, thin ragged men jeer at the sufferer, one spitting at his face, another loosening his rein as if he were a donkey; the man sits grey and skeletal with his robe soiled and his bones aching, and the crowd claps and jeers, treating his suffering as a song and the sheepfold stands empty behind him."},
("JOB",34): {"scene": "In the assembly before the tent, Elihu stands speaking with one arm lifted; at the edge of the camp a man in heavy official robes is dragged from a high seat and set aside, another plainly clad man stepping forward into his place, while the poor man's cry of complaint rises from the crowd and the sheep and goats crowd the edge of the camp."},
("JOS",16): {"scene": "On the border road of Ephraim below the hills of Gezer, a Canaanite driver in a plain tunic guides his team of oxen along the field edge; nearby the Canaanite of Gezer, who was never driven out, bends to the hoe in the fields of his Ephraimite masters, working as a bondservant among them, and the sea lies beyond the field where boundary stones mark the line."},
("JOS",17): {"scene": "In the camp before the priest Eleazar and Joshua and the chiefs of Israel, five unmarried women of the house of Zelophehad stand together in plain mantles, asking that their father's portion be given to them; the elders look on while their uncles, the men of the family, stand among the chiefs, and the words of Moses are read aloud in the open air."},
("JOS",22): {"scene": "On the bank of the Jordan the two and a half tribes have raised a great stone altar, tall and plain, and stand about it with their flocks; on the opposite shore the armed host of Israel gathers, spears and bows bristling, and the priest with the armed chiefs comes forward to demand an explanation from the builders of the altar."},
("JOS",23): {"scene": "In the camp the aged Joshua, leaning on a staff, sits before the elders, chiefs and judges of Israel, gathered in a wide circle of grey beards and plain cloaks; behind him on the ridge the unentered hills remain, and beyond them the wide sea lies shining under a hard noon sun, and he speaks of the remaining nations."},
("MRK",7): {"scene": "In a low house by the Sea of Galilee Jesus in a plain brown wool robe takes a deaf man's hand and leads him apart from the crowd, then touches his ear with a finger and spits and wets his tongue; the man's ears open and he speaks clearly, while in another corner a Greek woman of the Syro-Phoenician nation kneels low before Jesus with her child behind her, pleading for the spirit to leave her daughter."},
}

CHK = {
("1CH",17): "神不许他建殿；应许他后裔建殿；大卫在耶和华面前祷告",
("JOB",7):  "他夜不能眠反来覆去；梦与异象惊吓他；宁肯噎死",
("JOB",10): "他回忆神如抟泥造他；如军兵更换攻击；求停手宽容",
("JOB",13): "他斥三友为编谎的无用医生；甘冒死辩明我有义",
("JOB",17): "他成民中笑谈被吐唾沫；眼因忧愁昏花；正直人必惊奇",
("JOB",22): "以利法捏造他罪状；劝他将珍宝丢在尘土溪河石头间",
("JOB",30): "下贱人戏笑他吐唾沫；神把我扔在淤泥中；琴变悲音",
}

rows = []
for p in FILES:
    rows += json.load(open(p, encoding="utf-8"))

changed = 0
for r in rows:
    k = (r["book"], r["chapter"])
    if k in NEW:
        r["scene"] = NEW[k]["scene"]; changed += 1
    if k in CHK:
        r["chk"] = CHK[k]; changed += 1

# validate
bad = []
for r in rows:
    w = len(r["scene"].split())
    t = len(r["title"]); c = len(r["chk"])
    if not (60 <= w <= 70): bad.append(("word", r["book"], r["chapter"], w))
    if t > 10: bad.append(("title", r["book"], r["chapter"], t))
    if not (20 <= c <= 30): bad.append(("chk", r["book"], r["chapter"], c))
print("length violations:", bad)

# write back (drop HEB entirely from rows_e)
for p in FILES:
    rs = json.load(open(p, encoding="utf-8"))
    rs2 = [r for r in rs if r["book"] != "HEB"]
    if len(rs2) != len(rs):
        print("dropped HEB from", p, len(rs)-len(rs2))
    json.dump(rs2, open(p,"w",encoding="utf-8"), ensure_ascii=False, indent=1)
print("edits applied:", changed)
