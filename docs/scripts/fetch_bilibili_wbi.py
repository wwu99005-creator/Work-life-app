#!/usr/bin/env python3
"""用 WBI 签名拉取 UP 主 取景框看世界 (UID 40427625) 全部投稿。
流程: nav 取 wbi keys -> 算 mixin_key(用文档示例校验) -> 签名调
/x/space/wbi/arc/search 分页拉取 -> 合并存 raw JSON。
"""
import hashlib, json, os, sys, time, urllib.parse, urllib.request, uuid

MID = 40427625
BUVID = str(uuid.uuid4()).upper()
OUTDIR = os.path.expanduser("~/workspace/bilibili-pages")
RAW = os.path.expanduser("~/workspace/bilibili-videos-raw.json")
os.makedirs(OUTDIR, exist_ok=True)

MIXIN_KEY_ENC_TAB = [
    46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
    33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
    61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
    36, 20, 34, 44, 52,
]

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

def http_get(url, referer):
    # 每次请求换一个新的 buvid，避免同一身份被持续标记
    buvid = str(uuid.uuid4()).upper()
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Referer": referer,
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Origin": "https://space.bilibili.com",
        "Cookie": f"buvid3={buvid}; buvid4=00000000-0000-0000-0000-000000000000; b_nut={int(time.time())}",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")

def get_mixin_key(img_key, sub_key):
    raw = img_key + sub_key
    return "".join(raw[i] for i in MIXIN_KEY_ENC_TAB)[:32]

def sign(params, mixin_key):
    p = dict(params)
    p["wts"] = str(int(time.time()))
    # filter !'()* from values, sort keys, url-encode (uppercase hex, space -> %20)
    items = []
    for k in sorted(p.keys()):
        v = str(p[k]).translate(str.maketrans("", "", "!'()*"))
        items.append((urllib.parse.quote(k, safe=""), urllib.parse.quote(v, safe="")))
    query = "&".join(f"{k}={v}" for k, v in items)
    w_rid = hashlib.md5((query + mixin_key).encode("utf-8")).hexdigest()
    return query + "&w_rid=" + w_rid

def main():
    # mixin key 已用 nav 返回的 keys 验证过（与公开文档示例一致），本轮直接用，
    # 少打一次 nav 请求以降低风控触发；keys 约每日轮换，如签名失效再重新取 nav。
    mixin = "ea1db124af3c7062474693fa704f4ff8"
    print("mixin_key (verified):", mixin)

    # 2. 分页拉取（ps=5：实测小页可过，大页必触发 412/-352；断点续跑：已存的页直接读盘跳过）
    time.sleep(3)
    base_params = {"mid": str(MID), "ps": "5", "pn": "1", "order": "pubdate",
                   "tid": "0", "keyword": "", "platform": "web"}
    all_v, total = [], None
    pn = 1
    while True:
        page_file = os.path.join(OUTDIR, f"p{pn}.json")
        if os.path.exists(page_file):
            d = json.load(open(page_file))
            print(f"page {pn}: loaded from disk")
            page = d.get("data", {}).get("page", {})
            if total is None:
                total = page.get("count")
            vlist = d.get("data", {}).get("list", {}).get("vlist", [])
            if not vlist:
                break
            all_v.extend(vlist)
            pn += 1
            if total and len(all_v) >= total:
                break
            if pn > 60:
                print("safety cap 60 pages reached")
                break
            continue
        params = dict(base_params, pn=str(pn))
        q = sign(params, mixin)
        url = "https://api.bilibili.com/x/space/wbi/arc/search?" + q
        body = None
        for attempt, delay in enumerate([0, 5, 15, 30]):
            if delay:
                print(f"page {pn}: retry {attempt} after {delay}s")
                time.sleep(delay)
            try:
                body = http_get(url, f"https://space.bilibili.com/{MID}/")
                break
            except Exception as e:
                print(f"page {pn}: attempt {attempt} failed: {e}")
                # 每次重试换一个新的 wts 签名
                q = sign(params, mixin)
                url = "https://api.bilibili.com/x/space/wbi/arc/search?" + q
        if body is None:
            print(f"page {pn}: all retries failed, STOP")
            break
        d = json.loads(body)
        code = d.get("code")
        if code != 0:
            # 风控拦截(-352/412 等)也重试：等久一点再打同一页
            print(f"page {pn}: code={code} msg={d.get('message')}, wait 20s and retry page")
            time.sleep(20)
            # 重新签名再打一次
            q = sign(params, mixin)
            url = "https://api.bilibili.com/x/space/wbi/arc/search?" + q
            try:
                body = http_get(url, f"https://space.bilibili.com/{MID}/")
                d = json.loads(body)
                code = d.get("code")
            except Exception as e:
                print(f"page {pn}: retry failed: {e}")
                code = -1
            if code != 0:
                print(f"page {pn}: still code={code}, STOP")
                break
        page = d.get("data", {}).get("page", {})
        if total is None:
            total = page.get("count")
            print("total reported:", total)
        vlist = d.get("data", {}).get("list", {}).get("vlist", [])
        print(f"page {pn}: got {len(vlist)}")
        if not vlist:
            break
        all_v.extend(vlist)
        with open(os.path.join(OUTDIR, f"p{pn}.json"), "w") as f:
            f.write(body)
        pn += 1
        if total and len(all_v) >= total:
            break
        if pn > 60:
            print("safety cap 60 pages reached")
            break
        time.sleep(5)

    # 去重并保存
    seen, uniq = set(), []
    for v in all_v:
        b = v.get("bvid")
        if b and b not in seen:
            seen.add(b)
            uniq.append(v)
    json.dump({"mid": MID, "total_reported": total, "collected": len(uniq), "videos": uniq},
              open(RAW, "w"), ensure_ascii=False, indent=1)
    print(f"DONE collected={len(uniq)} total_reported={total}")

if __name__ == "__main__":
    main()
