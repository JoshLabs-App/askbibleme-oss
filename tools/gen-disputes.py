#!/usr/bin/env python3
"""事项 242：生成 data/disputes.json（分歧标记，仅管理员可见）与 docs/theology-disputes.md（分歧清单）。
改标记只改本文件，再运行：python3 tools/gen-disputes.py。讲古稿条目来自 /tmp/disp/story.json 的盘点，已人工删改后内嵌在 STORY。"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

T = lambda id, name, views, scripture, note="": dict(id=id, name=name, views=views, scripture=scripture, note=note)
TOPICS = [
 T("baptism","洗礼：对象与方式",
   ["信者洗礼派（浸信、五旬节等）：只给自己表明信主的人施洗，多用浸水。",
    "婴儿洗礼派（天主教、东正教、信义宗、改革宗、圣公会等）：信徒的儿女也受洗，类比旧约割礼，方式可点水、浇水或浸水。",
    "点水与浸水：「巴普提索」原文有浸入的意思，也用于洗濯；经文没有写明水量，各派据使徒行传、罗马书6章各取所重。"],
   ["马太福音 28:19","使徒行传 2:38-39","使徒行传 16:15","使徒行传 8:38-39","罗马书 6:3-4","歌罗西书 2:11-12","彼得前书 3:21"]),
 T("supper","圣餐的意义",
   ["天主教：饼和杯在祝圣后实质变成基督的身体与血（变质说）。",
    "路德宗：基督的身体血与饼杯「同在、同在其中」。",
    "改革宗：基督借圣灵属灵地同在，信的人领受。",
    "纪念说（浸信、福音派多数）：饼和杯是纪念与宣告，不改变本质。"],
   ["马太福音 26:26-28","约翰福音 6:53-56","哥林多前书 10:16","哥林多前书 11:23-26"]),
 T("election","拣选与自由意志",
   ["加尔文派：神在创世以前无条件拣选，人蒙恩召必不抗拒。",
    "阿米念派：神照预知拣选信的人，人可以回应也可以拒绝恩典。",
    "路德宗、东正教、天主教各有折中说法，都承认人的责任与神的主权，但取舍的位置不同。"],
   ["以弗所书 1:4-5","罗马书 8:29-30","罗马书 9:11-18","约翰福音 6:44","提摩太前书 2:4","彼得后书 3:9"]),
 T("security","救恩可否丧失",
   ["圣徒永蒙保守（加尔文派）：真得救的人不会失落，离弃的人本来就不是真信。",
    "可能离弃（阿米念派、天主教、东正教）：人可以自己背弃信仰而失去救恩。",
    "有的福音派主张「一次得救永远得救」，不要求持续的信心与悔改，这点连加尔文派内部也有争议。"],
   ["约翰福音 10:28-29","罗马书 8:38-39","希伯来书 6:4-6","希伯来书 10:26-27","彼得后书 1:10"]),
 T("millennium","末世论：千禧年",
   ["前千禧年派：基督再来后在地上掌权一千年。",
    "后千禧年派：福音使世界渐渐变好，之后基督再来。",
    "无千禧年派：一千年是象征，指基督升天到再来之间的教会时代。"],
   ["启示录 20:1-6","以赛亚书 11:6-9","哥林多前书 15:23-26"]),
 T("rapture","末世论：被提的时间",
   ["灾前被提：教会在大灾难之前被接去。",
    "灾中被提 / 灾后被提：教会经过大灾难，在基督再来时被提。",
    "多数历史教会不分「被提」与「再来」两个阶段，认为是同一次的事。"],
   ["帖撒罗尼迦前书 4:15-17","马太福音 24:29-31","帖撒罗尼迦后书 2:1-3"]),
 T("gifts","圣灵恩赐：方言与神迹是否延续",
   ["延续派（灵恩派、五旬节派）：方言、医治、神迹今天仍在，且应当追求。",
    "停止派（部分改革宗、独立教会）：这些是使徒时代为印证启示的记号，使徒去世后逐渐停止。",
    "中间派（开放但谨慎）：神今天仍能行神迹，但要用圣经查验，不以方言为得救或属灵的标准。"],
   ["哥林多前书 12:7-11","哥林多前书 13:8","哥林多前书 14:1-5","马可福音 16:17-18","使徒行传 2:4"]),
 T("creation","创造的年代与方式",
   ["年轻地球派：创世记一章是六个二十四小时的日，宇宙约数千年。",
    "老地球派：「日」指长的时期或阶段，与地质年代并存。",
    "有神的演化说、框架说：创世记一章重在谁造、为何造，不是科学时间表。"],
   ["创世记 1:1-2:3","出埃及记 20:11","诗篇 90:4","彼得后书 3:8"]),
 T("governance","教会治理",
   ["主教制（天主教、东正教、圣公会）：主教有使徒传承的权柄。",
    "长老制（长老宗、改革宗）：由选出的长老共同治理。",
    "会众制（浸信会、公理会等）：地方教会自治，由会众决定。"],
   ["使徒行传 14:23","使徒行传 20:17-28","提多书 1:5-7","提摩太前书 3:1-13","腓立比书 1:1"]),
 T("women","女性牧职",
   ["互补派：长老、牧者的职分留给合格的男性，女性在其他事奉上同样重要。",
    "平等派：圣经时代的女性也有领导、教导、先知的事奉，今天可以按立女牧师。",
    "天主教与东正教不按立女性为司祭，圣公会、卫理公会、信义宗多数已按立。"],
   ["提摩太前书 2:11-14","哥林多前书 11:2-16","哥林多前书 14:33-35","罗马书 16:1","罗马书 16:7","加拉太书 3:28"]),
 T("justification","称义：新教、天主教、东正教",
   ["新教：称义是神一次的法庭宣告，唯独因信，行为是果子。",
    "天主教：称义包括使人成义，借圣礼与爱心行为而成长，信与行为相连。",
    "东正教：重在「成圣神化」，不用法庭式的称义框架，救恩是与神联合的过程。",
    "三方都承认人不能靠自己的功德得救，差别在称义是宣告还是过程。"],
   ["罗马书 3:28","罗马书 5:1","雅各书 2:24","以弗所书 2:8-9"]),
 T("pope","教宗与彼得",
   ["天主教：彼得是第一任教宗，教宗是彼得的继承者，有首位与不能错的权柄。",
    "东正教：彼得是使徒中的首位，但罗马主教只是「同等者中的首位」，没有凌驾权柄。",
    "新教：磐石指彼得的认信或基督自己，没有使徒继承的教宗职分。"],
   ["马太福音 16:16-19","约翰福音 21:15-17","以弗所书 2:20","哥林多前书 3:11"]),
 T("mary-saints","马利亚、圣徒与圣像",
   ["天主教、东正教：马利亚是神之母、可代求，圣徒与圣像可敬拜或敬礼（不同于崇拜神）；天主教另信终身童贞、无原罪。",
    "新教：马利亚是蒙大恩的人，圣经没有教导向她或圣徒祷告，圣像易成偶像。",
    "耶稣的「弟兄」：天主教东正教多解为堂兄弟或约瑟前妻之子，新教多解为马利亚之后所生。",
    "「圣徒」一词：新教指全体信徒；天主教东正教也指已被教会册封的圣人。"],
   ["路加福音 1:28-48","马太福音 13:55-56","约翰福音 19:26-27","出埃及记 20:4-5","提摩太前书 2:5"]),
]

# 标记：surface 取值 doctrine / word / ctx / info / figure / ui / story（story 只出清单，不在页面上显示）
M = lambda surface, key, topics, loc, excerpt, note="": dict(surface=surface, key=key, topics=topics, loc=loc, excerpt=excerpt, note=note)
MARKS = [
 # 神学辨正页
 M("doctrine","note",["gifts","millennium"],"lib/bible/book-guide/doctrine.ts DOCTRINE_NOTE（页首「六个问题，五种说法」下的小注）","各宗派对灵恩、末世论等细节看法不同，这里只收各宗派基本一致的部分。","本站已承认这两项有分歧，需定：是否要写明本站取哪种说法。"),
 M("doctrine","charismatic",["gifts"],"lib/bible/book-guide/doctrine.ts OTHER_DEVIATIONS「灵恩过度」整块","把感觉、异象放在圣经之上。（把灵恩列为偏差）","延续派不认同把灵恩列入偏差；该块只批评把感觉放在圣经之上，需定措辞是否保留。"),
 M("doctrine","legalism",["security"],"lib/bible/book-guide/doctrine.ts STANCE_DEVIATIONS「律法主义」的 wrong 句","信，再加行为才得救，或才保得住；","「才保得住」把「信徒须靠行为保守救恩」判为错，阿米念派/天主教不同意，与「救恩可否丧失」相连。"),
 # 词条
 M("word","o-baptism",["baptism"],"data/word-notes/words.json id=o-baptism「洗礼」（modern 栏：浸池、自浸、可反复）","耶路撒冷出土许多凿岩抹灰阶梯浸池，可见洁净礼盛行，自浸、可反复","谈约翰洗礼的形式，涉及点水/浸水的取向。"),
 M("word","t-millennium",["millennium"],"data/word-notes/words.json id=t-millennium「一千年」","教会有前千禧年、后千禧年、无千禧年等几种理解…这里不下结论。","已写明分歧、不下结论；列出让 JOSHUA 确认可否保持。"),
 M("word","o-justify",["justification"],"data/word-notes/words.json id=o-justify「称义」","保罗用语，常解作神法庭式宣告为义；亦有宗派解作使人成义，各说不一。","已承认分歧；列出确认。"),
 M("word","p-saints",["mary-saints"],"data/word-notes/words.json id=p-saints「圣徒」","圣徒，原文是「被分别为圣的人」，不是死后封的圣人。","后半句是新教取向，天主教东正教有册封圣人传统。"),
 M("word","o-tongues",["gifts"],"data/word-notes/words.json id=o-tongues「方言」","徒2:4…指在场人能懂的语言；林前14章方言须翻出才造就教会。两处同类与否学界有争议。","已写明有争议；「指在场人能懂的语言」是一方说法。"),
 M("word","f-lordssupper",["supper"],"data/word-notes/words.json id=f-lordssupper「主的晚餐」","主的晚餐是纪念主的饼和杯","「纪念」取纪念说，天主教路德宗改革宗另有说法。"),
 M("word","p-elders-church",["governance"],"data/word-notes/words.json id=p-elders-church「长老（教会）」","徒20:17称长老，20:28称监督，通常推断二者相近。","长老与监督是否同一职分，是主教制与长老制的分歧点。"),
 M("word","p-overseer",["governance"],"data/word-notes/words.json id=p-overseer「监督」","和「长老」所指相近（徒20:17、28；多1:5、7）。","同上，主教制不同意监督=长老。"),
 M("word","o-anoint-sick",["gifts"],"data/word-notes/words.json id=o-anoint-sick「用油抹病人」","用油抹病人，是药用，还是礼仪，学者有不同看法。","天主教有病人傅油圣礼，灵恩派视为医治神迹，新教多数视为祷告的配合。"),
 # 读经页背景条（章前）
 M("ctx","1CO:12",["gifts"],"data/chapter-context/chapters/1CO.txt 第12章","第十二至十四章连着谈聚会中的恩赐。说方言在这几章特别突出；通说当时有人高看方言。","「通说当时有人高看方言」是对方言现象的评价，延续派与停止派看法不同。"),
 M("ctx","1CO:14",["gifts"],"data/chapter-context/chapters/1CO.txt 第14章","第十四章…仍谈聚会里的方言与先知讲道。通说当时发言缺少次序…","同上。"),
 M("ctx","REV:21",["millennium"],"data/chapter-context/chapters/REV.txt 第21章","上接第二十章（千禧年与白色大宝座审判）","直接把第20章叫作「千禧年」，无千禧年派不以为这是字面一千年。"),
 # 读经页其它神学说明：偶像对照卡
 M("ui","idol-note",["mary-saints"],"lib/read/read-idol-compare.ts IDOL_COMPARE_NOTE（读经页偶像对照卡的小注）","天主教东正教对圣像圣人看法不同，本卡按新教写。","已写明本卡取新教立场。"),
 # 人物页神学区
 M("figure","peter",["pope"],"data/figure-theology.json 彼得 peter-martyrdom-rome（人物页「教会普遍认为……」）","教会传统普遍认为：彼得晚年在罗马殉道。","彼得在罗马是天主教主张教宗首位的根据；该句只说殉道，已声明经文没有记载。"),
 # 资讯版（读经页「讲解版」，data/bible/info-edition-v1-published.json；整章标一次）
 M("info","GEN:1",["creation"],"info-edition-v1-published.json GEN:1","六日创造，如同一首庄严的诗篇","把六日说成「诗篇」，偏向框架说。"),
 M("info","PSA:104",["creation"],"info-edition-v1-published.json PSA:104","将创世记的六日创造浓缩为一首敬拜诗","同上，措辞取向。"),
 M("info","GEN:6",["baptism"],"info-edition-v1-published.json GEN:6","方舟的水预表审判，也预表洗礼中的死亡与复活","洗礼的预表说法，信者洗礼派与婴儿洗礼派皆承认，但对方式意义看法不同。"),
 M("info","GEN:7",["baptism"],"info-edition-v1-published.json GEN:7","彼得将洪水与洗礼相连","同上。"),
 M("info","GEN:8",["baptism"],"info-edition-v1-published.json GEN:8","新约将洪水与洗礼","同上。"),
 M("info","GEN:9",["baptism"],"info-edition-v1-published.json GEN:9","洪水与洗礼相连","同上。"),
 M("info","NUM:10",["baptism"],"info-edition-v1-published.json NUM:10","保罗将云彩与过红海视为洗礼的预表","预表式解经，圣经（林前10:2）明说，但对洗礼意义的引申有分歧。"),
 M("info","1PE:3",["baptism"],"info-edition-v1-published.json 1PE:3","彼得将挪亚方舟与基督徒的洗礼联系起来","彼前3:21 在各派洗礼观中解法不同。"),
 M("info","ROM:6",["baptism"],"info-edition-v1-published.json ROM:6","保罗用洗礼的画面","浸水派常据此说明浸入；他派不依此。"),
 M("info","COL:2",["baptism"],"info-edition-v1-published.json COL:2","割礼与洗礼的象征","割礼与洗礼的对应是婴儿洗礼的主要依据。"),
 M("info","COL:3",["baptism"],"info-edition-v1-published.json COL:3","借着洗礼归入死（引罗6:4-5）","同上。"),
 M("info","EPH:2",["baptism"],"info-edition-v1-published.json EPH:2","藉着洗礼归入死（引罗6:4）","同上。"),
 M("info","HEB:6",["baptism","security"],"info-edition-v1-published.json HEB:6","各样洗礼、按手之礼…","「各样洗礼」指什么有分歧；本章还涉及救恩可否丧失。"),
 M("info","1JN:5",["baptism"],"info-edition-v1-published.json 1JN:5","圣灵内住、洗礼、十字架事件共同见证","「水」指洗礼还是耶稣受洗有分歧。"),
 M("info","GEN:14",["supper"],"info-edition-v1-published.json GEN:14","这个画面后来成为圣餐的预表","饼和酒预表圣餐是传统解经，各派对圣餐意义不同。"),
 M("info","MAT:26",["supper"],"info-edition-v1-published.json MAT:26","他设立了圣餐","圣餐的意义。"),
 M("info","LUK:22",["supper"],"info-edition-v1-published.json LUK:22","设立圣餐","同上。"),
 M("info","LUK:24",["supper"],"info-edition-v1-published.json LUK:24","在最后晚餐中以此设立圣餐，如今在复活后以此显明自己","以以马忤斯擘饼为圣餐，天主教东正教常如此解，新教不一。"),
 M("info","1CO:11",["supper"],"info-edition-v1-published.json 1CO:11","初期教会的圣餐通常与「爱宴」一同举行","圣餐形态与意义。"),
 M("info","GEN:40",["election"],"info-edition-v1-published.json GEN:40","指向神在基督里的预定旨意","预定的涵义有分歧。"),
 M("info","EPH:1",["election"],"info-edition-v1-published.json EPH:1","拣选、预定、救赎、印记、基业","拣选预定的基础（无条件还是预知）有分歧。"),
 M("info","1TH:1",["election"],"info-edition-v1-published.json 1TH:1","神在基督里预定得救的恩典","同上。"),
 M("info","JER:18",["election"],"info-edition-v1-published.json JER:18","不是机械式地执行预定计划，而是根据人的悔改或顽梗…回应","取阿米念派的互动式写法，加尔文派不同意。"),
 M("info","PSA:139",["election"],"info-edition-v1-published.json PSA:139","不应普遍化为对每一个生命的预定与拣选","取一方说法。"),
 M("info","ISA:11",["millennium"],"info-edition-v1-published.json ISA:11","神在千禧年国度中要实现的和平","直接按前千禧年写，无千禧年派以为是新天新地的象征。"),
 M("info","REV:20",["millennium"],"info-edition-v1-published.json REV:20","有的认为…千禧年前派；…无千禧年派；…千禧年后派","已并列三种看法，列出让 JOSHUA 确认是否保留。"),
 M("info","DAN:9",["millennium"],"info-edition-v1-published.json DAN:9","七十个七的异象，指向最终的赎罪与永义","七十个七的末世解法分歧很大。"),
 M("info","1TH:4",["rapture"],"info-edition-v1-published.json 1TH:4","活人被提，不是被提本身，而是与主永远在一起","被提时间在写法上被淡化，仍属末世论。"),
 M("info","1CO:15",["rapture"],"info-edition-v1-published.json 1CO:15","主再来时死人复活、活人被提","同上。"),
 M("info","1CO:12",["gifts"],"info-edition-v1-published.json 1CO:12","属灵恩赐…过度追求方言","对方言的评价。"),
 M("info","1CO:13",["gifts"],"info-edition-v1-published.json 1CO:13","方言、先知讲道…若没有爱，都只是噪音","同上。"),
 M("info","1CO:14",["gifts"],"info-edition-v1-published.json 1CO:14","有人过度追求说方言的恩赐","同上。"),
 M("info","PSA:68",["gifts"],"info-edition-v1-published.json PSA:68","基督的升天与赐下属灵恩赐","恩赐的范围有分歧。"),
]

# 讲古稿：只列清单，不改稿。文件在 audio/jianggu/solo/草稿/<章>.txt（不进 git）。每条为「章 - 话题 - 句子」
STORY = [
 ("MAT28","baptism","奉父、子、圣灵的名，给他们施洗。"),
 ("ACT2","baptism","受洗、擘饼（五旬节后第一批信徒）"),
 ("ACT2","gifts","众人说起别国的话（方言）"),
 ("ACT8","baptism","两个人同下水里去，腓利就给他施洗。（浸水的取向）"),
 ("ACT10","baptism","谁能禁止用水给他们施洗呢？"),
 ("ACT10","gifts","外邦人也领受圣灵、说方言"),
 ("ACT18","baptism","他单晓得约翰的洗礼。"),
 ("ACT19","baptism","约翰的洗礼与奉主耶稣的名受洗"),
 ("ACT19","gifts","说方言、作先知讲道"),
 ("ROM6","baptism","借着洗礼归入死（浸水、洗礼意义）"),
 ("1CO1","baptism","没有给他们一个人施洗…（奉谁的名受洗）"),
 ("1CO10","baptism","在云里、海里都受了洗归了摩西"),
 ("1CO12","baptism","我们都从一位圣灵受洗（圣灵的洗）"),
 ("1CO15","baptism","为死人受洗（15:29）"),
 ("COL2","baptism","在他里面受的割礼与洗礼（11-15）"),
 ("HEB6","baptism","各样洗礼、按手之礼"),
 ("HEB6","security","若是离弃道理，就不能叫他们从新懊悔"),
 ("1PE3","baptism","这水所表明的洗礼，现在借着耶稣基督复活也拯救你们"),
 ("GAL3","baptism","凡受洗归入基督的，都是披戴基督了"),
 ("MAT26","supper","设立圣餐：这是我的身体"),
 ("MRK14","supper","设立圣餐：这是我的身体"),
 ("LUK22","supper","设立圣餐"),
 ("LUK24","supper","擘饼（28–35 节，以马忤斯）"),
 ("ACT2","supper","擘饼（教会聚会）"),
 ("ACT20","supper","七日的第一日，大家聚会擘饼"),
 ("1CO11","supper","聚会的时候算不得吃主的晚餐"),
 ("1CO12","gifts","行异能、作先知、辨别诸灵、说方言、翻方言"),
 ("1CO13","gifts","方言、天使的话语"),
 ("1CO14","gifts","方言与先知讲道，轮流、翻出来"),
 ("1CO14","women","妇女在会中要闭口（14:34-35）"),
 ("JAS5","gifts","用油抹病人，为他祷告"),
 ("1CO2","election","神在万世以前预定使我们得荣耀"),
 ("EPH1","election","创立世界以前，父在基督里拣选了我们…预定我们得儿子的名分"),
 ("ROM8","election","谁能控告神所拣选的人呢"),
 ("ROM9","election","只因要显明神拣选人的旨意，不在乎人的行为"),
 ("ROM11","election","神的拣选（11 章）"),
 ("1PE1","election","同蒙拣选的教会问你们安"),
 ("1PE2","election","这样绊跌也是预定的，历来说法不一，咱们不强解"),
 ("1TH1","election","知道他们是蒙拣选的"),
 ("1TH5","election","神不是预定我们受刑，乃是预定我们得救"),
 ("2TH2","election","他从起初拣选了你们"),
 ("2PE1","election","使所蒙的恩召和拣选坚定不移，行这几样就永不失脚"),
 ("2PE1","security","行这几样就永不失脚"),
 ("HEB5","security","成了永远得救的根源"),
 ("JHN10","security","他们永不灭亡，谁也不能从我手里把他们夺去"),
 ("JHN6","election","没有人能到我这里来，除非父吸引他；我所拣选的是你们十二个"),
 ("1TH4","rapture","必和他们一同被提到云里，在空中与主相遇"),
 ("REV20","millennium","一千年（20 章整章）"),
 ("DAN9","millennium","七十个七"),
 ("GEN1","creation","六日的次序（第一日到第六日）"),
 ("GEN2","creation","人是第六日造的"),
 ("1TI2","women","我不许女人讲道，也不许她辖管男人"),
 ("1TI3","governance","监督的资格（1-7）"),
 ("TIT1","governance","在各城设立长老"),
 ("ACT14","governance","二人在各教会里选立了长老"),
 ("ROM16","women","女执事非比、百基拉与亚居拉、使徒中有名望的犹尼亚"),
 ("1CO11","women","女人的头蒙（11:2-16）"),
 ("MAT16","pope","你是彼得，我要把我的教会建造在这磐石上；天国的钥匙"),
 ("JHN21","pope","你喂养我的羊"),
 ("MAT13","mary-saints","耶稣的弟兄雅各、约西、西门、犹大"),
 ("MRK6","mary-saints","耶稣的弟兄雅各、约西、犹大、西门"),
 ("JHN7","mary-saints","连他的弟兄说他也不信他"),
 ("ACT1","mary-saints","马利亚与耶稣的弟兄同在楼上"),
 ("JHN19","mary-saints","母亲，看，你的儿子（托付马利亚）"),
 ("LUK1","mary-saints","马利亚蒙大恩、马利亚的尊主颂"),
 ("ROM3","justification","人称义是因信，不在乎遵行律法（经文明说，不标；此处仅备查）"),
 ("JAS2","justification","人称义是因行为，不是单因着信"),
]
# 说明：ROM3 一条只备查，下面不收进 MARKS；统一过滤
STORY = [s for s in STORY if s[0] != "ROM3"]

# 已查无分歧、未标的位置（供清单「查过未标」一节）
CHECKED_CLEAN = [
 "data/chapter-context/intros/（66 卷全书导读）：作者、背景、主旨都只述经文与通说，未见分歧句。「因信称义」（加、罗）属共同承认，不标。",
 "data/chapter-context/chapters/（1131 章前背景）：除上列 3 处外，其余只述时代地点，未见立场句。创1章只写「经文不记年代」，未取年轻/老地球一方，不标。",
 "lib/bible/book-guide/origins.ts 等「圣经的来历」及五经、福音书、先知书、书信、箴言导读：未见次经、圣礼、末世等立场句。",
 "data/figure-theology.json 的其余 13 条（童贞女生子、基督神人二性、死而复活、先知为圣灵所说、词典说明）：属共同承认或词典转述，不标。",
 "神学辨正页的「基督是谁」「十字架与复活」「普救论」「亚流」「诺斯底」「伯拉纠」「新时代」：经文明说或信经共同承认，不标。",
]

def main():
    out = dict(
        note="事项 242：有分歧处的标记。仅管理员可见；由 tools/gen-disputes.py 生成，勿手改。surface=story 的只出清单，不显示。",
        topics=TOPICS,
        marks=[dict(id=f"{m['surface']}:{m['key']}", **m) for m in MARKS],
    )
    # 页面只需要 surface/key/topics/excerpt/note；story 不进数据文件
    with open(os.path.join(ROOT, "data", "disputes.json"), "w", encoding="utf8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1); f.write("\n")
    # 清单
    name = {t["id"]: t["name"] for t in TOPICS}
    L = ["# 分歧清单（事项 242）", "",
         "JOSHUA 指示：内容里「有分歧」的地方，暂时标红，只对管理员显示，由你逐处看过后定本站取哪种说法。本文件按话题列出所有被标处；页面上管理员能看到红色「分歧」小标，点开可看话题与各家说法。",
         "", "怎么定：每条后面有「你定」一栏，写上本站取哪种、或「保持并列」「删掉这句」等；定完后再让我改内容、去掉标记。",
         "", "经文明说、信经共同承认的不标：三位一体、基督神人二性、童贞女生子、死而复活、因信称义。",
         "", "生成方式：`python3 tools/gen-disputes.py`（同时写 `data/disputes.json`）。标记总数：页面 %d 处，讲古稿 %d 处（讲古稿只出清单，不改稿、不动音频队列）。" % (len(MARKS), len(STORY)),
         ""]
    for t in TOPICS:
        L += [f"## {t['name']}", "", "各家看法：", ""]
        L += [f"- {v}" for v in t["views"]]
        L += ["", "依据经文：" + "；".join(t["scripture"]), ""]
        L += ["### 页面上被标处", "", "| 位置 | 原句 | 为什么标 | 你定 |", "|---|---|---|---|"]
        n = 0
        for m in MARKS:
            if t["id"] in m["topics"]:
                n += 1
                L.append("| %s | %s | %s | |" % (m["loc"].replace("|", "/"), m["excerpt"].replace("|", "/"), (m["note"] or "").replace("|", "/")))
        if n == 0: L.append("| （页面上无） | | | |")
        L += ["", "### 讲古稿里涉及的句子（稿在 audio/jianggu/solo/草稿/，只列清单）", ""]
        ss = [s for s in STORY if s[1] == t["id"]]
        if ss:
            L += ["| 稿 | 句子 / 位置 | 你定 |", "|---|---|---|"]
            for ch, _, txt in ss: L.append(f"| {ch} | {txt.replace('|','/')} | |")
        else:
            L.append("（无）")
        L.append("")
    L += ["## 查过、没标的位置", ""] + [f"- {c}" for c in CHECKED_CLEAN]
    L += ["", "## 说明与限制", "",
          "- 讲古稿的清单来自关键词盘点（洗礼、擘饼、方言、拣选预定、千禧、被提等）后人工删改，不保证一字不漏；稿有改动时需重新盘点。",
          "- 资讯版（读经页「讲解版」）是 1189 章 AI 生成，这里只列关键词命中且带立场的章，漏标可能有。",
          "- 管理员标记数据放在单独的数据文件，只在管理员登录后才下载；普通用户的页面、HTML、脚本里都不含标记文字。"]
    with open(os.path.join(ROOT, "docs", "theology-disputes.md"), "w", encoding="utf8") as f:
        f.write("\n".join(L) + "\n")
    print("marks", len(MARKS), "story", len(STORY))
main()
