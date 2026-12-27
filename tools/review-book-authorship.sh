#!/bin/bash
# 独立复核一卷：新开 claude 会话，只给它这一卷的对照表行，不给我的推理。用法：review-book-authorship.sh GEN [输出目录]
# 并行：printf '%s\n' GEN EXO ... | xargs -P 5 -n1 bash tools/review-book-authorship.sh
B=$1; OUT=${2:-/tmp/ba-review}; mkdir -p "$OUT"
cd "$(dirname "$0")/.."
ROW=$(node -e 'const j=require("./data/book-authorship.json");const b=j.books[process.argv[1]];console.log(JSON.stringify({id:process.argv[1],...b},null,1))' "$B") || exit 1
PROMPT="你是圣经研究的独立复核员，从没见过这份表的作者。下面是「作者与背景对照表」里一卷书的一行（JSON）。其中 ev 里每条证据的 text 已由程序核对为和合本原文。
kind 含义：signed=书内署名/自述作者，或耶稣、使徒明说作者；titled=卷首题名归于某人；anon=书上正文没有署名。short 是读经页上给读者看的作者句，line 是表里的完整写法，date、to 同。这是第二轮复核：第一轮的意见已按采纳处理过，请只指出仍然站不住的地方（引错章节、断言超出经文、事实错误），不必重提措辞偏好。
项目规矩：圣经自己、耶稣、使徒有明确证据的结论，才可以用肯定句直接陈述；书上没有署名的卷（kind=anon），只许照实写「书上没有署名」，再写圣经怎样提到它，不硬点名字；kind=self 是书里自署或卷首题名。不许写「教会普遍认为/一般认为/传统认为」这类模糊句来给作者。
项目主人已定的前提：旧约头五卷（创、出、利、民、申）按一个整体算摩西所写，依据是耶稣与使徒都把这五卷叫作「摩西的律法/摩西的书」（路24:44；约5:46—47；徒15:21 等），并且耶稣把创世记的话也算在摩西的诫命里（可10:3—6）；对这五卷，只核对引用是否准确、有没有说过头，不必再争该前提。
请逐条严格核对，只凭经文和你对圣经的知识，不要迁就：
1 line（作者句）每个断言：引用的章节是否真的支持？有没有超出证据的断言（例如把推论当成圣经明说）？括号里的章节号是否准确？kind 是否定得对？
2 date（成书时间/背景句）和 to（写给谁）同样核对；经文没有明说的不能写成确定。
3 如有错、过强、引错章节、遗漏更有力的证据，指出。
只输出一个 JSON，不要别的话：{\"id\":\"..\",\"verdict\":\"通过\"或\"需改\",\"issues\":[\"..\"],\"fix\":{\"line\":\"改后的作者句，没问题就空串\",\"date\":\"..\",\"to\":\"..\"},\"extra_ev\":[\"可补的更强证据，如 约 5:46\"]}
这一行：
$ROW"
printf "%s" "$PROMPT" | nice -n 10 claude -p --model sonnet --disallowedTools "Bash,Edit,Write,Read,WebFetch,WebSearch" > "$OUT/$B.json" 2> "$OUT/$B.err"
