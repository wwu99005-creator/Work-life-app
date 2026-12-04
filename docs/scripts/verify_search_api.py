#!/usr/bin/env python3
"""核对搜索 API 候选 + 补简介/封面。
1. 从 bilibili-pages/search_api_p*.json 提取作者精确为“取景框看世界”的 BV。
2. 逐条调 view 接口核对 owner.mid==40427625，只保留本人的，写入 raw JSON。
3. 给全部视频补简介（desc 清洗后截前 120 字）和封面 pic（view 接口）。
   已有简介的只做清洗截断，不重复调接口；缺简介的调 view 补。
断点续跑：raw JSON 即检查点，重复跑只处理未处理的。
"""
import json, glob, os, re, time, urllib.request, uuid

MID = 40427625
RAW = os.path.expanduser("~/workspace/bilibili-videos-raw.json")
PAGES = os.path.expanduser("~/workspace/bilibili-pages")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
LOG = "/tmp/verify_search_api.log"

def log(*a):
    msg = " ".join(str(x) for x in a)
    print(msg, flush=True)
    with open(LOG, "a") as f:
        f.write(msg + "\n")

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

def clean_desc(s, n=120):
    if not s:
        return ""
    s = re.sub(r"\s+", " ", s).strip()
    return s[:n]

def main():
    # 1. 候选 BV：搜索页里作者精确匹配（pubdate 页 + click 页）
    page_files = sorted(
        glob.glob(os.path.join(PAGES, "search_api_p*.json")) +
        glob.glob(os.path.join(PAGES, "click_p*.json")),
        key=lambda p: (0 if "search_api" in p else 1,
                       int(re.search(r"_p(\d+)\.json", p).group(1))))
    cands, seen = [], set()
    for path in page_files:
        d = json.load(open(path))
        for r in (d.get("data") or {}).get("result") or []:
            if r.get("author") == "取景框看世界" and r.get("bvid") not in seen:
                seen.add(r["bvid"])
                cands.append(r["bvid"])
    log("candidates from search API pages:", len(cands))

    raw = json.load(open(RAW))
    have = {v["bvid"]: v for v in raw.get("videos", [])}
    skip_known = set(raw.get("search_skipped_bvs", []))
    log("already have:", len(have), "| already skipped:", len(skip_known))

    # 2. 核对新候选
    verified, skipped, failed = [], [], []
    todo = [b for b in cands if b not in have and b not in skip_known]
    log("to verify:", len(todo))
    for i, b in enumerate(todo):
        d = None
        for attempt in range(2):
            try:
                d = view(b)
                break
            except Exception as e:
                log(f"  {b}: attempt {attempt} err {e}")
                time.sleep(5)
        if not d or d.get("code") != 0:
            failed.append(b)
            log(f"  [{i+1}/{len(todo)}] {b}: view failed code={d.get('code') if d else None}")
            time.sleep(3)
            continue
        data = d["data"]
        owner = data.get("owner", {})
        if owner.get("mid") != MID:
            skipped.append((b, (data.get("title") or "")[:30], owner.get("name")))
            log(f"  [{i+1}/{len(todo)}] {b}: NOT his (owner={owner.get('name')})")
            time.sleep(2)
            continue
        v = {
            "bvid": b,
            "aid": data.get("aid"),
            "title": data.get("title"),
            "created": data.get("pubdate"),
            "length": data.get("duration") and f"{data['duration']//60:02d}:{data['duration']%60:02d}",
            "play": (data.get("stat") or {}).get("view"),
            "description": clean_desc(data.get("desc") or ""),
            "pic": data.get("pic"),
            "typeid": data.get("tid"),
            "source": "search-api+view-verified",
        }
        verified.append(v)
        have[b] = v
        log(f"  [{i+1}/{len(todo)}] {b}: OK {v['title'][:40]}")
        time.sleep(2)

    # 3. 给已有视频补简介/封面：缺简介的调 view；已有的清洗截断到 120 字
    need_desc = [v for v in have.values() if not clean_desc(v.get("description") or "")]
    log("existing videos missing desc:", len(need_desc))
    for i, v in enumerate(need_desc):
        b = v["bvid"]
        d = None
        for attempt in range(2):
            try:
                d = view(b)
                break
            except Exception as e:
                log(f"  desc {b}: attempt {attempt} err {e}")
                time.sleep(5)
        if d and d.get("code") == 0:
            data = d["data"]
            v["description"] = clean_desc(data.get("desc") or "")
            if not v.get("pic"):
                v["pic"] = data.get("pic")
            log(f"  desc [{i+1}/{len(need_desc)}] {b}: filled {len(v['description'])} chars")
        else:
            log(f"  desc [{i+1}/{len(need_desc)}] {b}: view failed")
        time.sleep(2)
    # 统一清洗已有简介到 120 字
    for v in have.values():
        v["description"] = clean_desc(v.get("description") or "")

    all_v = sorted(have.values(), key=lambda x: x.get("created", 0), reverse=True)
    raw["videos"] = all_v
    raw["collected"] = len(all_v)
    raw["search_api_verified"] = raw.get("search_api_verified", 0) + len(verified)
    raw["search_skipped_not_his"] = len(skip_known) + len(skipped)
    raw["search_skipped_bvs"] = sorted(skip_known | {b for b, _, _ in skipped})
    raw["search_api_failed"] = failed
    json.dump(raw, open(RAW, "w"), ensure_ascii=False, indent=1)
    log(f"DONE verified_new={len(verified)} skipped_not_his={len(skipped)} failed={len(failed)} "
        f"desc_filled={len(need_desc)} total_now={len(all_v)}")

if __name__ == "__main__":
    main()
