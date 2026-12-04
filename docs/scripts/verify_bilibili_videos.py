#!/usr/bin/env python3
"""从搜索页提取 BV，逐个调 view 接口核对作者，只保留取景框看世界(mid=40427625)的视频，合并进 raw JSON。"""
import json, os, re, time, urllib.parse, urllib.request, uuid

MID = 40427625
RAW = os.path.expanduser("~/workspace/bilibili-videos-raw.json")
PAGES = ["/tmp/search2.html", "/tmp/search_p2.html", "/tmp/search_p3.html",
         "/tmp/search_p4.html", "/tmp/search_p5.html", "/tmp/search_p6.html"]
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

def view(bvid):
    buvid = str(uuid.uuid4()).upper()
    url = f"https://api.bilibili.com/x/web-interface/view?bvid={bvid}"
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Referer": f"https://www.bilibili.com/video/{bvid}",
        "Accept": "application/json, text/plain, */*",
        "Cookie": f"buvid3={buvid}; buvid4=00000000-0000-0000-0000-000000000000",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())

def main():
    # 1. 提取 BV（按出现顺序去重）
    bvs = []
    seen = set()
    for path in PAGES:
        html = open(path, encoding="utf-8", errors="replace").read()
        for m in re.finditer(r'//www\.bilibili\.com/zh-Hans/video/(BV[0-9A-Za-z]{10})/', html):
            b = m.group(1)
            if b not in seen:
                seen.add(b)
                bvs.append(b)
    print("candidate BVs from search pages:", len(bvs))

    # 2. 已有的 API 视频 + 上轮已排除的非本人视频
    raw = json.load(open(RAW))
    have = {v["bvid"]: v for v in raw.get("videos", [])}
    skip_known = set(raw.get("search_skipped_bvs", []))
    print("already have from arc API:", len(have), "| already skipped (not his):", len(skip_known))

    verified, skipped, failed = [], [], []
    for i, b in enumerate(bvs):
        if b in have or b in skip_known:
            continue
        d = None
        for attempt in range(2):
            try:
                d = view(b)
                break
            except Exception as e:
                print(f"  {b}: attempt {attempt} err {e}")
                time.sleep(5)
        if not d or d.get("code") != 0:
            failed.append(b)
            print(f"  [{i+1}/{len(bvs)}] {b}: view failed code={d.get('code') if d else None}")
            time.sleep(2)
            continue
        data = d["data"]
        owner = data.get("owner", {})
        if owner.get("mid") != MID:
            skipped.append((b, data.get("title", "")[:30], owner.get("name")))
            print(f"  [{i+1}/{len(bvs)}] {b}: NOT his (owner={owner.get('name')})")
            time.sleep(2)
            continue
        v = {
            "bvid": b,
            "aid": data.get("aid"),
            "title": data.get("title"),
            "created": data.get("pubdate"),
            "length": data.get("duration") and f"{data['duration']//60:02d}:{data['duration']%60:02d}",
            "play": (data.get("stat") or {}).get("view"),
            "description": (data.get("desc") or "")[:200],
            "pic": data.get("pic"),
            "typeid": data.get("tid"),
            "source": "search+view-verified",
        }
        verified.append(v)
        print(f"  [{i+1}/{len(bvs)}] {b}: OK {v['title'][:40]}")
        time.sleep(2)

    # 3. 合并保存
    for v in verified:
        have[v["bvid"]] = v
    all_v = sorted(have.values(), key=lambda x: x.get("created", 0), reverse=True)
    raw["videos"] = all_v
    raw["collected"] = len(all_v)
    raw["search_verified"] = len(verified)
    raw["search_skipped_not_his"] = len(skip_known) + len(skipped)
    raw["search_skipped_bvs"] = sorted(skip_known | {b for b, _, _ in skipped})
    raw["search_failed"] = failed
    json.dump(raw, open(RAW, "w"), ensure_ascii=False, indent=1)
    print(f"DONE verified_new={len(verified)} skipped_not_his={len(skipped)} failed={len(failed)} total_now={len(all_v)}")
    for b, t, o in skipped[:20]:
        print("  skipped:", b, t, "owner:", o)

if __name__ == "__main__":
    main()
