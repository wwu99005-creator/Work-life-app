#!/bin/bash
# 拉取 UP 主 取景框看世界 (UID 40427625) 全部投稿
# API: api.bilibili.com/x/space/arc/search
set -u
MID=40427625
OUTDIR="$HOME/workspace/bilibili-pages"
RAW="$HOME/workspace/bilibili-videos-raw.json"
mkdir -p "$OUTDIR"

UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

# 先取第 1 页，拿到总数
curl -s -A "$UA" -H "Referer: https://space.bilibili.com/${MID}/" \
  "https://api.bilibili.com/x/space/arc/search?mid=${MID}&ps=50&pn=1&order=pubdate&tid=0&jsonp=jsonp" \
  -o "$OUTDIR/p1.json"

python3 - "$OUTDIR/p1.json" <<'PYEOF'
import json, sys
d = json.load(open(sys.argv[1]))
print("code:", d.get("code"), "message:", d.get("message"))
page = d.get("data", {}).get("page", {})
print("count:", page.get("count"), "pn:", page.get("pn"), "ps:", page.get("ps"))
print("vlist_len:", len(d.get("data", {}).get("list", {}).get("vlist", [])))
PYEOF

COUNT=$(python3 -c "import json;print(json.load(open('$OUTDIR/p1.json')).get('data',{}).get('page',{}).get('count',0))")
CODE=$(python3 -c "import json;print(json.load(open('$OUTDIR/p1.json')).get('code'))")
if [ "$CODE" != "0" ]; then
  echo "ABORT: first page code=$CODE (may be rate-limited/blocked)"
  exit 1
fi

TOTAL_PAGES=$(( (COUNT + 49) / 50 ))
echo "total videos=$COUNT total_pages=$TOTAL_PAGES"

for ((pn=2; pn<=TOTAL_PAGES; pn++)); do
  curl -s -A "$UA" -H "Referer: https://space.bilibili.com/${MID}/" \
    "https://api.bilibili.com/x/space/arc/search?mid=${MID}&ps=50&pn=${pn}&order=pubdate&tid=0&jsonp=jsonp" \
    -o "$OUTDIR/p${pn}.json"
  VL=$(python3 -c "import json;d=json.load(open('$OUTDIR/p${pn}.json'));print(len(d.get('data',{}).get('list',{}).get('vlist',[])))")
  echo "page $pn: vlist=$VL"
  if [ "$VL" = "0" ]; then echo "empty page, stop"; break; fi
  sleep 1
done

# 合并所有页的 vlist 到一个 raw JSON
python3 - "$OUTDIR" "$RAW" <<'PYEOF'
import json, glob, os, sys
outdir, raw = sys.argv[1], sys.argv[2]
all_v = []
total = None
for f in sorted(glob.glob(os.path.join(outdir, "p*.json")), key=lambda p: int(p.split("/p")[-1].split(".")[0])):
    d = json.load(open(f))
    if d.get("code") != 0:
        continue
    pg = d.get("data", {}).get("page", {})
    if total is None:
        total = pg.get("count")
    all_v.extend(d.get("data", {}).get("list", {}).get("vlist", []))
# 去重（按 bvid）
seen, uniq = set(), []
for v in all_v:
    b = v.get("bvid")
    if b and b not in seen:
        seen.add(b)
        uniq.append(v)
json.dump({"mid": 40427625, "total_reported": total, "collected": len(uniq), "videos": uniq},
          open(raw, "w"), ensure_ascii=False, indent=1)
print("merged:", len(uniq), "unique videos; reported total:", total)
PYEOF
