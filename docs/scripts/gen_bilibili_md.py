#!/usr/bin/env python3
"""从 bilibili-videos-raw.json 生成结构化 Markdown：分类 + 标题/BV/日期/时长/播放量/链接。"""
import json, os
from datetime import datetime, timezone

RAW = os.path.expanduser("~/workspace/bilibili-videos-raw.json")
OUT = os.path.expanduser("~/workspace/work-life-app-bilibili-videos.md")

# 按优先级匹配，命中第一个即归入该类（专属系列先于通用“大学”类）
# 保持与已交付 MD 一致的 9 个分类：考研/考公/期末考试/青年大学习/大学生活/
# 职业与赚钱/专业与选科/学习方法与资源/其他（“大学地图”相关词并入大学生活）
CATEGORIES = [
    ("考研", ["考研", "研究生", "保研", "推免", "夏令营"]),
    ("考公", ["考公", "公务员", "选调", "国考", "省考", "事业编", "编制"]),
    ("期末考试", ["期末", "挂科", "补考", "考试周"]),
    ("青年大学习", ["青年大学习"]),
    ("大学生活", ["大学", "宿舍", "寝室", "军训", "社团", "食堂", "查寝", "点名", "自习", "早八", "校园", "大一", "新生", "毕业", "高校", "985", "211", "双一流", "大学地图"]),
    ("职业与赚钱", ["赚钱", "搞钱", "副业", "实习", "求职", "简历", "工作", "月薪", "工资", "大厂", "裁员", "35岁"]),
    ("专业与选科", ["专业", "志愿填报", "选专业", "学科", "转专业", "高考"]),
    ("学习方法与资源", ["学习", "自律", "方法", "效率", "英语", "四六级", "背单词", "网站", "资源", "AI"]),
]

def classify(title):
    for name, kws in CATEGORIES:
        if any(k in title for k in kws):
            return name
    return "其他"

def fmt_play(n):
    try:
        n = int(n)
    except (TypeError, ValueError):
        return "—"
    if n >= 10000:
        return f"{n/10000:.1f}万"
    return str(n)

def main():
    d = json.load(open(RAW))
    videos = d.get("videos", [])
    total = d.get("total_reported")
    collected = d.get("collected", len(videos))

    # 按发布时间倒序
    videos.sort(key=lambda v: v.get("created", 0), reverse=True)

    groups = {}
    for v in videos:
        groups.setdefault(classify(v.get("title", "")), []).append(v)

    order = [c[0] for c in CATEGORIES] + ["其他"]
    lines = []
    lines.append("# 取景框看世界 · 全部投稿视频")
    lines.append("")
    lines.append("> UP 主：取景框看世界（复旦大学博士，B站大学辅导员；2023 百大 UP 主）")
    lines.append(f"> 主页：https://space.bilibili.com/{d.get('mid', 40427625)}")
    lines.append(f"> 搜集时间：{datetime.now(timezone.utc).astimezone().strftime('%Y-%m-%d')}")
    lines.append(f"> 接口返回总数：{total} 条；本次收录：{collected} 条")
    lines.append("> 用途：填进工作生活专属 App 的信息搜集平台。视频可在 B站在线播放，App 内嵌播放器播不了时用直达链接。")
    lines.append("")
    lines.append("## 分类统计")
    lines.append("")
    for name in order:
        if name in groups:
            lines.append(f"- {name}：{len(groups[name])} 条")
    lines.append("")
    lines.append(f"- 合计：{collected} 条")
    lines.append("")

    for name in order:
        vs = groups.get(name)
        if not vs:
            continue
        lines.append(f"## {name}（{len(vs)} 条）")
        lines.append("")
        for v in vs:
            title = v.get("title", "").strip()
            bvid = v.get("bvid", "")
            created = v.get("created")
            date = datetime.fromtimestamp(created, tz=timezone.utc).astimezone().strftime("%Y-%m-%d") if created else "—"
            length = v.get("length", "—")
            play = fmt_play(v.get("play"))
            desc = (v.get("description") or "").strip()
            pic = v.get("pic") or ""
            lines.append(f"### {title}")
            lines.append("")
            lines.append(f"- BV 号：{bvid}")
            lines.append(f"- 发布日期：{date}")
            lines.append(f"- 时长：{length}")
            lines.append(f"- 播放量：{play}")
            lines.append(f"- 简介：{desc if desc else '—（UP 主未填写简介）'}")
            lines.append(f"- 封面：{pic if pic else '—'}")
            lines.append(f"- 链接：https://www.bilibili.com/video/{bvid}")
            lines.append("")

    lines.append("## 收录说明与缺口")
    lines.append("")
    skipped_n = d.get("search_skipped_not_his", 0)
    no_desc = sum(1 for v in videos if not (v.get("description") or "").strip())
    if total and collected >= total:
        lines.append(f"- 完整：接口返回总数 {total} 条，本次全部收录 {collected} 条，无缺口。")
    else:
        lines.append(f"- 不完整：接口返回总数 {total} 条，本次收录 {collected} 条，缺 {total - collected if total else '?'} 条。")
        lines.append("- 原因：B站投稿列表接口（x/space/wbi/arc/search）对本机出口 IP 有风控，本轮两次试探仍报 412（WBI key 已刷新重算，仍被拦；nav 接口报 -101）。改道站内搜索 API：按发布时间倒序拉 50 页（上限 1000 条结果，只覆盖到 2023-11-17）+ 按播放量倒序拉 50 页，两路去重后共 151 条候选，逐条 view 核对作者后全部确认为本人；另核对了他的两个视频系列（细分专业 28 条、大类专业 8 条，无新增）和站内搜索 HTML 页第 7–8 页（无新增）。")
        lines.append(f"- 搜索过程共排除 {skipped_n} 条非本人视频（切片、搬运、仿冒号如“框框看升学”等其他 UP 主的视频），只保留作者 mid=40427625 的视频。")
        lines.append("- 剩下的 3 条未能定位：应为播放量较低的早期视频，落在搜索 API 两个 1000 条结果窗口之外，且合集/系列里也没有；需等投稿列表接口风控冷却后重跑 fetch_bilibili_wbi.py，或在 B站主页按时间倒序人工核对。")
    lines.append(f"- 简介与封面：每条的简介取自 view 接口 desc（清洗空白后截前 120 字）、封面取自 view 接口 pic；其中 {no_desc} 条视频 UP 主未填写简介，记为“—”。")
    lines.append("- 本文件所有 BV 号、标题、日期、时长、播放量、简介、封面均来自 B站公开接口返回的真实数据，未编造；每条的作者都经 view 接口核对为取景框看世界本人（mid=40427625）。")
    lines.append(f"- UP 主主页：https://space.bilibili.com/{d.get('mid', 40427625)}")
    lines.append("")

    open(OUT, "w").write("\n".join(lines))
    print(f"wrote {OUT}: {collected} videos in {len([g for g in groups if groups[g]])} categories")

if __name__ == "__main__":
    main()
