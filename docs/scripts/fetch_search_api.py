#!/usr/bin/env python3
"""站内搜索 API（order=pubdate，按发布时间倒序）分页枚举
“取景框看世界”的视频候选。断点续跑：已存页直接读盘。
只做拉取，不做 view 核对（核对在 verify 步骤）。
"""
import json, os, time, urllib.parse, urllib.request, uuid

OUTDIR = os.path.expanduser("~/workspace/bilibili-pages")
os.makedirs(OUTDIR, exist_ok=True)
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
# 他最早一条视频 2022-10-02；整页都早于此时即可停
STOP_BEFORE = 1664582400  # 2022-10-01 00:00 UTC

def get(url):
    buvid = str(uuid.uuid4()).upper()
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Referer": "https://search.bilibili.com/video?keyword=%E5%8F%96%E6%99%AF%E6%A1%86%E7%9C%8B%E4%B8%96%E7%95%8C",
        "Accept": "application/json, text/plain, */*",
        "Cookie": f"buvid3={buvid}; buvid4=00000000-0000-0000-0000-000000000000",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())

def main():
    kw = urllib.parse.quote("取景框看世界")
    pn = 1
    total_candidates = []
    while pn <= 50:
        path = os.path.join(OUTDIR, f"search_api_p{pn}.json")
        if os.path.exists(path):
            d = json.load(open(path))
            print(f"page {pn}: loaded from disk")
        else:
            url = (f"https://api.bilibili.com/x/web-interface/search/type"
                   f"?keyword={kw}&search_type=video&page={pn}&order=pubdate")
            try:
                d = get(url)
            except Exception as e:
                print(f"page {pn}: ERR {e}, wait 30s retry once")
                time.sleep(30)
                try:
                    d = get(url)
                except Exception as e2:
                    print(f"page {pn}: retry ERR {e2}, STOP")
                    break
            if d.get("code") != 0:
                print(f"page {pn}: code={d.get('code')} msg={d.get('message')}, STOP")
                break
            with open(path, "w") as f:
                json.dump(d, f, ensure_ascii=False)
            print(f"page {pn}: saved, code=0")
            time.sleep(10)
        results = (d.get("data") or {}).get("result") or []
        if not results:
            print(f"page {pn}: empty, STOP")
            break
        mine = [r for r in results if r.get("author") == "取景框看世界"]
        total_candidates.extend(r["bvid"] for r in mine)
        newest = max(r.get("pubdate", 0) for r in results)
        oldest = min(r.get("pubdate", 0) for r in results)
        print(f"page {pn}: {len(results)} results, {len(mine)} by him, "
              f"date range {time.strftime('%Y-%m-%d', time.gmtime(oldest))}..{time.strftime('%Y-%m-%d', time.gmtime(newest))}")
        if oldest < STOP_BEFORE:
            print(f"page {pn}: whole page older than his first video, STOP")
            break
        pn += 1
    seen, uniq = set(), []
    for b in total_candidates:
        if b not in seen:
            seen.add(b)
            uniq.append(b)
    json.dump(uniq, open(os.path.join(OUTDIR, "search_api_candidates.json"), "w"), ensure_ascii=False, indent=1)
    print(f"DONE candidate BVs (author exact match): {len(uniq)}")

if __name__ == "__main__":
    main()
