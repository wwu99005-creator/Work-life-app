      "use strict";
      /* ================= 数据层（Phase 0） ================= */
      var KEY = "worklife.app.v1";
      function checkStorage(){
        try{
          var k = "__worklife_test__";
          localStorage.setItem(k, "1");
          var ok = localStorage.getItem(k) === "1";
          localStorage.removeItem(k);
          return ok;
        }catch(e){ return false; }
      }
      var STORAGE_OK = checkStorage();
      function blankData(){
        return {
          todos: [], memos: [], workouts: [], templates: [], meals: [], calLogs: [], focusLogs: [], moodLogs: [], games: [],
          notes: [], infos: [], resources: [], moods: {},
          news: [], sleeps: [], focusBreaks: [],
          qaChat: [], qaAvatar: 0,
          habits: [], todoGroups: [], photos: [],
          settings: { theme: "sky", hideGuide: false, lastBackupAt: 0, mode: "auto", focusGoals: { termHours: 0, dayMin: 0, weekMin: 0 }, noiseType: "off", noiseVol: 50, habitsSeeded: false, calGoal: 2000 }
        };
      }
      function loadData(){
        if(!STORAGE_OK) return blankData();
        try{
          var raw = localStorage.getItem(KEY);
          if(!raw) return blankData();
          var d = JSON.parse(raw);
          var b = blankData();
          for(var k in b){ if(d[k] !== undefined) b[k] = d[k]; }
          if(!b.settings) b.settings = { theme: "sky", hideGuide: false, lastBackupAt: 0 };
          if(b.settings.lastBackupAt == null) b.settings.lastBackupAt = 0;
          return b;
        }catch(e){ return blankData(); }
      }
      var DB = loadData();
      /* v36 保存回执：显示真实写入时间＋本地条目数，不再是写死的一句话 */
      function savedCount(){
        var n = 0;
        ["todos","memos","workouts","meals","calLogs","focusLogs","moodLogs","sleeps","games","notes","focusBreaks","habits","photos"].forEach(function(k){ n += liveList(k).length; });
        return n;
      }
      function savedAtText(){
        try{
          var v = localStorage.getItem("worklife.app.savedAt");
          if(!v) return "";
          var d = new Date(+v);
          return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
        }catch(e){ return ""; }
      }
      function setSaveStatus(state){
        var box = document.getElementById("saveStatus");
        if(!box) return;
        var txt = document.getElementById("saveStatusText");
        var retry = document.getElementById("saveRetry");
        box.classList.remove("saving", "error");
        if(state === "saving"){ box.classList.add("saving"); txt.textContent = "保存中…"; retry.hidden = true; }
        else if(state === "error"){ box.classList.add("error"); txt.textContent = "没存上，点一下重试"; retry.hidden = false; }
        else { var at = savedAtText(); txt.textContent = "已保存" + (at ? " " + at : " ✓") + " · 自己记的 " + savedCount() + " 条"; retry.hidden = true; }
      }
      function save(){
        setSaveStatus("saving");
        if(!STORAGE_OK){
          setSaveStatus("error");
          showStorageAlert();
          toast("当前浏览器无法保存数据，请到「数据与设置」导出备份");
          return;
        }
        try{ localStorage.setItem(KEY, JSON.stringify(DB)); try{ localStorage.setItem("worklife.app.savedAt", String(Date.now())); }catch(e){} setSaveStatus("saved"); }
        catch(e){
          STORAGE_OK = false;
          setSaveStatus("error");
          showStorageAlert();
          toast("保存失败：当前浏览器无法保存，请导出备份留存");
          if(current === "settings" || current === "mine") render();
        }
      }
      /* v36 强制刷新：注销 SW、清掉 wlapp-* 缓存、再重载，保证新版真正落地（横幅「刷新」按钮共用） */
      function hardRefresh(){
        function reload(){ try{ location.reload(); }catch(e){} }
        try{
          var p = Promise.resolve();
          if(navigator.serviceWorker && navigator.serviceWorker.getRegistrations){
            p = p.then(function(){ return navigator.serviceWorker.getRegistrations(); }).then(function(rs){ return Promise.all(rs.map(function(r){ return r.unregister().catch(function(){}); })); }).catch(function(){});
          }
          if(window.caches && caches.keys){
            p = p.then(function(){ return caches.keys(); }).then(function(ks){ return Promise.all(ks.filter(function(k){ return k.indexOf("wlapp-") === 0; }).map(function(k){ return caches.delete(k).catch(function(){}); })); }).catch(function(){});
          }
          p.then(function(){ setTimeout(reload, 50); });
          setTimeout(reload, 3000);
        }catch(e){ reload(); }
      }
      window.__hardRefresh = hardRefresh;
      /* ---------- 备份快照（独立存储键，避免快照套快照） ---------- */
      var SNAP_KEY = "worklife.app.snaps.v1";
      function loadSnaps(){
        try{
          var r = localStorage.getItem(SNAP_KEY);
          var a = r ? JSON.parse(r) : [];
          return Array.isArray(a) ? a : [];
        }catch(e){ return []; }
      }
      var SNAPS = loadSnaps();
      function saveSnaps(){
        try{ localStorage.setItem(SNAP_KEY, JSON.stringify(SNAPS)); }
        catch(e){
          var kept = SNAPS.filter(function(s){ return s.keep; });
          var rest = SNAPS.filter(function(s){ return !s.keep; }).slice(0, 10);
          SNAPS = kept.concat(rest).sort(function(a,b){ return b.at - a.at; });
          try{ localStorage.setItem(SNAP_KEY, JSON.stringify(SNAPS)); }catch(e2){}
        }
      }
      function makeSnapshot(label){
        if(!STORAGE_OK) return;
        SNAPS.unshift({ id: uid(), at: Date.now(), label: label || "", keep: false, data: JSON.parse(JSON.stringify(DB)) });
        var kept = [], rest = [];
        SNAPS.forEach(function(s){ (s.keep ? kept : rest).push(s); });
        SNAPS = kept.concat(rest.slice(0, 30));
        SNAPS.sort(function(a,b){ return b.at - a.at; });
        saveSnaps();
        DB.settings = DB.settings || { theme: "sky", hideGuide: false, lastBackupAt: 0 };
        DB.settings.lastBackupAt = Date.now();
      }
      function normalizeData(d){
        var b = blankData();
        if(d && typeof d === "object" && !Array.isArray(d)){
          for(var k in b){ if(d[k] !== undefined) b[k] = d[k]; }
          if(d.settings && typeof d.settings === "object") b.settings = d.settings;
        }
        if(!b.settings) b.settings = { theme: "sky", hideGuide: false, lastBackupAt: 0 };
        if(b.settings.lastBackupAt == null) b.settings.lastBackupAt = 0;
        return b;
      }
      /* ---------- 软删辅助 ---------- */
      function liveList(key){ return DB[key].filter(function(x){ return !x.deleted_at; }); }
      function findItem(key, id){
        var r = DB[key].filter(function(x){ return x.id === id; });
        return r.length ? r[0] : null;
      }
      function showStorageAlert(){
        var box = document.getElementById("storageAlert");
        if(!box) return;
        if(STORAGE_OK){ box.hidden = true; box.innerHTML = ""; return; }
        box.hidden = false;
        box.innerHTML = '<div class="storage-banner-inner" role="alert">' +
          '<strong>⚠ 当前浏览器无法保存数据</strong>' +
          '<p>这个浏览器打开本地文件时限制了本地存储，你现在填的内容<b>关掉页面后可能就没了</b>，不会自动留在这台设备上。请不要直接关页面——先去 <b>「数据与设置」→ 导出备份</b>，把数据存成文件；下次打开后用「导入备份恢复」把文件选回来。也可以换一个浏览器打开这个文件再试（手机上可用系统自带浏览器或 Chrome，电脑上双击文件用浏览器打开）。</p>' +
          '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn sm" data-storage-goto="settings">去导出备份</button></div>' +
          '</div>';
        var btn = box.querySelector("[data-storage-goto]");
        if(btn) btn.addEventListener("click", function(){ go("settings"); });
      }
      function offlineGuideListHTML(){
        return '<li><b>不用登录、不用联网：</b>打开就能用，不需要账号，也不需要网络。</li>' +
          '<li><b>数据只存在当前设备的浏览器里：</b>你在这台手机或这台电脑上填的内容，就保存在这台设备的浏览器中。</li>' +
          '<li><b>手机和电脑各存各的、不互通：</b>手机上记的不会自动跑到电脑上，两边是两份独立的数据。</li>' +
          '<li><b>记得定期导出备份：</b>去「数据与设置」点「导出备份」，把数据存成一个文件留好。</li>' +
          '<li><b>换设备或清了浏览器数据后：</b>在新设备打开本页，去「数据与设置」用「导入备份恢复」选回备份文件，数据就能回来。</li>' +
          '<li><b>下载后怎么打开：</b>手机在「文件管理 → Downloads / 下载」里点这个文件，选「用浏览器打开」；电脑上双击文件、用浏览器打开即可，之后可断网使用。</li>';
      }
      function storageStatusHTML(){
        if(STORAGE_OK){
          return '<div class="storage-status ok"><span class="ss-dot" aria-hidden="true"></span><div><div class="ss-title">本地存储：可用</div><div class="ss-desc">数据能正常保存在当前设备的浏览器里，刷新、关机重启都不会丢。仍建议定期导出备份，以防清理浏览器数据或换设备。</div></div></div>';
        }
        return '<div class="storage-status bad"><span class="ss-dot" aria-hidden="true"></span><div><div class="ss-title">本地存储：不可用</div><div class="ss-desc">当前浏览器限制了本地存储，现在填的内容关掉页面后可能丢失。请在本页停留期间完成填写，并及时点下方「导出备份」存成文件；下次用「导入备份恢复」选回该文件。也可以换一个浏览器打开本文件再试。</div></div></div>';
      }
      function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }

      /* ================= 工具 ================= */
      function esc(s){
        return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
          return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
        });
      }
      function pad(n){ return (n < 10 ? "0" : "") + n; }
      function dateStr(d){
        return d.getFullYear() + "-" + pad(d.getMonth()+1) + "-" + pad(d.getDate());
      }
      function todayStr(){ return dateStr(new Date()); }
      function parseD(s){ var p = s.split("-"); return new Date(+p[0], +p[1]-1, +p[2]); }
      function fmtDate(s){
        if(!s) return "";
        var d = parseD(s), t = new Date(); t.setHours(0,0,0,0);
        var diff = Math.round((d - t) / 86400000);
        if(diff === 0) return "今天";
        if(diff === 1) return "明天";
        if(diff === -1) return "昨天";
        return s.slice(5).replace("-", "月") + "日";
      }
      function daysLeft(s){
        if(!s) return null;
        var d = parseD(s), t = new Date(); t.setHours(0,0,0,0);
        return Math.round((d - t) / 86400000);
      }
      function weekRange(){
        var now = new Date(); now.setHours(0,0,0,0);
        var start = new Date(now); start.setDate(now.getDate() - ((now.getDay()+6)%7));
        var end = new Date(start); end.setDate(start.getDate()+6); end.setHours(23,59,59,999);
        return { start: start, end: end };
      }
      function inThisWeek(s){
        if(!s) return false;
        var d = parseD(s), w = weekRange();
        return d >= w.start && d <= w.end;
      }
      function fmtDur(min){
        min = Math.round(min || 0);
        if(min <= 0) return "0 分钟";
        if(min < 60) return min + " 分钟";
        var h = Math.floor(min/60), m = min % 60;
        return h + " 小时" + (m ? " " + m + " 分" : "");
      }
      function fmtTime(ts){
        var d = new Date(ts);
        return (d.getMonth()+1) + "月" + d.getDate() + "日 " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      }
      var WEEK_CN = ["日","一","二","三","四","五","六"];
      var PERIODS = ["上午","下午","晚上"];

      function toast(msg){
        var t = document.getElementById("toast");
        t.textContent = msg; t.classList.add("show");
        clearTimeout(t._h);
        t._h = setTimeout(function(){ t.classList.remove("show"); }, 2200);
      }

      /* ================= 弹窗 ================= */
      var overlay = document.getElementById("overlay");
      var modalBox = document.getElementById("modalBox");
      function closeModal(){ overlay.classList.remove("open"); document.documentElement.classList.remove("modal-open"); modalBox.classList.remove("solid"); modalBox.innerHTML = ""; }
      overlay.addEventListener("click", function(e){ if(e.target === overlay) closeModal(); });
      document.addEventListener("keydown", function(e){ if(e.key === "Escape") closeModal(); });

      /* 游戏图标预设：国内外各 6 个热门游戏（均有国服/国内可玩）；配色只收在这里，CSS 不散落色值 */
      var GAME_ICON_PRESETS = [
        { key:"wzry", name:"王者荣耀", initial:"王", bg:"#b8860b" },
        { key:"hpjy", name:"和平精英", initial:"和", bg:"#3f7d3a" },
        { key:"yuanshen", name:"原神", initial:"原", bg:"#3a7bd5" },
        { key:"danzai", name:"蛋仔派对", initial:"蛋", bg:"#d64f7e" },
        { key:"lolm", name:"英雄联盟手游", initial:"英", bg:"#1e5aa8" },
        { key:"dwrg", name:"第五人格", initial:"第", bg:"#5b4a8a" },
        { key:"mc", name:"我的世界", initial:"我", bg:"#5d8f3e" },
        { key:"codm", name:"使命召唤手游", initial:"使", bg:"#374151" },
        { key:"valorant", name:"无畏契约", initial:"无", bg:"#d93a42" },
        { key:"fcmobile", name:"FC足球世界", initial:"F", bg:"#1a7f4b" },
        { key:"ow", name:"守望先锋", initial:"守", bg:"#d96f16" },
        { key:"cr", name:"皇室战争", initial:"皇", bg:"#2f6fd0" }
      ];
      /* 游戏真图标已拆到 icons.js（懒加载） */
      var GAME_ICON_ALIASES = { "王者":"wzry", "吃鸡":"hpjy", "英雄联盟":"lolm", "LOL手游":"lolm", "Minecraft":"mc", "使命召唤":"codm", "瓦罗兰特":"valorant", "守望":"ow", "OW":"ow" };
      var GAME_CUSTOM_COLORS = ["#7c3aed","#2563eb","#0891b2","#16a34a","#d96f16","#db2777","#dc2626","#64748b"];
      function gamePresetByKey(key){
        for(var i = 0; i < GAME_ICON_PRESETS.length; i++){ if(GAME_ICON_PRESETS[i].key === key) return GAME_ICON_PRESETS[i]; }
        return null;
      }
      function gamePresetByName(name){
        if(!name) return null;
        for(var i = 0; i < GAME_ICON_PRESETS.length; i++){ if(GAME_ICON_PRESETS[i].name === name) return GAME_ICON_PRESETS[i]; }
        var k = GAME_ICON_ALIASES[name];
        return k ? gamePresetByKey(k) : null;
      }
      /* 解析一个游戏记录该用的图标：{initial, bg}。旧记录无 iconKey 时按名字自动对应，对不上用游戏模块色兜底 */

      /* ---- 图标懒加载（icons.js 只在打开游戏页 / 加游戏弹窗时加载） ---- */
      var __iconsPromise = null;
      function gameIconImgs(){ return (typeof GAME_ICON_IMGS !== "undefined") ? GAME_ICON_IMGS : {}; }
      function ensureIcons(){
        if(typeof GAME_ICON_IMGS !== "undefined") return Promise.resolve(true);
        if(__iconsPromise) return __iconsPromise;
        __iconsPromise = new Promise(function(res){
          var sc = document.createElement("script"); sc.src = "icons.js";
          sc.onload = function(){ res(true); }; sc.onerror = function(){ res(false); };
          document.head.appendChild(sc);
        });
        return __iconsPromise;
      }
      /* 图标到货后原地换上真图（不整页重渲染，不打断拖拽）：
         可选区与加游戏弹窗的图标都在 .gi-box 里（.gi-box img 限 40px，CSS 已约束）；
         没图时 .gi-box 里是首字文本，图标到了就把 img 放进 .gi-box 替换掉首字。
         游戏卡片拖动手柄与 Top 3 行用 gameIconHTML 输出的 .gic（没图时是 <span class="gic"> 首字块） */
      function paintGameIcons(){
        var IMGS = gameIconImgs();
        document.querySelectorAll(".game-pool-item[data-key] .gi-box, .gi-tile[data-gi-key] .gi-box").forEach(function(box){
          var tile = box.closest("[data-key], [data-gi-key]");
          var key = tile ? (tile.getAttribute("data-key") || tile.getAttribute("data-gi-key")) : "";
          if(key && IMGS[key] && !box.querySelector("img")) box.innerHTML = '<img src="' + IMGS[key] + '" alt="" />';
        });
        document.querySelectorAll(".game-drag-handle[data-id]").forEach(function(h){
          var id = h.getAttribute("data-id"), g = null;
          for(var i = 0; i < DB.games.length; i++){ if(DB.games[i].id === id){ g = DB.games[i]; break; } }
          if(!g) return;
          var ic = gameIcon(g);
          if(!ic.img) return;
          var el = h.querySelector(".gic");
          if(el && el.tagName !== "IMG") el.outerHTML = gameIconHTML(g, el.classList.contains("gic-sm"));
        });
        document.querySelectorAll(".wheel-seg-ic[data-key]").forEach(function(g){
          var key = g.getAttribute("data-key");
          if(key && IMGS[key] && !g.querySelector("image")){
            g.innerHTML = '<image href="' + IMGS[key] + '" x="-19" y="-19" width="38" height="38" clip-path="url(#wheelIcClip)" preserveAspectRatio="xMidYMid slice"/>';
          }
        });
        document.querySelectorAll("span.wheel-result-ic[data-key], span.wr-icon[data-key]").forEach(function(el){
          var key = el.getAttribute("data-key");
          if(key && IMGS[key]) el.outerHTML = '<img class="' + (el.className.indexOf("wr-icon") >= 0 ? "wr-icon" : "wheel-result-ic") + '" src="' + IMGS[key] + '" alt="" />';
        });
        document.querySelectorAll(".top3-row .top3-left .gic").forEach(function(el){
          if(el.tagName === "IMG") return;
          var nm = el.nextElementSibling ? el.nextElementSibling.textContent : "";
          if(!nm) return;
          var ic = gameIcon({ name: nm });
          if(ic.img) el.outerHTML = gameIconHTML({ name: nm }, true);
        });
      }
      /* 数据版本安全读取（DATA_VERSION 在 seeds.js 里，懒加载；未加载时用默认值） */
      function dataVersion(){ return (typeof DATA_VERSION !== "undefined") ? DATA_VERSION : "2026-12-04"; }
      function gameIcon(g){
        var name = (g && g.name) || "";
        if(g && g.iconKey){
          if(g.iconKey === "custom") return { initial: (name.slice(0,1) || "游"), bg: g.iconBg || "#7c3aed" };
          var p = gamePresetByKey(g.iconKey);
          if(p) return { img: gameIconImgs()[p.key] || "", initial: p.initial, bg: p.bg };
        }
        var m = gamePresetByName(name);
        if(m) return { img: gameIconImgs()[m.key] || "", initial: m.initial, bg: m.bg };
        return { initial: (name.slice(0,1) || "游"), bg: "#7c3aed" };
      }
      function gameIconHTML(g, small){
        var ic = gameIcon(g);
        var inner;
        if(ic.img) inner = '<img class="gic' + (small ? " gic-sm" : "") + '" loading="lazy" decoding="async" src="' + ic.img + '" alt="' + esc((g && g.name) || "") + '图标" />';
        else inner = '<span class="gic' + (small ? " gic-sm" : "") + '" style="background:' + ic.bg + '" aria-hidden="true">' + esc(ic.initial) + "</span>";
        return inner;
      }
      /* 运动图标预设：12 个常用运动，配色与游戏预设收在同一处；兜底色为健身模块色 #ea580c */
      var WORKOUT_ICON_PRESETS = [
        { key:"run", name:"跑步", initial:"跑", bg:"#dc4c3e" },
        { key:"rope", name:"跳绳", initial:"跳", bg:"#0891b2" },
        { key:"swim", name:"游泳", initial:"游", bg:"#2563eb" },
        { key:"pushup", name:"俯卧撑", initial:"俯", bg:"#7c3aed" },
        { key:"squat", name:"深蹲", initial:"深", bg:"#b45309" },
        { key:"situp", name:"仰卧起坐", initial:"仰", bg:"#db2777" },
        { key:"yoga", name:"瑜伽", initial:"瑜", bg:"#0f766e" },
        { key:"cycle", name:"骑行", initial:"骑", bg:"#16a34a" },
        { key:"badminton", name:"羽毛球", initial:"羽", bg:"#65a30d" },
        { key:"basketball", name:"篮球", initial:"篮", bg:"#ea580c" },
        { key:"plank", name:"平板支撑", initial:"平", bg:"#475569" },
        { key:"jumpingjack", name:"开合跳", initial:"开", bg:"#c026d3" }
      ];
      var WORKOUT_ICON_ALIASES = { "跑":"run", "骑车":"cycle", "羽毛":"badminton", "平板":"plank", "俯卧":"pushup" };
      function workoutPresetByKey(key){
        for(var i = 0; i < WORKOUT_ICON_PRESETS.length; i++){ if(WORKOUT_ICON_PRESETS[i].key === key) return WORKOUT_ICON_PRESETS[i]; }
        return null;
      }
      function workoutPresetByName(name){
        if(!name) return null;
        for(var i = 0; i < WORKOUT_ICON_PRESETS.length; i++){ if(WORKOUT_ICON_PRESETS[i].name === name) return WORKOUT_ICON_PRESETS[i]; }
        var k = WORKOUT_ICON_ALIASES[name];
        return k ? workoutPresetByKey(k) : null;
      }
      /* 运动记录/模板的图标解析：记录用 type、模板用 name；旧数据无 iconKey 时按名字自动对应 */
      function workoutIcon(w){
        var name = (w && (w.type || w.name)) || "";
        if(w && w.iconKey){
          if(w.iconKey === "custom") return { initial: (name.slice(0,1) || "动"), bg: w.iconBg || "#ea580c" };
          var p = workoutPresetByKey(w.iconKey);
          if(p) return { initial: p.initial, bg: p.bg };
        }
        var m = workoutPresetByName(name);
        if(m) return { initial: m.initial, bg: m.bg };
        return { initial: (name.slice(0,1) || "动"), bg: "#ea580c" };
      }
      function workoutIconHTML(w, small){
        var ic = workoutIcon(w);
        return '<span class="gic' + (small ? " gic-sm" : "") + '" style="background:' + ic.bg + '" aria-hidden="true">' + esc(ic.initial) + "</span>";
      }
      function fieldHTML(f){
        var v = f.value == null ? "" : f.value;
        var req = f.required ? " required" : "";
        if(f.type === "hidden"){
          return '<input type="hidden" id="mf-' + f.name + '" name="' + f.name + '" value="' + esc(v) + '" />';
        }
        var h = '<div class="field" data-field="' + f.name + '"><label for="mf-' + f.name + '">' + esc(f.label) + (f.required ? '<span class="req">必填</span>' : "") + "</label>";
        if(f.type === "gameicon" || f.type === "workouticon"){
          h += '<input type="hidden" id="mf-' + f.name + '" name="' + f.name + '" value="' + esc(v) + '" />' +
            '<div class="gi-grid" role="group" aria-label="选择图标">' +
            (f.type === "workouticon" ? WORKOUT_ICON_PRESETS : GAME_ICON_PRESETS).map(function(p){
              var pImg = (f.type === "gameicon" && gameIconImgs()[p.key]) ? '<img src="' + gameIconImgs()[p.key] + '" alt="" />' : esc(p.initial);
              return '<button type="button" class="gi-tile' + (v === p.key ? " on" : "") + '" data-gi-key="' + p.key + '" data-gi-name="' + esc(p.name) + '" aria-pressed="' + (v === p.key) + '"><span class="gi-box" style="background:' + p.bg + '">' + pImg + '</span><span class="gi-name">' + esc(p.name) + '</span><span class="gi-check">✓</span></button>';
            }).join("") +
            '<button type="button" class="gi-tile' + (v === "custom" ? " on" : "") + '" data-gi-key="custom" aria-pressed="' + (v === "custom") + '"><span class="gi-box" id="giCustomBox" style="background:' + (f.type === "workouticon" ? "#ea580c" : "#7c3aed") + '">＋</span><span class="gi-name">' + (f.type === "workouticon" ? "自己加运动" : "自己加游戏") + '</span><span class="gi-check">✓</span></button>' +
            "</div>" +
            '<div class="gi-colors" id="giColors"' + (v === "custom" ? "" : " hidden") + '><div class="gi-colors-lab">选图标颜色（图标用名字第一个字）</div><div class="gi-swatches">' +
            GAME_CUSTOM_COLORS.map(function(c, i){
              return '<button type="button" class="gi-swatch' + (i === 0 ? " on" : "") + '" data-gi-color="' + c + '" style="background:' + c + '" aria-label="选择颜色"></button>';
            }).join("") + "</div></div>" +
            '<input type="hidden" id="mf-iconBg" value="' + GAME_CUSTOM_COLORS[0] + '" />';
        } else if(f.type === "picker"){
          h += '<input type="hidden" id="mf-' + f.name + '" name="' + f.name + '" value="' + esc(v) + '" />' +
            '<button type="button" class="pick-btn" id="mf-' + f.name + '-btn" aria-haspopup="listbox" aria-expanded="false"><span class="pick-val">' + (sleepQualityEmoji(v) ? sleepQualityEmoji(v) + " " : "") + esc(v) + '</span><span aria-hidden="true">▾</span></button>' +
            '<div class="pick-list" id="mf-' + f.name + '-list" role="listbox" hidden>' +
            f.options.map(function(o){
              return '<button type="button" class="pick-opt' + (o === v ? " on" : "") + '" data-val="' + esc(o) + '" role="option" aria-selected="' + (o === v) + '"><span class="pick-label">' + (sleepQualityEmoji(o) ? '<span class="pick-emoji" aria-hidden="true">' + sleepQualityEmoji(o) + '</span>' : "") + esc(o) + '</span><span class="pick-check" aria-hidden="true">✓</span></button>';
            }).join("") + "</div>";
        } else if(f.type === "select"){
          h += '<select id="mf-' + f.name + '" name="' + f.name + '"' + req + ">";
          f.options.forEach(function(o){
            h += '<option value="' + esc(o) + '"' + (o === v ? " selected" : "") + ">" + esc(o) + "</option>";
          });
          h += "</select>";
        } else if(f.type === "textarea"){
          h += '<textarea id="mf-' + f.name + '" name="' + f.name + '" placeholder="' + esc(f.placeholder||"") + '"' + req + ">" + esc(v) + "</textarea>";
        } else {
          h += '<input id="mf-' + f.name + '" name="' + f.name + '" type="' + (f.type||"text") + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder||"") + '"' + (f.min != null ? ' min="' + f.min + '"' : "") + (f.max != null ? ' max="' + f.max + '"' : "") + (f.step != null ? ' step="' + f.step + '"' : "") + req + " />";
          if(f.list && f.list.length){
            h += '<datalist id="dl-' + f.name + '">' + f.list.map(function(o){ return "<option value=\"" + esc(o) + "\">"; }).join("") + "</datalist>";
            h = h.replace('id="mf-' + f.name + '"', 'id="mf-' + f.name + '" list="dl-' + f.name + '"');
          }
        }
        return h + "</div>";
      }
      /* fields: [{name,label,type,options,value,placeholder,required,min,list}] */
      function formModal(title, fields, submitText, onSubmit){
        var mainFields = fields.filter(function(f){ return !f.more; });
        var moreFields = fields.filter(function(f){ return f.more; });
        var formBody = mainFields.map(fieldHTML).join("");
        if(moreFields.length) formBody += '<details class="more-fields"><summary>更多选项</summary>' + moreFields.map(fieldHTML).join("") + "</details>";
        modalBox.innerHTML = '<div class="mhead"><h3>' + esc(title) + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div><form id="mform" novalidate>' +
          formBody +
          '<div class="mfoot"><button type="button" class="btn ghost" id="mcancel">取消</button>' +
          '<button type="submit" class="btn">' + esc(submitText || "保存") + "</button></div></form>";
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
        bindGameIconPicker();
        bindPicker();
        var first = modalBox.querySelector('input:not([type="hidden"]),select,textarea');
        if(first) first.focus();
        document.getElementById("mform").addEventListener("submit", function(e){
          e.preventDefault();
          var data = {}, bad = null;
          fields.forEach(function(f){
            var el = document.getElementById("mf-" + f.name);
            data[f.name] = el ? el.value.trim() : "";
            var wrap = modalBox.querySelector('[data-field="' + f.name + '"]');
            var invalid = f.required && !data[f.name];
            if(wrap) wrap.classList.toggle("invalid", !!invalid);
            if(invalid && !bad) bad = el;
          });
          if(bad){ bad.focus(); setSaveStatus("error"); toast("没存上：必填项还没填，点一下重试"); return; }
          onSubmit(data);
          closeModal();
        });
      }
      /* 游戏图标点选交互：点预设填游戏名；点「自己加游戏」展开色板，自定义图标跟随名字首字与所选颜色 */
      function bindGameIconPicker(){
        var hidden = document.getElementById("mf-iconKey");
        if(!hidden) return;
        var tiles = modalBox.querySelectorAll(".gi-tile");
        var colorsBox = document.getElementById("giColors");
        var bgInput = document.getElementById("mf-iconBg");
        var nameInput = document.getElementById("mf-name") || document.getElementById("mf-type");
        var customBox = document.getElementById("giCustomBox");
        function syncCustomBox(){
          if(!customBox) return;
          var nm = nameInput ? nameInput.value.trim() : "";
          customBox.textContent = nm ? nm.slice(0,1) : "＋";
          if(bgInput) customBox.style.background = bgInput.value;
        }
        tiles.forEach(function(t){
          t.addEventListener("click", function(){
            tiles.forEach(function(x){ x.classList.remove("on"); x.setAttribute("aria-pressed", "false"); });
            t.classList.add("on"); t.setAttribute("aria-pressed", "true");
            var key = t.getAttribute("data-gi-key");
            hidden.value = key;
            if(key === "custom"){
              if(colorsBox) colorsBox.hidden = false;
              syncCustomBox();
              if(nameInput) nameInput.focus();
            } else {
              if(colorsBox) colorsBox.hidden = true;
              if(nameInput && t.getAttribute("data-gi-name")) nameInput.value = t.getAttribute("data-gi-name");
            }
          });
        });
        modalBox.querySelectorAll(".gi-swatch").forEach(function(s){
          s.addEventListener("click", function(){
            modalBox.querySelectorAll(".gi-swatch").forEach(function(x){ x.classList.remove("on"); });
            s.classList.add("on");
            if(bgInput) bgInput.value = s.getAttribute("data-gi-color");
            syncCustomBox();
          });
        });
        if(nameInput) nameInput.addEventListener("input", syncCustomBox);
        syncCustomBox();
      }
      /* v29 自制选择器：点按钮展开/收起选项列表，点选项写值并收起；点列表外收起。
         只用于睡眠“睡得怎么样”，其他原生 select 不动。 */
      function bindPicker(){
        var btns = modalBox.querySelectorAll(".pick-btn");
        btns.forEach(function(btn){
          var name = btn.id.replace(/^mf-/, "").replace(/-btn$/, "");
          var hidden = document.getElementById("mf-" + name);
          var list = document.getElementById("mf-" + name + "-list");
          if(!hidden || !list) return;
          function closeList(){ list.hidden = true; btn.setAttribute("aria-expanded", "false"); }
          btn.addEventListener("click", function(e){
            e.stopPropagation();
            var willOpen = list.hidden;
            modalBox.querySelectorAll(".pick-list").forEach(function(l){ l.hidden = true; });
            modalBox.querySelectorAll(".pick-btn").forEach(function(b){ b.setAttribute("aria-expanded", "false"); });
            list.hidden = !willOpen;
            btn.setAttribute("aria-expanded", String(willOpen));
          });
          list.querySelectorAll(".pick-opt").forEach(function(opt){
            opt.addEventListener("click", function(e){
              e.stopPropagation();
              var val = opt.getAttribute("data-val");
              hidden.value = val;
              var valSpan = btn.querySelector(".pick-val");
              if(valSpan) valSpan.innerHTML = (sleepQualityEmoji(val) ? sleepQualityEmoji(val) + " " : "") + esc(val);
              list.querySelectorAll(".pick-opt").forEach(function(o){
                var on = o === opt;
                o.classList.toggle("on", on);
                o.setAttribute("aria-selected", String(on));
              });
              closeList();
            });
          });
        });
        if(!modalBox.__pickerBound){
          modalBox.__pickerBound = true;
          modalBox.addEventListener("click", function(e){
            if(!e.target.closest(".pick-btn") && !e.target.closest(".pick-list")){
              modalBox.querySelectorAll(".pick-list").forEach(function(l){ l.hidden = true; });
              modalBox.querySelectorAll(".pick-btn").forEach(function(b){ b.setAttribute("aria-expanded", "false"); });
            }
          });
        }
      }
      function confirmModal(title, text, okText, danger, onOk){
        modalBox.innerHTML = '<div class="mhead"><h3>' + esc(title) + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div><p>' + esc(text) + '</p>' +
          '<div class="mfoot"><button type="button" class="btn ghost" id="mcancel">再想想</button>' +
          '<button type="button" class="btn' + (danger ? " danger" : "") + '" id="mok">' + esc(okText) + "</button></div>";
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
        document.getElementById("mok").addEventListener("click", function(){ closeModal(); onOk(); });
      }

      /* ================= 导航 ================= */
      var ICONS = {
        home: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/></svg>',
        plan: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="17" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="m9 15.5 2 2 4-4.5"/></svg>',
        fit: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/></svg>',
        food: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2.5v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2v-7"/><path d="M7 2.5V21M7 11.5V21"/><path d="M19 2.5c-1.8 1.2-2.8 3.6-2.8 6 0 2 1 3 2.8 3v10"/></svg>',
        game: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8.5h12a4.5 4.5 0 0 1 4.4 5.4l-.7 3.4a3 3 0 0 1-5.2 1.4L14.8 17H9.2l-1.7 1.7a3 3 0 0 1-5.2-1.4l-.7-3.4A4.5 4.5 0 0 1 6 8.5Z"/><path d="M7.5 12v3M6 13.5h3"/><circle cx="16" cy="12.2" r=".4" fill="currentColor"/><circle cx="18" cy="14.6" r=".4" fill="currentColor"/></svg>',
        book: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
        radar: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/><path d="M12 12 19 5"/></svg>',
        cap: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 4 10 5-10 5L2 9l10-5Z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/><path d="M22 9v5"/></svg>',
        gear: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5V12c0 1.7 3.6 3 8 3s8-1.3 8-3V5.5"/><path d="M4 12v6.5c0 1.7 3.6 3 8 3s8-1.3 8-3V12"/></svg>',
        user: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5"/></svg>',
        pen: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z"/></svg>',
        moon: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/></svg>',
        sun: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6"/></svg>'
      };
      /* 每模块一个识别色（浅色、深色下都够醒目）：色值收进 CSS token 块，
         按 [data-mc="模块id"] 重定义 --mc（见样式区 E01 续段），JS 只写 data-mc 属性。 */
      function modeSetting(){ return (DB.settings && DB.settings.mode) || "auto"; }
      function systemDark(){ return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); }
      function isDark(){ var m = modeSetting(); return m === "dark" || (m === "auto" && systemDark()); }
      function applyAppearance(){
        document.documentElement.setAttribute("data-dark", isDark() ? "1" : "0");
      }
      /* 外观主题（5 版）：glass 玻璃（默认）/ tech 科技 / cartoon 卡通 / mono 简约黑白 / autonight 日夜 */
      var STYLE_LIST = [
        ["glass", "玻璃"],
        ["tech", "科技"],
        ["cartoon", "卡通"],
        ["mono", "简约黑白"],
        ["autonight", "日夜"]
      ];
      function styleSetting(){
        var s = DB.settings && DB.settings.style;
        for(var i = 0; i < STYLE_LIST.length; i++){ if(STYLE_LIST[i][0] === s) return s; }
        return "glass";
      }
      function styleName(s){
        for(var i = 0; i < STYLE_LIST.length; i++){ if(STYLE_LIST[i][0] === s) return STYLE_LIST[i][1]; }
        return "玻璃";
      }
      function applyStyle(){
        document.documentElement.setAttribute("data-style", styleSetting());
      }
      function setStyle(s){
        DB.settings = DB.settings || {};
        DB.settings.style = s;
        applyStyle(); save(); render();
        toast("已切换为「" + styleName(s) + "」主题");
      }
      /* 主题微缩实景预览：色带＋迷你卡块（大版再加第二块和文字行）；选中时带勾选徽章，首页小版再叠「使用中」微胶囊 */
      function themePrevHTML(cls, on, big){
        return '<span class="pv ' + cls + (big ? " pv-lg" : " pv-sm") + '" aria-hidden="true">' +
          '<span class="pv-band"></span>' +
          (big
            ? '<span class="pv-row"><span class="pv-mini"></span><span class="pv-mini alt"></span></span><span class="pv-txt"></span>'
            : '<span class="pv-row"><span class="pv-mini"></span></span>') +
          (on ? '<span class="pv-check">✓</span>' : "") +
          (on && !big ? '<span class="pv-using">使用中</span>' : "") +
          "</span>";
      }
      /* v13：每个主题一个识别标记（玻璃星 / 科技方块 / 卡通小狗 / 简约横线 / 日夜太阳），切换区一眼区分 */
      var STYLE_DECO = { glass:"\u2726", tech:"\u25C6", cartoon:"\uD83D\uDC36", mono:"\u25AC", autonight:"\u2600" };
      function styleQuickHTML(){
        var cur = styleSetting();
        return '<span class="style-quick" role="group" aria-label="切换外观主题">' +
          STYLE_LIST.map(function(t){
            var on = cur === t[0];
            return '<button type="button" class="sq-card' + (on ? " on" : "") + '" data-action="style-set" data-style-val="' + t[0] + '" aria-pressed="' + on + '">' + themePrevHTML("pv-" + t[0], on, false) + '<span class="sq-deco" aria-hidden="true">' + (STYLE_DECO[t[0]] || "") + '</span><span class="sq-name">' + t[1] + "</span></button>";
          }).join("") + "</span>";
      }
      /* v41 首页常驻主题条：5 个紧凑胶囊，与设置页同一 style-set 入口、同一 DB.settings.style */
      function themePillHTML(){
        var cur = styleSetting();
        return '<span class="hts-pills" role="group" aria-label="切换外观主题">' +
          STYLE_LIST.map(function(t){
            var on = cur === t[0];
            return '<button type="button" class="hts-pill' + (on ? " on" : "") + '" data-action="style-set" data-style-val="' + t[0] + '" aria-pressed="' + on + '">' +
              '<span class="hts-name">' + t[1] + "</span></button>";
          }).join("") + "</span>";
      }
      /* v47 首页背景色调胶囊：与设置页同一 DB.settings.theme、同一 data-action=theme */
      function tonePillHTML(){
        var cur = (DB.settings && DB.settings.theme) || "sky";
        return '<span class="hts-pills" role="group" aria-label="切换背景色调">' +
          [["sky", "晨雾蓝"], ["peach", "蜜桃粉"], ["mint", "薄荷绿"]].map(function(t){
            var on = cur === t[0];
            return '<button type="button" class="hts-pill hts-tone' + (on ? " on" : "") + '" data-action="theme" data-theme="' + t[0] + '" aria-pressed="' + on + '">' +
              '<span class="hts-dot" aria-hidden="true"></span><span class="hts-name">' + t[1] + "</span></button>";
          }).join("") + "</span>";
      }
      function modeToggleBtnHTML(){
        var dark = isDark();
        return '<button type="button" class="btn ghost mode-toggle-btn" data-action="mode-toggle" aria-label="切换深夜模式">' +
          ICONS[dark ? "sun" : "moon"] + "<span>" + (dark ? "日间模式" : "深夜模式") + "</span></button>";
      }
      var PAGES = [
        { id:"home",     name:"首页总览",     icon:"home" },
        { id:"resource", name:"学习资料平台", icon:"cap" },
        { id:"info",     name:"信息搜集平台", icon:"radar" },
        { id:"plan",     name:"今日计划",     icon:"plan" },
        { id:"health",   name:"健身与饮食",   icon:"fit" },
        { id:"game",     name:"游戏娱乐",     icon:"game" },
        { id:"settings", name:"数据与设置",   icon:"gear" }
      ];
      var current = "home";
      var ui = { mealDate: todayStr(), noteCat: "全部", noteQ: "", infoCat: "全部", infoQ: "", resCat: "全部", resQ: "", resOpen: {}, fitMonth: null, fitSel: null, hubTab: "game", mineTab: "settings", infoOpen: {}, infoPages: {}, folds: {}, gameFolds: {}, planSel: todayStr(), planMonth: null, expanded: {}, fitAll: false, infoChecking: false, updateMsg: "", qaOpen: {}, qaQ: {}, qaAns: {}, newsOpen: false, calDate: todayStr() };

      var navEl = document.getElementById("nav");
      navEl.innerHTML = PAGES.map(function(p){
        return '<button type="button" data-nav="' + p.id + '" data-mc="' + p.id + '">' + ICONS[p.icon] + "<span>" + p.name + "</span></button>";
      }).join("");
      navEl.addEventListener("click", function(e){
        var b = e.target.closest("[data-nav]");
        if(b) go(b.getAttribute("data-nav"), { restore: true });
      });
      /* v36 页面切换保留滚动位置：只对侧栏/底部导航的切换生效（卡片跳转仍回顶部再定位到目标） */
      function go(page, opts){
        closeModal(); /* v38 A1: 切页时关掉详情弹窗 */
        ui.scrollPos = ui.scrollPos || {};
        if(current && current !== page) ui.scrollPos[current] = window.scrollY || 0;
        current = page;
        var btns = navEl.querySelectorAll("[data-nav]");
        btns.forEach(function(b){ b.classList.toggle("active", b.getAttribute("data-nav") === page); });
        render();
        if(opts && opts.restore && ui.scrollPos[page]) window.scrollTo(0, ui.scrollPos[page]);
        else window.scrollTo({ top: 0 });
        if(page === "home") maybeCoreReminder();
      }

      /* ---------- 手机底部导航（5 个入口） ---------- */
      var tabbarEl = document.getElementById("tabbar");
      var TABS = [
        { id:"home", name:"首页", icon:"home" },
        { id:"plan", name:"今日计划", icon:"plan" },
        { id:"health", name:"运动", icon:"fit" },
        { id:"data", name:"资料", icon:"book" },
        { id:"mine", name:"我的", icon:"user" }
      ];
      tabbarEl.innerHTML = TABS.map(function(t){
        return '<button type="button" data-tabgo="' + t.id + '" data-mc="' + t.id + '">' + ICONS[t.icon] + "<span>" + t.name + "</span></button>";
      }).join("");
      tabbarEl.addEventListener("click", function(e){
        var b = e.target.closest("[data-tabgo]");
        if(!b) return;
        var t = b.getAttribute("data-tabgo");
        if(t === "data") go("datahub", { restore: true });
        else if(t === "mine") go("mine", { restore: true });
        else go(t, { restore: true });
      });
      function tabFor(page){
        if(page === "home") return "home";
        if(page === "plan") return "plan";
        if(page === "health") return "health";
        if(page === "info" || page === "resource" || page === "datahub") return "data";
        return "mine";
      }
      function updateTabbar(){
        if(!tabbarEl) return;
        var cur = tabFor(current);
        tabbarEl.querySelectorAll("[data-tabgo]").forEach(function(b){
          b.classList.toggle("active", b.getAttribute("data-tabgo") === cur);
        });
      }

      /* ================= 通用小组件 ================= */
      function checkSVG(){ return '<svg viewBox="0 0 24 24" fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5 10-11"/></svg>'; }
      /* E11 优先级四档：P1 红 / P2 橙 / P3 蓝 / P4 灰（旧值 普通/重要/紧急 自动映射）；
         色值收进 CSS token 块，按 [data-prio="P1..P4"] 重定义 --mc，JS 只记档位键 k。 */
      var PRIO = {
        "P1": { k:"P1", label:"P1" }, "P2": { k:"P2", label:"P2" },
        "P3": { k:"P3", label:"P3" }, "P4": { k:"P4", label:"P4" },
        "紧急": { k:"P1", label:"P1" }, "重要": { k:"P2", label:"P2" }, "普通": { k:"P4", label:"P4" }
      };
      function prioOf(t){ return PRIO[t.priority] || PRIO["P4"]; }
      function todoRow(t, showDate){
        var overdue = !t.done && t.date < todayStr();
        var pr = prioOf(t);
        var meta = esc(t.period || "") + (showDate || overdue ? " · " + esc(fmtDate(t.date)) + "（" + esc(t.date) + "）" : "");
        var h = '<div class="todo' + (t.done ? " done" : "") + (overdue ? " overdue" : "") + '" data-prio="' + pr.k + '" data-swipe="todo-del" data-sid="' + t.id + '">' +
          '<button type="button" class="check' + (t.done ? " done" : "") + '" style="border-color:var(--mc)' + (t.done ? ";background:var(--mc)" : "") + '" data-action="todo-toggle" data-id="' + t.id + '" aria-label="标记完成">' + checkSVG() + "</button>" +
          '<span class="t">' + esc(t.title) + '<span class="tmeta">' + meta + "</span></span>" +
          (typeof groupNameOf === "function" && groupNameOf(t) ? '<button type="button" class="todo-group-tag" data-action="todo-group-set" data-id="' + t.id + '" aria-label="换分组">' + esc(groupNameOf(t)) + "</button>" : "") +
          pomoChipHTML(t) +
          '<span class="prio" style="color:var(--mc)">' + pr.label + "</span>";
        if(overdue) h += '<span class="tag red">已过期</span>';
        if(!t.done) h += '<button type="button" class="btn ghost sm" data-action="todo-tomorrow" data-id="' + t.id + '">改明天</button>';
        h += '<button type="button" class="icon-btn" data-action="todo-del" data-id="' + t.id + '" aria-label="删除">×</button></div>';
        return h;
      }
      function todosFor(date){ return DB.todos.filter(function(t){ return t.date === date && !t.deleted_at; }); }
      function linkHTML(url){
        if(!url) return "";
        var u = url;
        if(!/^https?:\/\//i.test(u)) u = "https://" + u;
        return '<a class="res-link" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">打开链接 ↗</a>';
      }
      function headHTML(title, sub, btnHTML){
        return '<div class="page-head"><div><h1>' + esc(title) + '</h1><div class="sub">' + esc(sub) + "</div></div>" + (btnHTML || "") + "</div>";
      }
      /* v39 模块介绍：一句话大白话说清每个模块是干什么的；饮食与学习资料平台标重点 */
      var PAGE_INTRO = {
        home: "计划、运动、饮食、学习都在这儿，数据只存本地。",
        plan: "今天要做的事都在这儿，做完打勾就行。",
        health: "运动、吃饭、睡眠记在这里。",
        game: "想玩、在玩、已玩分开放，玩了多久随手记一笔。",
        info: "竞赛、考研、保研资讯和大学视频都在这里。",
        resource: "考研、四六级、专业资料，点分类只看那一类。",
        settings: "备份、外观、数据都在这里调。",
        diet: "一日三餐记在这里。"
      };
      var PAGE_INTRO_KEY = { resource: true, diet: true };
      function introHTML(page, test){
        var badge = PAGE_INTRO_KEY[page] ? '<span class="tag key">★ 重点</span>' : "";
        var txt = badge ? "<span>" + esc(PAGE_INTRO[page]) + "</span>" : esc(PAGE_INTRO[page]);
        return '<p class="page-intro' + (badge ? " has-key" : "") + '" data-test="' + (test || "page-intro") + '" data-page="' + page + '">' + badge + txt + "</p>";
      }
      function homeIntroLine(page){
        var badge = PAGE_INTRO_KEY[page] ? '<span class="tag key">★ 重点</span> ' : "";
        return '<span class="sc-intro' + (badge ? " has-key" : "") + '" data-test="home-entry-intro" data-page="' + page + '">' + badge + esc(PAGE_INTRO[page]) + "</span>";
      }
      function emptyHTML(text){ return '<div class="empty">' + esc(text) + "</div>"; }
      function emptyActionHTML(text, btnText, action){
        return '<div class="empty">' + esc(text) + '<div><button type="button" class="btn sm" data-action="' + action + '">' + esc(btnText) + "</button></div></div>";
      }
      /* 折叠分组：默认收起，点标题展开/收起，状态记在 ui.folds（仅本次打开期间） */
      function foldSectionHTML(id, title, countText, inner, extraStyle){
        var open = !!ui.folds[id];
        return '<section class="glass card"' + (extraStyle ? ' style="' + extraStyle + '"' : "") + '><button type="button" class="fold-head" data-action="fold-toggle" data-fold="' + id + '" aria-expanded="' + open + '"><h2 class="fh-title">' + esc(title) + "</h2>" +
          (countText ? '<span class="tag">' + esc(countText) + "</span>" : "") +
          '<span class="fold-arrow">' + (open ? "▾" : "▸") + "</span></button>" +
          (open ? '<div class="fold-body">' + inner + "</div>" : "") + "</section>";
      }

      /* E25 栏目标题卡：图标＋20px 标题＋右侧规则小字（n 与当页实际条数一致） */
      function titleCardHTML(page, icon, name, rule){
        return '<section class="glass title-card" data-mc="' + page + '"><span class="tc-ic">' + ICONS[icon] + '</span><span class="tc-name">' + esc(name) + '</span><span class="tc-rule">' + esc(rule) + "</span></section>";
      }

      var content = document.getElementById("content");
      function render(){
        applyStyle();
        applyReduce();
        var fn = RENDER[current] || RENDER.home;
        content.setAttribute("data-mc", current);
        content.innerHTML = fn();
        content.classList.remove("page-enter");
        void content.offsetWidth;
        content.classList.add("page-enter");
        var after = AFTER[current];
        if(after) after();
        if(current === "game" || (current === "datahub" && ui.hubTab === "game")){ ensureIcons().then(function(){ paintGameIcons(); }); }
        updateTabbar();
      }

      /* ================= 首页（Phase 1） ================= */
      /* 快捷入口借用对应模块的识别色：只记模块键，色值走 [data-mc] token 块 */
      var QUICKMC = { "todo-add":"plan", "quick-memo":"notes", "workout-add":"health", "quick-meal":"health" };
      function quickBtn(action, icon, label){
        return '<button type="button" class="quick-btn"' + (QUICKMC[action] ? ' data-mc="' + QUICKMC[action] + '"' : "") + ' data-action="' + action + '">' + ICONS[icon] + "<span>" + label + "</span></button>";
      }
      function quickGridHTML(){
        return '<div class="quick-grid">' +
          quickBtn("todo-add", "plan", "新建计划") +
          quickBtn("quick-memo", "pen", "记备忘") +
          quickBtn("workout-add", "fit", "记训练") +
          quickBtn("quick-meal", "food", "记饮食") +
          "</div>";
      }
      function attentionItems(){
        var items = [], today = todayStr();
        var od = liveList("todos").filter(function(t){ return !t.done && t.date < today; })
          .sort(function(a,b){ return a.date < b.date ? -1 : 1; });
        od.slice(0, 6).forEach(function(t){
          items.push({ text: "待办已过期：" + t.title + "（" + fmtDate(t.date) + "）", page: "plan", tone: "red" });
        });
        if(od.length > 6) items.push({ text: "还有 " + (od.length - 6) + " 条过期未完成的待办", page: "plan", tone: "red" });
        liveList("infos").filter(function(i){
          if(!i.deadline) return false;
          var dl = daysLeft(i.deadline);
          return dl >= 0 && dl <= 7;
        }).sort(function(a,b){ return a.deadline < b.deadline ? -1 : 1; }).forEach(function(i){
          var dl = daysLeft(i.deadline);
          items.push({ text: i.title + (dl === 0 ? " · 今天截止" : " · 还剩 " + dl + " 天截止"), page: "info", tone: dl === 0 ? "red" : "amber" });
        });
        var trained = liveList("workouts").some(function(w){ return w.date === today; });
        if(!trained) items.push({ text: "今天还没记运动，动一动吧", page: "health", tone: "blue" });
        return items;
      }
      function attentionHTML(){
        var items = attentionItems();
        var inner = items.length ? items.map(function(it){
          return '<button type="button" class="attn-row ' + (it.tone || "amber") + '" data-action="goto" data-page="' + it.page + '"><span class="attn-bar"></span><span style="flex:1 1 auto;min-width:0">' + esc(it.text) + '</span><span class="attn-go">去处理 →</span></button>';
        }).join("") : "";
        if(!items.length) return '<div class="glass attn-empty" data-test="attention-empty">需要关注：目前没有紧急事项 ✓</div>'; /* v36：空态收成一行，省约 120px */
        return '<section class="glass card" style="margin-bottom:10px"><h2>需要关注</h2><p class="hint">过期的、快截止的、今天还没做的，都在这里。</p>' + inner + "</section>";
      }
      function homeTodayHTML(){
        var list = todosFor(todayStr());
        if(!list.length) return emptyActionHTML("今天还没有安排，先记一件最重要的事吧。", "＋ 添加待办", "todo-add");
        var h = "";
        PERIODS.forEach(function(p){
          var items = list.filter(function(t){ return t.period === p; });
          if(!items.length) return;
          h += '<div class="period-label">' + p + "</div>" + items.map(function(t){ return todoRow(t, false); }).join("");
        });
        return h;
      }
      function homeMemosHTML(){
        var list = liveList("memos");
        if(!list.length) return emptyActionHTML("还没有备忘，随手记一句放这里。", "写一条备忘", "quick-memo");
        return list.slice().sort(function(a,b){ return b.createdAt - a.createdAt; }).map(function(m){
          return '<div class="memo-item" data-swipe="memo-del" data-sid="' + m.id + '"><div class="m">' + esc(m.text) + "<time>" + fmtTime(m.createdAt) + "</time></div>" +
            '<button type="button" class="icon-btn" data-action="memo-del" data-id="' + m.id + '" aria-label="删除备忘">×</button></div>';
        }).join("");
      }
      /* 连续打卡：往前数连续有记录（完成待办 / 运动 / 饮食任一）的天数 */
      function streakDays(){
        var active = {};
        liveList("todos").forEach(function(t){ if(t.done) active[t.date] = true; });
        liveList("workouts").forEach(function(w){ active[w.date] = true; });
        liveList("meals").forEach(function(m){ active[m.date] = true; });
        var n = 0, d = new Date(); d.setHours(0,0,0,0);
        if(!active[dateStr(d)]) d.setDate(d.getDate() - 1);
        while(active[dateStr(d)]){ n++; d.setDate(d.getDate() - 1); }
        return n;
      }
      /* E23 胶囊数据卡：今日完成 x/y、今日待办 n、连续打卡 n 天、本周运动 n 次 */
      function capsulesHTML(){
        var tList = todosFor(todayStr());
        var done = tList.filter(function(t){ return t.done; }).length;
        var remain = tList.length - done;
        var weekWorkouts = liveList("workouts").filter(function(w){ return inThisWeek(w.date); }).length;
        function cap(page, numHTML, lab, ico, bar){
          return '<button type="button" class="cap" data-mc="' + page + '" data-action="goto" data-page="' + page + '">' +
            (ico ? '<span class="cap-ico" aria-hidden="true">' + ICONS[ico] + '</span>' : "") +
            '<span class="num">' + numHTML + '</span><span class="lab">' + lab + "</span>" +
            (bar !== undefined && bar !== null ? '<span class="cap-bar" aria-hidden="true"><i style="width:' + bar + '%"></i></span>' : "") + "</button>";
        }
        return '<div class="caps">' +
          cap("plan", done + "<small>/" + tList.length + "</small>", "今日完成", "plan", tList.length ? Math.round(done / tList.length * 100) : 0) +
          cap("plan", remain + ' <small>条</small>', "今日待办", "plan") +
          cap("health", streakDays() + ' <small>天</small>', "连续打卡", "fit") +
          cap("health", weekWorkouts + ' <small>次</small>', "本周运动", "fit") +
          "</div>";
      }
      /* E21 心情卡：三选一＋反馈语＋本周星期行（只存本机）；K：人/表情呈现，表情在前、文字作辅助说明 */
      var MOODS = [
        ["good", "😊", "挺好", "状态不错，照着清单走就好。"],
        ["ok", "😐", "一般", "一般也没关系，先做一件小事。"],
        ["tired", "😪", "有点累", "累了就放慢一点，今天少做一件也行。"]
      ];
      function moodCardHTML(){
        var moods = DB.moods || {};
        var today = todayStr();
        var cur = moods[today] || "";
        var fb = "";
        MOODS.forEach(function(m){ if(m[0] === cur) fb = m[3]; });
        var wr = weekRange();
        var dots = "";
        for(var i = 0; i < 7; i++){
          var d = new Date(wr.start); d.setDate(wr.start.getDate() + i);
          var ds = dateStr(d);
          dots += '<span class="wdot' + (moods[ds] ? " hit" : "") + (ds === today ? " today" : "") + '">' + "一二三四五六日"[i] + "</span>";
        }
        return '<section class="glass card" style="margin-bottom:8px"><div class="mood-row"><span class="mood-lab">今天的状态：</span>' +
          MOODS.map(function(m){
            return '<button type="button" class="mood-btn' + (cur === m[0] ? " on" : "") + '" data-action="mood-set" data-mood="' + m[0] + '" aria-label="今天状态：' + m[2] + '"><span class="mood-face" aria-hidden="true">' + m[1] + '</span><span class="mood-txt">' + m[2] + "</span></button>";
          }).join("") + "</div>" +
          '<div class="mood-fb">' + (fb ? esc(fb) : "选一个，记录一下今天的状态。") + "</div>" +
          '<div class="weekdots">' + dots + "</div></section>";
      }
      function sumCard(page, icon, label, inner){
        return '<button type="button" class="glass sum-card" data-mc="' + page + '" data-action="goto" data-page="' + page + '">' +
          '<span class="sc-head">' + ICONS[icon] + esc(label) + "</span>" + homeIntroLine(page) + inner +
          '<span class="go">去看看 →</span></button>';
      }
      /* v32 首页自我介绍（1–2 行大白话：平台是干嘛的、数据在哪） */
      function homeIntroHTML(){
        return '<div class="glass home-intro" data-test="home-intro" data-page="home"><span class="hi-mark" aria-hidden="true">✦</span>' + esc(PAGE_INTRO.home) + '</div>';
      }
      /* v34 新手引导改弹窗式：首次打开自动弹出遮罩弹窗（复用 modalBox/overlay，写法同 openNewsItem）；
         × 与“知道了”点后记 hideOnboard、以后不再弹；点三步只跳转不记（下次打开还会弹，直到明确关闭）；
         遮罩点按 / Esc 只关本次（openNewsItem 同款行为），不记 hideOnboard */
      var __onboardShown = false;
      function openOnboardModal(){
        modalBox.innerHTML = '<div class="onboard-modal"><div class="mhead"><h3>新手三步上手</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<div class="onboard-steps" data-test="onboard-modal">' +
          '<button type="button" class="onboard-step" data-action="onboard-goto" data-page="health"><span class="onboard-num" aria-hidden="true">1</span><span class="onboard-txt"><b>记一笔</b>：点「记训练」「记饮食」，运动、吃饭、睡眠随手记</span><span class="onboard-go" aria-hidden="true">去记 →</span></button>' +
          '<button type="button" class="onboard-step" data-action="onboard-goto" data-page="plan"><span class="onboard-num" aria-hidden="true">2</span><span class="onboard-txt"><b>看今天</b>：今日计划打勾，快讯和总结一眼看完</span><span class="onboard-go" aria-hidden="true">去看 →</span></button>' +
          '<button type="button" class="onboard-step" data-action="onboard-goto" data-page="resource"><span class="onboard-num" aria-hidden="true">3</span><span class="onboard-txt"><b>逛资料</b>：学习资料平台找考研、四六级、专业资料</span><span class="onboard-go" aria-hidden="true">去逛 →</span></button>' +
          '</div>' +
          '<div class="mfoot" style="margin-top:14px"><button type="button" class="btn" id="mok">知道了</button></div></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mclose").addEventListener("click", closeOnboardModal);
        document.getElementById("mok").addEventListener("click", closeOnboardModal);
        modalBox.querySelectorAll('[data-action="onboard-goto"]').forEach(function(b){
          b.addEventListener("click", function(){ closeModal(); go(b.getAttribute("data-page")); });
        });
      }
      /* v34 × / 知道了：记 hideOnboard、关弹窗、toast（与 v32 卡片版同一句话） */
      function closeOnboardModal(){
        DB.settings = DB.settings || { theme: "sky" };
        DB.settings.hideOnboard = true;
        save(); closeModal(); toast("已关闭新手引导");
      }
      /* v34 首次打开自动弹一次（每加载只弹一次；已关过的不再弹；只在首页弹） */
      function maybeOnboardModal(){
        if(__onboardShown) return;
        if(DB.settings && DB.settings.hideOnboard) return;
        if(current !== "home") return;
        __onboardShown = true;
        openOnboardModal();
      }
      /* v37 首页核心定位提醒：进首页弹一次，直到点“不再提醒”记本地；
         与 v34 新手导引不叠加——有弹窗正在显示、或新手导引还没弹过时，本次跳过，下次进首页再弹 */
      var CORE_REMINDER_KEY = "worklife.app.coreReminderOff";
      function coreReminderOff(){
        try{ return localStorage.getItem(CORE_REMINDER_KEY) === "1"; }catch(e){ return false; }
      }
      function openCoreReminder(){
        modalBox.classList.add("solid");
        modalBox.innerHTML = '<div class="core-reminder" data-test="core-reminder-modal"><div class="mhead"><h3>提醒</h3><button type="button" class="modal-x" id="coreClose" aria-label="关闭">×</button></div>' +
          '<p>本 App 的核心是信息与学习资料收集平台：竞赛、考研、保研资讯和学习资料都收在这儿；今日计划、健身饮食、游戏娱乐是辅助功能，帮你把学习和生活理顺。</p>' +
          '<div class="mfoot"><button type="button" class="btn ghost" id="coreNever">不再提醒</button><button type="button" class="btn" id="coreOk">知道了</button></div></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("coreClose").addEventListener("click", closeModal);
        document.getElementById("coreOk").addEventListener("click", closeModal);
        document.getElementById("coreNever").addEventListener("click", function(){
          try{ localStorage.setItem(CORE_REMINDER_KEY, "1"); }catch(e){}
          closeModal(); toast("已设置不再提醒");
        });
      }
      function maybeCoreReminder(){
        if(coreReminderOff()) return;
        if(current !== "home") return;
        if(overlay.classList.contains("open")) return;
        if(!__onboardShown && !(DB.settings && DB.settings.hideOnboard)) return;
        openCoreReminder();
      }
      function renderHome(){
        var now = new Date();
        var dateLine = now.getFullYear() + "年" + (now.getMonth()+1) + "月" + now.getDate() + "日 · 星期" + WEEK_CN[now.getDay()];
        var overdue = DB.todos.filter(function(t){ return !t.done && !t.deleted_at && t.date < todayStr(); }).length;

        var tw = DB.workouts.filter(function(w){ return w.date === todayStr() && !w.deleted_at; });
        var twMin = tw.reduce(function(s,w){ return s + (+w.duration || 0); }, 0);
        var tm = DB.meals.filter(function(m){ return m.date === todayStr() && !m.deleted_at; });
        var mealNames = { "早餐":0, "午餐":0, "晚餐":0 };
        tm.forEach(function(m){ mealNames[m.meal] = 1; });
        var healthInner = '<div class="big">' + (twMin ? twMin + ' <span style="font-size:15px;font-weight:600">分钟运动</span> · ' : "") + tm.length + ' <span style="font-size:15px;font-weight:600">/ 3 顿</span></div>' +
          '<div class="lines" style="margin-top:4px">' + (tw.length ? tw.map(function(w){ return esc(w.type) + " · " + (+w.duration || 0) + " 分钟"; }).join("<br>") + "<br>" : '<span class="muted">今天还没运动</span><br>') +
          ["早餐","午餐","晚餐"].map(function(k){
            return (mealNames[k] ? "● " : "○ ") + k;
          }).join("　") + "</div>";

        var wr = weekRange();
        var weekGameMin = 0;
        liveList("games").forEach(function(g){
          (g.sessions || []).forEach(function(s){
            var d = parseD(s.date);
            if(d >= wr.start && d <= wr.end) weekGameMin += (+s.minutes || 0);
          });
        });
        var gameInner = '<div class="big">' + esc(fmtDur(weekGameMin)) + '</div><div class="lines">本周累计游戏时间</div>';

        var upcoming = DB.infos.filter(function(i){ return !i.deleted_at && i.deadline && daysLeft(i.deadline) >= 0; })
          .sort(function(a,b){ return a.deadline < b.deadline ? -1 : 1; }).slice(0,3);
        if(!upcoming.length) upcoming = liveList("infos").slice().sort(function(a,b){ return b.createdAt - a.createdAt; }).slice(0,3);
        var infoInner = upcoming.length
          ? '<div class="lines">' + upcoming.map(function(i){
              var dl = i.deadline ? daysLeft(i.deadline) : null;
              var tail = dl === null ? "" : (dl === 0 ? " · 今天截止" : " · 还剩 " + dl + " 天");
              return "· " + esc(i.title) + '<span class="muted">' + esc(tail) + "</span>";
            }).join("<br>") + "</div>"
          : '<div class="lines"><span class="muted">暂无竞赛 / 考研信息</span></div>';

        var recentRes = liveList("resources").slice().sort(function(a,b){ return b.createdAt - a.createdAt; }).slice(0,3);
        var resInner = recentRes.length
          ? '<div class="lines">' + recentRes.map(function(r){ return "· " + esc(r.title); }).join("<br>") + "</div>"
          : '<div class="lines"><span class="muted">还没有学习资料</span></div>';

        /* E20 首页第一行就是问候语；E10 首屏只留胶囊＋心情卡＋今日计划，其余摘要收进「更多」 */
        return '<section class="glass card home-hero"><div class="greet">世界很大，先照顾好自己。</div>' +
          '<div class="hero-date">' + esc(dateLine) + (overdue ? ' <span class="tag red">有 ' + overdue + ' 条待办已过期</span>' : "") + "</div>" + quoteHTML() + "</section>" +
          homeIntroHTML() +
          '<section class="glass card home-theme-strip" data-test="home-theme-strip" style="margin-bottom:10px;padding-top:10px;padding-bottom:10px">' +
            '<div class="hts-row"><span class="hts-lab">★ 外观主题</span>' + themePillHTML() + "</div>" +
            '<div class="hts-row"><span class="hts-lab">★ 背景色调</span>' + tonePillHTML() + "</div>" +
          "</section>" +
          capsulesHTML() +
          newsHTML() +
          todaySummaryHTML() +
          quickGridHTML() +
          '<div class="grid2">' +
            '<section class="glass card"><h2 class="card-h-ico"><span class="h-ico" aria-hidden="true">' + ICONS["plan"] + '</span>今日计划</h2>' + introHTML("plan", "home-entry-intro") + '<div id="homeTodos">' + homeTodayHTML() + "</div>" +
              '<div style="margin-top:12px"><button type="button" class="btn ghost sm" data-action="goto" data-page="plan">管理今日计划</button></div></section>' +
            '<section class="glass card"><h2 class="card-h-ico"><span class="h-ico" aria-hidden="true">' + ICONS["pen"] + '</span>快速备忘</h2><p class="hint">随手记一句。</p>' +
              '<div class="memo-row"><input id="memoInput" type="text" placeholder="比如：下午去打印资料" maxlength="200" />' +
              '<button type="button" class="btn" data-action="memo-add">记下</button></div>' +
              '<div id="homeMemos" style="margin-top:8px">' + homeMemosHTML() + "</div></section>" +
          "</div>" +
          foldSectionHTML("home-week", "本周总结", weekFoldText(),
            '<div data-test="weekly-summary">' + weekSummaryHTML() + portraitHTML() + "</div>", "margin-bottom:10px;padding-top:12px;padding-bottom:12px") +
          foldSectionHTML("home-more", "更多", "4 个模块摘要 · 今天的状态",
            '<div class="grid3 home-bento">' +
              sumCard("info", "radar", "最近的竞赛 / 考研信息", infoInner) +
              sumCard("health", "fit", "运动与饮食", healthInner) +
              sumCard("game", "game", "本周游戏时间", gameInner) +
              sumCard("resource", "cap", "最新学习资料", resInner) +
            '</div><div style="margin-top:14px">' + moodCardHTML() + "</div>", "margin-top:6px;padding-top:12px;padding-bottom:12px") +
          '<div style="margin-top:6px">' + attentionHTML() + "</div>";
      }

      /* ================= 今日计划（Phase 2） ================= */
      /* E12 月视图日历：点某天只看当天待办；有待办的日期下 1 个 6px 圆点 */
      function calendarHTML(){
        var base = ui.planMonth ? parseD(ui.planMonth) : new Date();
        var y = base.getFullYear(), mo = base.getMonth();
        var first = new Date(y, mo, 1);
        var startOffset = (first.getDay() + 6) % 7; /* 周一起 */
        var start = new Date(y, mo, 1 - startOffset);
        var withTodo = {};
        liveList("todos").forEach(function(t){ withTodo[t.date] = true; });
        var h = '<div class="cal-head"><button type="button" class="btn ghost sm" data-action="cal-nav" data-d="-1">← 上月</button>' +
          '<span class="cal-title">' + y + " 年 " + (mo + 1) + ' 月</span>' +
          '<button type="button" class="btn ghost sm" data-action="cal-nav" data-d="1">下月 →</button></div>';
        h += '<div class="cal-grid">' + ["一","二","三","四","五","六","日"].map(function(w){ return '<span class="cal-wd">周' + w + "</span>"; }).join("");
        for(var i = 0; i < 42; i++){
          var d = new Date(start); d.setDate(start.getDate() + i);
          var ds = dateStr(d);
          var cls = "cal-d" + (d.getMonth() !== mo ? " dim" : "") + (ds === todayStr() ? " today" : "") + (ds === ui.planSel ? " sel" : "");
          h += '<button type="button" class="' + cls + '" data-action="cal-day" data-date="' + ds + '">' + d.getDate() +
            (withTodo[ds] ? '<span class="cdot"></span>' : "") + "</button>";
        }
        return h + "</div>";
      }
      function renderPlan(){
        var today = todayStr();
        var sel = ui.planSel || today;
        var tList = todosFor(sel);
        var doneCount = tList.filter(function(t){ return t.done; }).length;
        var overdue = DB.todos.filter(function(t){ return !t.done && !t.deleted_at && t.date < today; })
          .sort(function(a,b){ return a.date < b.date ? -1 : 1; });
        var future = DB.todos.filter(function(t){ return !t.deleted_at && t.date > today; })
          .sort(function(a,b){ return a.date < b.date ? -1 : 1; });
        var h = headHTML("今日计划", "点日期只看当天。",
          '<button type="button" class="btn" data-action="todo-add">＋ 添加待办</button>') + introHTML("plan");
        h += '<div class="stack">';
        h += '<section class="glass card">' + calendarHTML() + "</section>";
        h += pomoCardHTML();
        h += badgeWallHTML();
        h += photoWallHTML();
        h += focusStatsCardHTML();
        h += goalCardHTML();
        h += habitCardHTML();
        if(overdue.length){
          h += '<section class="glass card"><h2>已过期未完成（置顶）</h2><p class="hint">之前没做完的，先处理或者删掉。</p>' +
            overdue.map(function(t){ return todoRow(t, true); }).join("") + "</section>";
        }
        var sdObj = parseD(sel);
        h += '<section class="glass card"><h2>' + (sel === today ? "今天" : esc(fmtDate(sel))) + " · " + (sdObj.getMonth()+1) + "月" + sdObj.getDate() + "日 · " + tList.length + " 条，已完成 " + doneCount + " 条</h2>" +
          '<div class="ana-advice" style="margin:2px 0 8px" data-test="fb-todo">' + esc(todoFeedback()) + '</div>' +
          '<div style="margin:2px 0 8px"><button type="button" class="btn ghost sm" data-action="todo-group-add">＋ 新建分组</button></div>';
        if(!tList.length) h += emptyActionHTML(sel === today ? "今天还没有安排，先记一件最重要的事吧。" : "这一天还没有安排。", "记一件", "todo-add");
        h += planTodayListHTML(tList);
        h += "</section>";
        if(future.length){
          h += foldSectionHTML("plan-future", "以后再做", future.length + " 条",
            future.map(function(t){ return todoRow(t, true); }).join(""), "");
        }
        return h + "</div>";
      }

      /* ================= 数据分析助手（E13–E15 共用） ================= */
      function weekDates(offset){
        var wr = weekRange();
        var out = [];
        for(var i = 0; i < 7; i++){
          var d = new Date(wr.start); d.setDate(wr.start.getDate() + i + (offset || 0) * 7);
          out.push(dateStr(d));
        }
        return out;
      }
      /* E13：7 日条固定 7 段等宽（每天一段），有记录的日子着色、没记录的日子留空（透出轨道色）；
         每段色值收进 token 块，按 data-ana="0..6" 重定义 --honey，行内只写 var(--honey) */
      function stackBarHTML(values){
        return '<div class="stackbar">' + values.map(function(v, i){
          return '<span data-ana="' + (i % 7) + '" style="flex:1 1 0;background:' + (v > 0 ? "var(--honey)" : "transparent") + '"></span>';
        }).join("") + "</div>";
      }
      function stackLabHTML(){
        return '<div class="stacklab">' + ["周一","周二","周三","周四","周五","周六","周日"].map(function(w){ return "<span>" + w + "</span>"; }).join("") + "</div>";
      }
      function cmpText(cur, last, unit){
        if(!last) return cur ? "上周无记录" : "上周无记录，本周也还没有";
        var diff = cur - last;
        if(diff === 0) return "和上周一样";
        return diff > 0 ? "比上周多 " + diff + unit : "比上周少 " + (-diff) + unit;
      }
      /* v26 每周反馈与总结（方案 C）：只读本地记录算本周（周一到周日，与 weekRange 一致），
         不登录、不新增采集、不改数据结构；只陈述、不评判；上周没数据就不显示对比。 */
      function cmpPart(cur, last, fmtDiff){
        if(!last) return "";
        var diff = cur - last;
        if(diff === 0) return "，和上周一样";
        return diff > 0 ? "，比上周多 " + fmtDiff(diff) : "，比上周少 " + fmtDiff(-diff);
      }
      function fmtAvgHours(mins){
        var h = Math.round(mins / 6) / 10;
        return (h % 1 === 0 ? h.toFixed(0) : h.toFixed(1)) + " 小时";
      }
      function fmtSleepDiff(mins){
        var a = Math.abs(mins);
        if(a === 30) return "半小时";
        if(a >= 60) return fmtAvgHours(a);
        return a + " 分钟";
      }
      function weekStats(){
        var days = weekDates(0), lastDays = weekDates(-1);
        function inD(ds, d){ return ds.indexOf(d) >= 0; }
        var wk = liveList("workouts").filter(function(w){ return inD(days, w.date); });
        var wkLast = liveList("workouts").filter(function(w){ return inD(lastDays, w.date); });
        var wkMin = wk.reduce(function(s, w){ return s + (+w.duration || 0); }, 0);
        var meals = liveList("meals").filter(function(m){ return inD(days, m.date); });
        var mealsLast = liveList("meals").filter(function(m){ return inD(lastDays, m.date); });
        var mealDays = {};
        meals.forEach(function(m){ mealDays[m.date] = 1; });
        var sleeps = (DB.sleeps || []).filter(function(s){ return !s.deleted_at && inD(days, s.date); });
        var sleepsLast = (DB.sleeps || []).filter(function(s){ return !s.deleted_at && inD(lastDays, s.date); });
        function avgMin(list){ return list.length ? list.reduce(function(s, x){ return s + (+x.durationMin || 0); }, 0) / list.length : null; }
        var done = liveList("todos").filter(function(t){ return t.done && inD(days, t.date); });
        var doneLast = liveList("todos").filter(function(t){ return t.done && inD(lastDays, t.date); });
        var gameMin = 0, gameMinLast = 0;
        var dayGame = {};
        liveList("games").forEach(function(g){ (g.sessions || []).forEach(function(s){
          if(inD(days, s.date)){ gameMin += (+s.minutes || 0); dayGame[s.date] = (dayGame[s.date] || 0) + 1; }
          if(inD(lastDays, s.date)) gameMinLast += (+s.minutes || 0);
        }); });
        var perDay = days.map(function(ds){
          var n = 0, kinds = [];
          var w = wk.filter(function(x){ return x.date === ds; }).length; if(w){ n += w; kinds.push("运动"); }
          var m = meals.filter(function(x){ return x.date === ds; }).length; if(m){ n += m; kinds.push("饮食"); }
          var s = sleeps.filter(function(x){ return x.date === ds; }).length; if(s){ n += s; kinds.push("睡眠"); }
          var t = done.filter(function(x){ return x.date === ds; }).length; if(t){ n += t; kinds.push("待办"); }
          var g = dayGame[ds] || 0; if(g){ n += g; kinds.push("游戏"); }
          return { date: ds, count: n, kinds: kinds };
        });
        var total = perDay.reduce(function(s, d){ return s + d.count; }, 0);
        return { days: days, wkCnt: wk.length, wkMin: wkMin, wkCntLast: wkLast.length,
          mealCnt: meals.length, mealDays: Object.keys(mealDays).length, mealCntLast: mealsLast.length,
          sleepAvg: avgMin(sleeps), sleepAvgLast: avgMin(sleepsLast),
          todoDone: done.length, todoDoneLast: doneLast.length,
          gameMin: gameMin, gameMinLast: gameMinLast,
          perDay: perDay, total: total };
      }
      function fitnessFeedback(){
        var st = weekStats();
        if(!st.wkCnt) return "这周还没运动" + (st.wkCntLast ? "，比上周少 " + st.wkCntLast + " 次。" : "。");
        return "这周运动 " + st.wkCnt + " 次、共 " + fmtDur(st.wkMin) + cmpPart(st.wkCnt, st.wkCntLast, function(d){ return d + " 次"; }) + "。";
      }
      function foodFeedback(){
        var st = weekStats();
        if(!st.mealCnt) return "这周还没记三餐" + (st.mealCntLast ? "，比上周少 " + st.mealCntLast + " 顿。" : "。");
        return "这周记了 " + st.mealCnt + " 顿三餐" + cmpPart(st.mealCnt, st.mealCntLast, function(d){ return d + " 顿"; }) + "。";
      }
      function sleepFeedback(){
        var st = weekStats();
        if(st.sleepAvg === null) return "这周还没记睡眠。";
        var diff = Math.round(st.sleepAvg) - 420;
        var s = "这周平均睡 " + fmtAvgHours(st.sleepAvg);
        if(diff === 0) s += "，正好 7 小时";
        else s += "，比 7 小时" + (diff > 0 ? "多 " : "少 ") + fmtSleepDiff(diff);
        if(st.sleepAvgLast !== null){
          var d2 = Math.round(st.sleepAvg - st.sleepAvgLast);
          if(d2 === 0) s += "；和上周一样";
          else s += "；比上周" + (d2 > 0 ? "多 " : "少 ") + fmtSleepDiff(d2);
        }
        return s + "。";
      }
      function todoFeedback(){
        var st = weekStats();
        if(!st.todoDone) return "这周还没完成待办" + (st.todoDoneLast ? "，比上周少 " + st.todoDoneLast + " 件。" : "。");
        return "这周完成了 " + st.todoDone + " 件待办" + cmpPart(st.todoDone, st.todoDoneLast, function(d){ return d + " 件"; }) + "。";
      }
      function gameFeedback(){
        var st = weekStats();
        if(!st.gameMin) return "这周还没记游戏时长" + (st.gameMinLast ? "，比上周少 " + fmtDur(st.gameMinLast) + "。" : "。");
        return "这周玩了 " + fmtDur(st.gameMin) + cmpPart(st.gameMin, st.gameMinLast, function(d){ return fmtDur(d); }) + "。";
      }
      function weekSummaryHTML(){
        var st = weekStats();
        var wr = weekRange();
        var range = (wr.start.getMonth() + 1) + "月" + wr.start.getDate() + "日 – " + (wr.end.getMonth() + 1) + "月" + wr.end.getDate() + "日";
        var h = '<p class="hint">' + esc(range) + ' · 周一到周日，只算你记下来的。</p>';
        if(!st.total){
          h += '<div class="empty" style="padding:12px">本周还没有记录</div>';
          return h;
        }
        h += '<div style="display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13.5px;margin:12px 0 4px">' +
          '<span>运动 <b>' + st.wkCnt + ' 次 · ' + esc(fmtDur(st.wkMin)) + '</b></span>' +
          '<span>饮食 <b>' + st.mealDays + ' 天</b></span>' +
          '<span>睡眠 <b>' + (st.sleepAvg === null ? "—" : "平均 " + esc(fmtAvgHours(st.sleepAvg))) + '</b></span>' +
          '<span>待办 <b>完成 ' + st.todoDone + ' 件</b></span>' +
          '<span>游戏 <b>' + esc(fmtDur(st.gameMin)) + '</b></span></div>';
        var active = st.perDay.filter(function(d){ return d.count > 0; });
        var best = active[0], worst = active[0];
        active.forEach(function(d){ if(d.count > best.count) best = d; if(d.count <= worst.count) worst = d; });
        var wd = ["周一","周二","周三","周四","周五","周六","周日"];
        var bi = st.days.indexOf(best.date);
        h += '<p style="margin:8px 0 0;font-size:13px;color:var(--text2)" data-test="weekly-best">最充实：' + wd[bi] + '（' + esc(fmtDate(best.date)) + '），' + esc(best.kinds.join("、")) + '一共记了 ' + best.count + ' 条。</p>';
        if(active.length === 1){
          h += '<p style="margin:6px 0 0;font-size:13px;color:var(--text2)" data-test="weekly-worst">其他 6 天还没有记录。</p>';
        } else {
          var wi = st.days.indexOf(worst.date);
          h += '<p style="margin:6px 0 0;font-size:13px;color:var(--text2)" data-test="weekly-worst">最少：' + wd[wi] + '（' + esc(fmtDate(worst.date)) + '），只记了 ' + worst.count + ' 条。</p>';
        }
        return h;
      }
      /* v32 本周总结折叠头上的一行小结（收起态也能看到本周关键数） */
      function weekFoldText(){
        var st = weekStats();
        if(!st.total) return "本周还没有记录";
        return "运动 " + st.wkCnt + " 次" + (st.sleepAvg === null ? "" : " · 睡眠平均 " + esc(fmtAvgHours(st.sleepAvg)));
      }
      function fitnessAnaHTML(all){
        var days = weekDates(0), lastDays = weekDates(-1);
        function sumDays(ds){ return all.filter(function(w){ return ds.indexOf(w.date) >= 0; }).reduce(function(s,w){ return s + (+w.duration || 0); }, 0); }
        function cntDays(ds){ return all.filter(function(w){ return ds.indexOf(w.date) >= 0; }).length; }
        var total = sumDays(days), last = sumDays(lastDays), cnt = cntDays(days);
        var perDay = days.map(function(ds){ return all.filter(function(w){ return w.date === ds; }).reduce(function(s,w){ return s + (+w.duration || 0); }, 0); });
        var recent = all.slice().sort(function(a,b){ return b.createdAt - a.createdAt; }).slice(0, 4);
        var advice = cnt < 3
          ? "本周只练了 " + cnt + " 次，差 " + (3 - cnt) + " 次才到每周 3 次的目标。"
          : "本周已练 " + cnt + " 次，达到每周 3 次的目标，继续保持。";
        var pct = last ? Math.round((total - last) / last * 100) : null;
        var sub = !last ? "上周无记录" : (pct === 0 ? "与上周持平" : "与上周比 " + (pct > 0 ? "+" : "") + pct + "%（" + cmpText(total, last, " 分钟") + "）");
        return '<section class="glass card" style="margin-bottom:14px"><h2>本周运动分析</h2>' +
          '<div class="ana-num">' + esc(fmtDur(total)) + '</div><div class="ana-sub">本周运动总时长 · ' + esc(sub) + "</div>" +
          stackBarHTML(perDay) + stackLabHTML() +
          (recent.length ? '<div style="margin-top:10px">' + recent.map(function(w){
            return '<div class="top3-row"><span>' + esc(w.type) + '</span><span style="color:var(--text2)">' + esc(fmtDate(w.date)) + " · " + (+w.duration || 0) + " 分钟</span></div>";
          }).join("") + "</div>" : '<div class="empty" style="padding:12px">还没有运动记录。</div>') +
          '<div class="ana-advice">' + esc(advice) + '</div>' +
          '<div class="ana-advice" data-test="fb-fitness">' + esc(fitnessFeedback()) + "</div></section>";
      }
      function foodAnaHTML(){
        var all = liveList("meals");
        var days = weekDates(0), lastDays = weekDates(-1);
        var week = all.filter(function(m){ return days.indexOf(m.date) >= 0; });
        var lastCnt = all.filter(function(m){ return lastDays.indexOf(m.date) >= 0; }).length;
        var perDay = days.map(function(ds){ return all.filter(function(m){ return m.date === ds; }).length; });
        var pct = week.length ? Math.round(week.length / 21 * 100) : 0;
        var sub = !lastCnt ? "上周无记录" : (week.length === lastCnt ? "和上周打卡一样多" : (week.length > lastCnt ? "比上周多打卡 " + (week.length - lastCnt) + " 顿" : "比上周少打卡 " + (lastCnt - week.length) + " 顿"));
        var freq = {};
        week.forEach(function(m){ freq[m.content] = (freq[m.content] || 0) + 1; });
        var top = Object.keys(freq).map(function(k){ return [k, freq[k]]; }).sort(function(a,b){ return b[1] - a[1]; }).slice(0, 3);
        var byMeal = { "早餐":0, "午餐":0, "晚餐":0 };
        week.forEach(function(m){ if(byMeal[m.meal] != null) byMeal[m.meal]++; });
        var least = ["早餐","午餐","晚餐"].sort(function(a,b){ return byMeal[a] - byMeal[b]; })[0];
        var advice = week.length ? least + "只记了 " + byMeal[least] + " 次，漏得最多。" : "本周还没记三餐，先记一顿早餐吧。";
        return '<section class="glass card" style="margin-bottom:14px"><h2>本周饮食分析</h2>' +
          '<div class="ana-num">' + week.length + "<small>/21</small> " + pct + '%</div><div class="ana-sub">本周三餐打卡率 · ' + esc(sub) + "</div>" +
          stackBarHTML(perDay) + stackLabHTML() +
          '<div style="margin-top:10px;font-size:13px;font-weight:700">本周最常吃 Top 3</div>' +
          (top.length ? top.map(function(x){ return '<div class="top3-row"><span>' + esc(x[0]) + '</span><span style="color:var(--text2)">' + x[1] + " 次</span></div>"; }).join("") : '<div class="empty" style="padding:12px">本周还没有饮食记录。</div>') +
          '<div class="ana-advice">' + esc(advice) + '</div>' +
          '<div class="ana-advice" data-test="fb-food">' + esc(foodFeedback()) + "</div></section>";
      }
      function gameAnaHTML(){
        var days = weekDates(0), lastDays = weekDates(-1);
        var perDay = [0,0,0,0,0,0,0], lastTotal = 0, byGame = {}, gameByName = {};
        liveList("games").forEach(function(g){
          if(!gameByName[g.name]) gameByName[g.name] = g;
          (g.sessions || []).forEach(function(s){
            var di = days.indexOf(s.date);
            if(di >= 0){ perDay[di] += (+s.minutes || 0); byGame[g.name] = (byGame[g.name] || 0) + (+s.minutes || 0); }
            if(lastDays.indexOf(s.date) >= 0) lastTotal += (+s.minutes || 0);
          });
        });
        var total = perDay.reduce(function(s,v){ return s + v; }, 0);
        var maxDay = Math.max.apply(null, perDay.concat([0]));
        var sub = !lastTotal ? "上周无记录" : cmpText(total, lastTotal, " 分钟");
        var top = Object.keys(byGame).map(function(k){ return [k, byGame[k]]; }).sort(function(a,b){ return b[1] - a[1]; }).slice(0, 3);
        var advice = maxDay > 120
          ? "单日最长 " + fmtDur(maxDay) + "，已超过 2 小时的提醒线。"
          : (total ? "单日最长 " + fmtDur(maxDay) + "，在 2 小时提醒线内。" : "本周还没记游戏时长。");
        return '<section class="glass card" style="margin-bottom:0"><h2>时长总览</h2>' +
          '<div class="ana-num">' + esc(fmtDur(total)) + '</div><div class="ana-sub">本周游戏总时长 · ' + esc(sub) + "</div>" +
          stackBarHTML(perDay) + stackLabHTML() +
          '<div style="margin-top:10px;font-size:13px;font-weight:700">最常玩 Top 3</div>' +
          (top.length ? top.map(function(x){ return '<div class="top3-row"><span class="top3-left">' + gameIconHTML(gameByName[x[0]] || { name: x[0] }, true) + "<span>" + esc(x[0]) + '</span></span><span style="color:var(--text2)">' + esc(fmtDur(x[1])) + "</span></div>"; }).join("") : '<div class="empty" style="padding:12px">本周还没有游戏时长记录。</div>') +
          '<div class="ana-advice">' + esc(advice) + '</div>' +
          '<div class="ana-advice" data-test="fb-game">' + esc(gameFeedback()) + "</div></section>";
      }


      /* ================= 聊天式问答小助手（健身 / 饮食 / 睡眠，本地问答库，不联网） =================
         微信风格：小助手消息在左带头像、自己的消息在右、底部输入框＋发送按钮。
         范围卡死：只回答健身、饮食和睡眠三方面的问题；别的问法匹配不到任何关键词时，
         统一回固定句 QA_REFUSE。内容只写通用知识，不给诊断、不开药方、不写医疗建议。
         形象：3 个 3D 卡通人物形象，存在 DB.qaAvatar；对话历史存在 DB.qaChat。 */
      var QA_REFUSE = "我只回答健身、饮食和睡眠方面的问题。";
      var FIT_QA = [
        { q:"运动前热身要做多久？", k:["热身"], a:"一般 5–10 分钟就够了，先把全身活动开：慢跑或原地踏步 3–5 分钟，再做几个动态拉伸，比如开合跳、手臂绕环、弓步走。热身不是越久越好，身体微微发热、出一点汗就可以了。" },
        { q:"跑步时怎么呼吸？", k:["跑步","呼吸"], a:"用鼻子吸气、嘴巴呼气，节奏跟着脚步走，比如跑三步吸气、跑两步呼气。刚开始跑觉得喘是正常的，把速度放慢到还能完整说一句话的程度，再慢慢提速。" },
        { q:"每周运动几次合适？", k:["每周","几次","频率"], a:"对大学生来说，每周 3–5 次、每次 30 分钟左右是比较常见的安排。关键是规律：每周固定几天动起来，比某一天猛练两小时再躺一周要好。" },
        { q:"练完第二天肌肉酸痛正常吗？", k:["酸痛","肌肉酸"], a:"刚开始练或者换了新动作，第二天有点酸痛比较常见，一般 2–3 天会自己缓解。这几天可以做点轻活动，比如散步、慢走，帮助恢复。如果疼痛很尖锐、或者一周还没好，就先停下来休息。" },
        { q:"深蹲怎么做才标准？", k:["深蹲"], a:"双脚与肩同宽站稳，脚尖微微向外；下蹲时膝盖顺着脚尖方向走，别往里扣；蹲到大腿接近和地面平行就可以，腰背保持挺直。刚开始不加重量，先把动作做稳，再慢慢加。" },
        { q:"俯卧撑做不起来怎么办？", k:["俯卧撑"], a:"先从简单的开始：跪姿俯卧撑，或者双手撑在桌子、台阶上做上斜俯卧撑。能标准地做 10 个之后，再试标准俯卧撑。动作比个数重要，塌腰、撅屁股都算没做到位。" },
        { q:"休息日完全不动吗？", k:["休息","休息日"], a:"休息日不用完全躺着，散步、拉伸、慢走这种轻活动都可以，还能帮肌肉恢复。真正的意思是别在休息日上大强度，让身体有时间缓过来。" },
        { q:"空腹运动可以吗？", k:["空腹"], a:"轻量运动比如散步、慢跑，空腹一般没问题；但要做力量训练或者跑比较久，最好提前 1–2 小时吃点东西，比如香蕉、面包。运动时头晕、心慌就停下来，别硬撑。" },
        { q:"运动后多久可以吃饭？", k:["运动后","练后","多久吃饭"], a:"运动后 30 分钟到 1 小时吃正餐比较常见，练完先喝点水、缓一缓再吃。练后这顿可以多吃点主食和蛋白质，比如米饭加鸡蛋、鸡肉。" },
        { q:"力量训练和跑步哪个先做？", k:["力量","先做","顺序"], a:"看目标：想长力气、练肌肉就先做力量，再跑步；想提高跑步成绩就先跑，再练力量。同一天两个都做，总时长别拉太长，留点体力。" },
        { q:"新手从什么运动开始？", k:["新手","开始","入门"], a:"从走路、慢跑、跳绳、俯卧撑、深蹲这些不用器械的开始，每次 20–30 分钟，一周 3 次。先养成习惯，再慢慢加量、加花样。" },
        { q:"跑步膝盖疼怎么办？", k:["膝盖","膝盖疼"], a:"先停下来休息几天，别带伤继续跑；检查一下跑鞋合不合脚、跑量是不是加得太快。疼痛持续不退、或者走路也疼，就去校医院看看，别自己硬扛。" },
        { q:"运动多久才能看到效果？", k:["多久","效果","见效"], a:"体能和精神状态一般 2–4 周会有感觉，体型变化通常要 6–8 周以上，而且跟饮食、睡眠一起才明显。别只盯着体重秤，精力变好、睡得香也是效果。" },
        { q:"运动前要拉伸吗？", k:["拉伸"], a:"运动前做动态拉伸（活动关节、摆腿、转体），运动后做静态拉伸（每个动作保持 15–30 秒）。运动前别长时间抻着不动，那样反而容易没劲。" },
        { q:"每天运动多长时间好？", k:["多长时间","时长","每天"], a:"一般每次 30–60 分钟比较合适，包括热身和拉伸。时间不够的话，哪怕 15–20 分钟也比不动强；时间太多、练到特别累，反而第二天不想动了。" },
        { q:"器械和自重训练怎么选？", k:["器械","自重","哑铃"], a:"宿舍、操场没器械就做自重：俯卧撑、深蹲、平板支撑；学校健身房有器械，可以用哑铃、杠铃慢慢加重量。两种都能练，选自己方便坚持的。" },
        { q:"运动时要喝水吗？", k:["喝水","补水","运动喝水"], a:"要喝，少量多次，别等渴了才猛灌。运动前喝一小杯，运动中每 15–20 分钟喝几口，运动后慢慢补。一次运动不到 1 小时，白开水就够了。" },
        { q:"遇到平台期怎么办？", k:["平台期","没进步"], a:"先看看是不是练得太单一了：换个动作、加一点重量、或者把跑步换成骑行、游泳。也可以先减量休息一周再回来，身体缓过来反而容易突破。" }
      ];
      var FOOD_QA = [
        { q:"每天需要多少蛋白质？", k:["蛋白质"], a:"一般大学生每天每公斤体重吃 1–1.2 克左右就够了，比如 60 公斤就是 60–70 克。鸡蛋、牛奶、鸡肉、鱼、豆腐都是常见的蛋白质来源，三餐里每顿都有一点，比一顿猛吃一堆要好。" },
        { q:"减肥要少吃多少热量？", k:["热量","减肥","减重"], a:"减肥靠的是每天吃的比消耗的少一点，一般每天少吃 300–500 大卡比较温和，比如少喝一杯奶茶、主食少盛小半碗。别一下子砍太多，饿得受不了反而坚持不下去。" },
        { q:"运动前吃什么好？", k:["练前","运动前吃","前吃","吃什么"], a:"运动前 1–2 小时吃点好消化的主食，比如面包、香蕉、燕麦，垫垫肚子就行。别吃太油、太饱，跑起来容易胃不舒服；时间不够就吃根香蕉。" },
        { q:"运动后吃什么好？", k:["练后","运动后吃","后吃","吃什么"], a:"运动后 1 小时内吃点主食加蛋白质，比如米饭配鸡蛋、鸡肉，或者牛奶加面包。练完光喝水不吃饭，肌肉恢复会慢一些。" },
        { q:"每天要喝多少水？", k:["喝水","多少水","补水","每天喝"], a:"一般每天 1500–2000 毫升，大概 3–4 瓶矿泉水；运动多、出汗多就再多喝点。别等渴了才喝，宿舍桌上放个水杯，想到就喝两口。" },
        { q:"想增重应该怎么吃？", k:["增重","太瘦"], a:"增重也要慢慢来：每顿主食多加小半碗，正餐之间加一顿加餐，比如牛奶加鸡蛋、面包加花生酱。光吃零食、喝饮料增重，长的大多是脂肪，不如正餐吃扎实。" },
        { q:"减重主食吃什么好？", k:["主食","减重主食"], a:"可以把一半白米饭换成糙米、燕麦、玉米、红薯这些粗粮，饱腹感更强，同样一碗更耐饿。主食不是敌人，不吃主食反而容易饿了乱吃零食。" },
        { q:"晚上饿了能吃夜宵吗？", k:["夜宵","晚上饿"], a:"真饿了可以吃，但选清淡好消化的：牛奶、鸡蛋、一点水果，别吃烧烤、泡面、炸鸡。吃完别马上躺下，隔半小时再睡。" },
        { q:"外卖怎么选健康一点？", k:["外卖"], a:"点菜优先选清蒸、白灼、炖煮的，少选油炸、红烧；米饭让商家少盛点，汤和饮料少喝。麻辣烫可以多点蔬菜、豆腐、鸡蛋，少点丸子和油炸的。" },
        { q:"早餐吃什么好？", k:["早餐"], a:"早餐有个主食加个蛋白质就不错了，比如包子加鸡蛋、面包加牛奶，再加个水果更好。早上实在没时间，食堂买个鸡蛋、一杯豆浆带走也行，别空腹去上课。" },
        { q:"零食怎么吃不发胖？", k:["零食"], a:"零食选水果、酸奶、坚果、无糖饮料这类，小包装、一次吃一份，别抱着一大包边追剧边吃。饿的时候先喝杯水，等十分钟还饿再吃。" },
        { q:"水果每天吃多少？", k:["水果","维生素"], a:"每天 200–350 克，大概一个苹果加一根香蕉的量。饭后吃或者当加餐都行，果汁代替不了水果，榨汁会丢掉很多膳食纤维。" },
        { q:"奶茶能喝吗？", k:["奶茶","饮料"], a:"偶尔喝没问题，别天天当水喝。一杯全糖奶茶差不多等于一顿饭的热量，还不顶饿；想喝就选三分糖、少加珍珠和奶盖，喝完那顿主食少吃点。" },
        { q:"吃素怎么补蛋白质？", k:["吃素","素食"], a:"吃素也能补够蛋白质：豆腐、豆浆、鸡蛋、牛奶、各种豆子都是来源。每天保证有豆制品和蛋奶，种类吃杂一点，蛋白质基本够用。" },
        { q:"运动饮料要喝吗？", k:["运动饮料"], a:"平时运动不到 1 小时不用喝，白开水就够了；运动超过 1 小时、出汗特别多，才需要运动饮料补点盐分和糖。别把运动饮料当日常饮料喝。" },
        { q:"体重每天波动正常吗？", k:["体重","体重秤"], a:"正常，一天里体重上下浮动 1–2 公斤都很常见，跟吃饭、喝水、上厕所都有关系。看体重最好固定早上起床、上厕所后称，看一周的趋势，别盯着某一天的数字。" },
        { q:"食堂怎么搭配一顿饭？", k:["食堂","搭配"], a:"食堂打饭可以按“一荤一素一半主食”来：一个肉菜、一个青菜、主食吃到七分饱。再加个鸡蛋或者一杯豆浆，蛋白质就差不多了。" },
        { q:"咖啡能天天喝吗？", k:["咖啡"], a:"每天 1–2 杯黑咖啡或拿铁一般没问题，别加太多糖和奶油。下午 3 点之后最好别喝，容易影响晚上睡觉；空腹喝胃不舒服就改成饭后喝。" }
      ];
      /* v27 睡眠问答库（本地问答库，不联网）：只写通用知识，不给诊断、不开药方、不写医疗建议。
         关键词避开通用词（不用“时长”“多长时间”，避免撞上运动时长那条）；每条都带“睡眠/睡”
         相关词，芯片原样提问时靠整句匹配（+3 分）优先命中。 */
      var SLEEP_QA = [
        { q:"睡眠时长多少合适？", k:["睡眠","睡多久","睡几个小时","睡多长"], a:"一般成年人每天 7–9 小时比较合适，大学生 7–8 小时大多够用；白天不困、下午不犯迷糊就是够了，不用非得凑满 9 小时。长期不到 6 小时，白天容易犯困、注意力也差。" },
        { q:"失眠怎么办？", k:["失眠","睡不着"], a:"偶尔睡不着先别焦虑，越想睡越睡不着；可以起来做点安静的事，比如看会儿书、听点轻音乐，等困了再躺回去；白天别补太多觉，晚上更容易困。连续两周以上睡不着、影响白天上课了，就去校医院看看。" },
        { q:"午睡多久好？", k:["午睡"], a:"午睡 20–30 分钟最合适，醒了精神好、下午不困；睡超过 1 小时容易醒了更迷糊，还可能影响晚上入睡。别趴桌子上睡，脖子难受，找个地方躺着或者靠着睡。" },
        { q:"睡前能不能运动？", k:["睡前","运动","跑步"], a:"睡前 1 小时内别做剧烈运动，心跳快了不容易睡着；睡前 2–3 小时运动完反而可能睡得更好。想睡前动一动，做点拉伸、散步这种轻的就行。" },
        { q:"睡前能不能吃东西？", k:["睡前","吃东西","睡前进食"], a:"睡前饿了可以吃点清淡的，比如牛奶、鸡蛋、一点水果；别吃烧烤、泡面、炸鸡这些油腻的，吃完别马上躺下，隔半小时再睡。" },
        { q:"熬夜后怎么补觉？", k:["熬夜","补觉"], a:"熬夜后第二天可以多睡 1–2 小时补回来，但别一觉睡到下午，那样晚上更睡不着；白天补个 30 分钟午觉，晚上按平时时间睡，第二天基本就缓过来了。别靠咖啡硬撑着熬。" }
      ];
      /* v27 睡眠分析：本地规则分析，不是真 AI 模型、没有后端、不联网。
         只用本地已记的睡眠数据（DB.sleeps）：本周平均时长、与 7 小时目标的差、
         与上周对比（上周有数据才比）、就寝时间规律不规律、连续达标天数，再给 1–2 条建议。
         没数据不编数，回固定句。 */
      function sleepAnalysisText(){
        var all = (DB.sleeps || []).filter(function(s){ return !s.deleted_at && (+s.durationMin || 0) > 0; });
        if(!all.length) return "还没有睡眠记录，先记几天再来分析。";
        var st = weekStats();
        var lines = [];
        if(st.sleepAvg === null){
          lines.push("这周还没记睡眠，不过之前一共记了 " + all.length + " 晚。");
        } else {
          var diff = Math.round(st.sleepAvg) - 420;
          var s = "这周平均睡 " + fmtAvgHours(st.sleepAvg);
          if(diff === 0) s += "，正好 7 小时";
          else s += "，比 7 小时" + (diff > 0 ? "多 " : "少 ") + fmtSleepDiff(diff);
          if(st.sleepAvgLast !== null){
            var d2 = Math.round(st.sleepAvg - st.sleepAvgLast);
            if(d2 === 0) s += "；和上周一样";
            else s += "；比上周" + (d2 > 0 ? "多 " : "少 ") + fmtSleepDiff(d2);
          }
          lines.push(s + "。");
        }
        /* 就寝时间规律：取最近 7 条有就寝时间的记录，凌晨 0–3 点按 +24 小时算 */
        var beds = all.filter(function(x){ return x.bedtime; }).slice().sort(function(a,b){ return a.date < b.date ? 1 : -1; }).slice(0, 7);
        function bedMins(list){
          return list.map(function(x){ var p = String(x.bedtime).split(":"); var m = (+p[0] || 0) * 60 + (+p[1] || 0); return m < 180 ? m + 1440 : m; });
        }
        var spread = null;
        if(beds.length >= 2){
          var bm = bedMins(beds);
          spread = Math.max.apply(null, bm) - Math.min.apply(null, bm);
          if(spread <= 60) lines.push("就寝时间比较规律，最近几次都在 1 小时以内。");
          else if(spread <= 120) lines.push("就寝时间有点飘，最近几次前后差了约 " + fmtSleepDiff(spread) + "。");
          else lines.push("就寝时间不太规律，最近几次前后差了 " + fmtSleepDiff(spread) + "。");
        }
        /* 连续达标天数：从今天（没记就从昨天）往回数，每天都睡够 7 小时 */
        var byDate = {};
        all.forEach(function(x){ byDate[x.date] = (byDate[x.date] || 0) + (+x.durationMin || 0); });
        var d0 = new Date(); var cur = dateStr(d0);
        if(!(byDate[cur] >= 420)){ d0.setDate(d0.getDate() - 1); cur = dateStr(d0); }
        var streak = 0;
        while(byDate[cur] >= 420){ streak++; d0.setDate(d0.getDate() - 1); cur = dateStr(d0); }
        if(streak >= 2) lines.push("已经连续 " + streak + " 天睡够 7 小时了，继续保持。");
        /* 建议 1–2 条 */
        var adv = [];
        if(st.sleepAvg !== null && st.sleepAvg < 420) adv.push("最近平均不到 7 小时，试着把就寝时间提前半小时，先坚持一周看看。");
        else if(st.sleepAvg !== null && st.sleepAvg < 480) adv.push("平均在 7 小时上下，刚好达标；想白天更精神，可以再往 8 小时靠一靠。");
        else if(st.sleepAvg !== null) adv.push("睡得挺足，继续保持这个节奏。");
        if(spread !== null && spread > 60) adv.push("就寝时间忽早忽晚，固定一个上床时间，身体更容易形成困意。");
        var badQ = all.slice().sort(function(a,b){ return a.date < b.date ? 1 : -1; }).slice(0, 7).filter(function(x){ return x.quality === "不好"; }).length;
        if(badQ >= 2) adv.push("最近有几晚睡得不好，睡前一小时少看手机、别喝咖啡，试试看。");
        if(adv.length) lines.push("建议：" + adv.slice(0, 2).join(""));
        lines.push("这是按你本地记的睡眠数据算出来的，不是联网的 AI。");
        return lines.join("");
      }
      var QA_BANK = FIT_QA.map(function(it){ return { q: it.q, k: it.k, a: it.a, cat: "fit" }; })
        .concat(FOOD_QA.map(function(it){ return { q: it.q, k: it.k, a: it.a, cat: "food" }; }))
        .concat(SLEEP_QA.map(function(it){ return { q: it.q, k: it.k, a: it.a, cat: "sleep" }; }));
      /* v28 小助手立体卡通人物：3 个 Pixar 风格 3D 渲染人物（256px JPEG，base64 嵌进代码，不新增文件）。
         旧 8 个 emoji 头像退役；DB.qaAvatar 仍存下标（0–2），旧值 0–7 按取余映射过来。 */
      var QA_PEOPLE = [
        { name:"小阳", img:"data:image/jpeg;base64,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" },
        { name:"小暖", img:"data:image/jpeg;base64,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" },
        { name:"阿乐", img:"data:image/jpeg;base64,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" }
      ];
      function qaAvatarIndex(){
        var i = (DB.qaAvatar == null ? 0 : DB.qaAvatar);
        return ((i % QA_PEOPLE.length) + QA_PEOPLE.length) % QA_PEOPLE.length;
      }
      function qaAvatarImg(){
        var p = QA_PEOPLE[qaAvatarIndex()];
        return '<img src="' + p.img + '" alt="' + esc(p.name) + '" draggable="false" />';
      }
      function qaAnswer(query){
        var q = String(query || "").trim();
        if(!q) return { a: "先输入问题，再点「发送」。", item: null };
        if(q.indexOf("分析") >= 0 && (q.indexOf("睡眠") >= 0 || q.indexOf("睡觉") >= 0)){
          return { a: sleepAnalysisText(), item: { q: "分析一下我的睡眠", k: ["分析", "睡眠"], cat: "sleep" } };
        }
        var best = null, bestScore = 0;
        QA_BANK.forEach(function(it){
          var score = 0;
          it.k.forEach(function(kw){ if(q.indexOf(kw) >= 0) score += 2; });
          if(it.q.indexOf(q) >= 0 || q.indexOf(it.q) >= 0) score += 3;
          if(score > bestScore){ bestScore = score; best = it; }
        });
        return bestScore > 0 ? { a: best.a, item: best } : { a: QA_REFUSE, item: null };
      }
      function qaFollowups(item){
        if(!item) return [];
        var out = [];
        QA_BANK.forEach(function(it){
          if(it.q === item.q) return;
          if(it.k.some(function(kw){ return item.k.indexOf(kw) >= 0; })) out.push(it.q);
        });
        if(out.length < 3){
          QA_BANK.forEach(function(it){
            if(it.q === item.q || out.indexOf(it.q) >= 0) return;
            if(it.cat === item.cat) out.push(it.q);
          });
        }
        return out.slice(0, 3);
      }
      var QA_QUICK = ["跑步前要热身多久？","深蹲怎么做才标准？","每天需要多少蛋白质？","运动后吃什么好？","减肥要少吃多少热量？","跑步膝盖疼怎么办？","分析一下我的睡眠"];
      /* v36 梗图风贴纸：白底梗图脸＋狗头/熊猫头特画，内联 SVG 生成（不新增文件、不走 base64 图片）。
         memeImg(key, cls) 返回 <img data-uri>；词一字不动，贴纸只作状态配饰。
         眼睛 e：joy/dot/closed/squint/heart/think/fire/grit/xx/wide/droop/flat/half/star；
         嘴 m：smile/open/small/flat/frown/grin/teeth/soft/wavy/drool；
         附加 x：band/hat/sprout/wind/confetti/steam（头顶）与 tear/sweat/blush/blush2/zzz/milk/bags/drool（脸上）。
         v44（方向C混合）：doge/panda 重画；新增 frog 吉蛙风原创、possum 负鼠风原创（带牢骚小字）；面板 6 张，awkward/think 只退出面板。 */
      var MEME_FACE = {
        beam:    { e:"joy",    m:"open" },
        meh:     { e:"flat",   m:"flat" },
        sad:     { e:"droop",  m:"frown", x:["sweat"] },
        lazy:    { e:"half",   m:"flat" },
        pump:    { e:"fire",   m:"grin",  x:["band"] },
        hungry:  { e:"dot",    m:"drool", x:["drool"] },
        full:    { e:"closed", m:"smile", x:["blush"] },
        awake:   { e:"wide",   m:"flat",  x:["bags"] },
        zzz:     { e:"closed", m:"small", x:["zzz"] },
        happy:   { e:"joy",    m:"smile" },
        laugh:   { e:"joy",    m:"open",  x:["tear"] },
        crylaugh:{ e:"squint", m:"open",  x:["tear"] },
        love:    { e:"heart",  m:"smile", x:["blush"] },
        think:   { e:"think",  m:"flat" },
        awkward: { e:"dot",    m:"grin",  x:["sweat"] },
        sleepy:  { e:"closed", m:"small", x:["zzz"] },
        run:     { e:"dot",    m:"open",  x:["band","wind"] },
        lift:    { e:"grit",   m:"teeth", x:["sweat"] },
        calm:    { e:"closed", m:"soft" },
        eat:     { e:"joy",    m:"open",  x:["blush"] },
        fresh:   { e:"dot",    m:"smile", x:["sprout"] },
        apple:   { e:"dot",    m:"smile", x:["blush2"] },
        milk:    { e:"joy",    m:"smile", x:["milk"] },
        coffee:  { e:"closed", m:"soft",  x:["steam"] },
        tired:   { e:"xx",     m:"wavy" },
        peace:   { e:"closed", m:"soft",  x:["blush"] },
        star:    { e:"star",   m:"open" },
        party:   { e:"joy",    m:"open",  x:["hat","confetti"] },
        doge:    { e:"dot",    m:"smile" },
        panda:   { e:"dot",    m:"smile" },
        frog:    { e:"dot",    m:"smile" },
        possum:  { e:"half",   m:"flat" }
      };
      var MEME_REACT = { happy:"happy", laugh:"laugh", crylaugh:"laugh", love:"love", think:"think", awkward:"awkward", sleepy:"peace", pump:"pump", run:"pump", lift:"pump", calm:"peace", eat:"happy", fresh:"happy", apple:"happy", milk:"happy", coffee:"peace", tired:"peace", peace:"peace", star:"star", party:"party", doge:"doge", panda:"panda", beam:"laugh", meh:"peace", sad:"peace", lazy:"peace", hungry:"eat", full:"happy", awake:"coffee", zzz:"peace", frog:"frog", possum:"possum" };
      function memeHeart(cx, cy, s){
        return '<path d="M' + cx + ' ' + (cy + 4.5*s) + ' C ' + (cx - 8*s) + ' ' + (cy - s) + ' ' + (cx - 3.5*s) + ' ' + (cy - 6.5*s) + ' ' + cx + ' ' + (cy - 2*s) + ' C ' + (cx + 3.5*s) + ' ' + (cy - 6.5*s) + ' ' + (cx + 8*s) + ' ' + (cy - s) + ' ' + cx + ' ' + (cy + 4.5*s) + ' Z" fill="#FF5A5A"/>';
      }
      function memeStar(cx, cy, r){
        var p = [], i, a, rr;
        for(i = 0; i < 10; i++){
          a = -Math.PI/2 + i * Math.PI/5; rr = (i % 2 === 0) ? r : r * 0.45;
          p.push((cx + rr * Math.cos(a)).toFixed(1) + "," + (cy + rr * Math.sin(a)).toFixed(1));
        }
        return '<polygon points="' + p.join(" ") + '" fill="#FFB300" stroke="#262626" stroke-width="1.2" stroke-linejoin="round"/>';
      }
      function memeDrop(cx, cy, s){
        return '<path d="M' + cx + ' ' + (cy - 5*s) + ' C ' + (cx - 3.5*s) + ' ' + (cy - 0.5*s) + ' ' + (cx - 3.5*s) + ' ' + (cy + 2.5*s) + ' ' + cx + ' ' + (cy + 2.5*s) + ' C ' + (cx + 3.5*s) + ' ' + (cy + 2.5*s) + ' ' + (cx + 3.5*s) + ' ' + (cy - 0.5*s) + ' ' + cx + ' ' + (cy - 5*s) + ' Z" fill="#7EC8F7" stroke="#5A9BD4" stroke-width="0.8"/>';
      }
      function memeEyes(e){
        var L = "#262626", W = 3.2;
        var st = 'stroke="' + L + '" stroke-width="' + W + '" stroke-linecap="round" fill="none"';
        if(e === "joy") return '<path d="M16.5 30 Q22 22.5 27.5 30" ' + st + '/><path d="M36.5 30 Q42 22.5 47.5 30" ' + st + '/>';
        if(e === "dot") return '<circle cx="22" cy="28" r="3.2" fill="' + L + '"/><circle cx="42" cy="28" r="3.2" fill="' + L + '"/>';
        if(e === "closed") return '<path d="M17 29 H27" ' + st + '/><path d="M37 29 H47" ' + st + '/>';
        if(e === "squint") return '<path d="M17 29 Q22 25.5 27 29" ' + st + '/><path d="M37 29 Q42 25.5 47 29" ' + st + '/>';
        if(e === "heart") return memeHeart(22, 28, 0.9) + memeHeart(42, 28, 0.9);
        if(e === "think") return '<circle cx="22" cy="29" r="3" fill="' + L + '"/><circle cx="42" cy="26" r="3" fill="' + L + '"/><path d="M37 20 Q42 17 47 20" ' + st + '/>';
        if(e === "fire") return '<path d="M16 22 L28 26" ' + st + '/><path d="M48 22 L36 26" ' + st + '/><circle cx="22" cy="30" r="3" fill="' + L + '"/><circle cx="42" cy="30" r="3" fill="' + L + '"/>';
        if(e === "grit" || e === "xx") return '<path d="M18 24 L26 32 M26 24 L18 32" ' + st + '/><path d="M38 24 L46 32 M46 24 L38 32" ' + st + '/>';
        if(e === "wide") return '<circle cx="22" cy="28" r="5.5" fill="#fff" stroke="' + L + '" stroke-width="2"/><circle cx="22" cy="28" r="2.6" fill="' + L + '"/><circle cx="42" cy="28" r="5.5" fill="#fff" stroke="' + L + '" stroke-width="2"/><circle cx="42" cy="28" r="2.6" fill="' + L + '"/>';
        if(e === "droop") return '<path d="M17 26 Q22 31 27 26" ' + st + '/><path d="M37 26 Q42 31 47 26" ' + st + '/>';
        if(e === "flat") return '<path d="M18 28 H26" ' + st + '/><path d="M38 28 H46" ' + st + '/>';
        if(e === "half") return '<path d="M17 26 H27" ' + st + '/><path d="M37 26 H47" ' + st + '/><circle cx="22" cy="31" r="2" fill="' + L + '"/><circle cx="42" cy="31" r="2" fill="' + L + '"/>';
        if(e === "star") return memeStar(22, 28, 6.5) + memeStar(42, 28, 6.5);
        return '<circle cx="22" cy="28" r="3.2" fill="' + L + '"/><circle cx="42" cy="28" r="3.2" fill="' + L + '"/>';
      }
      function memeMouth(m){
        var L = "#262626", W = 3.2;
        var st = 'stroke="' + L + '" stroke-width="' + W + '" stroke-linecap="round" fill="none"';
        if(m === "smile") return '<path d="M24 40 Q32 48.5 40 40" ' + st + '/>';
        if(m === "open") return '<ellipse cx="32" cy="43" rx="7.5" ry="5.5" fill="#7A3B2E" stroke="' + L + '" stroke-width="2"/><ellipse cx="32" cy="45.5" rx="4" ry="2" fill="#FF8A80"/>';
        if(m === "small") return '<circle cx="32" cy="42" r="2.2" fill="' + L + '"/>';
        if(m === "flat") return '<path d="M26 43 H38" ' + st + '/>';
        if(m === "frown") return '<path d="M24 46 Q32 38.5 40 46" ' + st + '/>';
        if(m === "grin" || m === "teeth") return '<rect x="24" y="39" width="16" height="7" rx="3" fill="#fff" stroke="' + L + '" stroke-width="2"/><line x1="32" y1="39" x2="32" y2="46" stroke="' + L + '" stroke-width="1.5"/>';
        if(m === "soft") return '<path d="M26 41 Q32 45.5 38 41" ' + st + '/>';
        if(m === "wavy") return '<path d="M24 43 Q28 39 32 43 T40 43" ' + st + '/>';
        if(m === "drool") return '<ellipse cx="32" cy="42" rx="4" ry="3" fill="#7A3B2E" stroke="' + L + '" stroke-width="1.8"/>';
        return '<path d="M24 40 Q32 48.5 40 40" ' + st + '/>';
      }
      function memeExtraPre(x){
        var L = "#262626";
        if(x === "band") return '<path d="M6 21 Q32 6 58 21 L58 15 Q32 1 6 15 Z" fill="#FF5A5A" stroke="' + L + '" stroke-width="2" stroke-linejoin="round"/>';
        if(x === "hat") return '<path d="M22 12 L32 1 L42 12 Z" fill="#FF5A5A" stroke="' + L + '" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="2.5" r="2.6" fill="#fff" stroke="' + L + '" stroke-width="1.5"/>';
        if(x === "sprout") return '<path d="M32 7 C26 1 20 2 18 6 C23 8 29 9 32 7 C35 9 41 8 46 6 C44 2 38 1 32 7 Z" fill="#66BB6A" stroke="#2E7D32" stroke-width="1.5" stroke-linejoin="round"/>';
        if(x === "wind") return '<path d="M2 24 H8 M1 32 H7 M2 40 H8" stroke="#B0BEC5" stroke-width="2" stroke-linecap="round" fill="none"/>';
        if(x === "confetti") return '<circle cx="8" cy="12" r="2" fill="#FF5A5A"/><circle cx="56" cy="10" r="2" fill="#42A5F5"/><circle cx="6" cy="48" r="2" fill="#66BB6A"/><circle cx="58" cy="50" r="2" fill="#FFCA28"/>';
        if(x === "steam") return '<path d="M22 8 q2 -3 0 -5 M42 8 q2 -3 0 -5" fill="none" stroke="#90A4AE" stroke-width="2" stroke-linecap="round"/>';
        return "";
      }
      function memeExtraPost(x){
        if(x === "tear") return memeDrop(13, 33, 1) + memeDrop(51, 33, 1);
        if(x === "sweat") return memeDrop(52, 15, 1.1);
        if(x === "blush") return '<ellipse cx="16" cy="38" rx="4.5" ry="3" fill="#FF9EBB" opacity="0.85"/><ellipse cx="48" cy="38" rx="4.5" ry="3" fill="#FF9EBB" opacity="0.85"/>';
        if(x === "blush2") return '<ellipse cx="16" cy="38" rx="5.5" ry="3.5" fill="#FF7A9E" opacity="0.85"/><ellipse cx="48" cy="38" rx="5.5" ry="3.5" fill="#FF7A9E" opacity="0.85"/>';
        if(x === "zzz") return '<path d="M50 5 H58 L50 13 H58" fill="none" stroke="#262626" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 2 H48 L42 8 H48" fill="none" stroke="#262626" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
        if(x === "milk") return '<path d="M32 37 C27 33 21 33 19 37 C23 39 28 39.5 32 37 C36 39.5 41 39 45 37 C43 33 37 33 32 37 Z" fill="#fff" stroke="#262626" stroke-width="1.5" stroke-linejoin="round"/>';
        if(x === "bags") return '<path d="M17 34 Q22 37 27 34" fill="none" stroke="#9E9E9E" stroke-width="2" stroke-linecap="round"/><path d="M37 34 Q42 37 47 34" fill="none" stroke="#9E9E9E" stroke-width="2" stroke-linecap="round"/>';
        if(x === "drool") return memeDrop(38, 50, 0.9);
        return "";
      }
/* v52 表情学抖音风格原创重画：黄豆圆脸/粗描边/表情夸张/配小字/主体占满，
         只学风格（黄豆人、线条小狗的极简圆润、熊猫头配字、Q版贴纸白描边），不搬原图 */
      function memeCap(txt, color){
        return '<text x="32" y="61" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="900" fill="' + (color || "#262626") + '" stroke="#FFFDF6" stroke-width="3" paint-order="stroke" stroke-linejoin="round">' + txt + '</text>';
      }
      function memeSVG(key){
        var L = "#262626";
        if(key === "crylaugh") return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<path d="M7 30 C3 22 2 16 5 12 C9 16 11 23 10 30 Z" fill="#7EC8F7" stroke="#4A90C4" stroke-width="2" stroke-linejoin="round"/>' +
          '<path d="M57 30 C61 22 62 16 59 12 C55 16 53 23 54 30 Z" fill="#7EC8F7" stroke="#4A90C4" stroke-width="2" stroke-linejoin="round"/>' +
          '<circle cx="32" cy="30" r="25" fill="#FFD93B" stroke="' + L + '" stroke-width="3.5"/>' +
          '<ellipse cx="23" cy="17" rx="9" ry="5" fill="#fff" opacity="0.35"/>' +
          '<path d="M15 29 Q21 21 27 29" fill="none" stroke="' + L + '" stroke-width="3.6" stroke-linecap="round"/>' +
          '<path d="M37 29 Q43 21 49 29" fill="none" stroke="' + L + '" stroke-width="3.6" stroke-linecap="round"/>' +
          '<ellipse cx="32" cy="41" rx="10" ry="7.5" fill="#7A3B2E" stroke="' + L + '" stroke-width="2.6"/>' +
          '<ellipse cx="32" cy="44.5" rx="5.5" ry="3" fill="#FF8A80"/>' +
          '<path d="M23 37.5 Q32 41 41 37.5 L41 35 Q32 38 23 35 Z" fill="#fff"/>' +
          '<ellipse cx="15" cy="38" rx="4.5" ry="3" fill="#FF9E57" opacity="0.85"/>' +
          '<ellipse cx="49" cy="38" rx="4.5" ry="3" fill="#FF9E57" opacity="0.85"/>' +
          memeCap("笑死") + '</svg>';
        if(key === "doge") return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<ellipse cx="13" cy="24" rx="7" ry="13" fill="#B07A3F" stroke="' + L + '" stroke-width="3" transform="rotate(14 13 24)"/>' +
          '<ellipse cx="51" cy="24" rx="7" ry="13" fill="#B07A3F" stroke="' + L + '" stroke-width="3" transform="rotate(-14 51 24)"/>' +
          '<circle cx="32" cy="31" r="24" fill="#FFF3DC" stroke="' + L + '" stroke-width="3.5"/>' +
          '<path d="M14 22 Q32 8 50 22 Q44 13 32 13 Q20 13 14 22 Z" fill="#E8B96F"/>' +
          '<circle cx="23" cy="29" r="3.4" fill="' + L + '"/><circle cx="41" cy="29" r="3.4" fill="' + L + '"/>' +
          '<circle cx="24.2" cy="27.8" r="1.2" fill="#fff"/><circle cx="42.2" cy="27.8" r="1.2" fill="#fff"/>' +
          '<path d="M17 22 Q23 19 28 22" fill="none" stroke="' + L + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M36 22 Q41 19 47 22" fill="none" stroke="' + L + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<ellipse cx="32" cy="42" rx="10" ry="7" fill="#fff" stroke="' + L + '" stroke-width="2.2"/>' +
          '<ellipse cx="32" cy="38.5" rx="4.2" ry="3" fill="' + L + '"/>' +
          '<path d="M32 41.5 V44 M32 44 Q28 47 25 45 M32 44 Q36 47 39 45" fill="none" stroke="' + L + '" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M28.5 47 Q32 52 35.5 47 Q35.5 44 32 44 Q28.5 44 28.5 47 Z" fill="#FF8FA3" stroke="' + L + '" stroke-width="1.8" stroke-linejoin="round"/>' +
          '<ellipse cx="16" cy="38" rx="4" ry="2.8" fill="#FFB3C2" opacity="0.9"/>' +
          '<ellipse cx="48" cy="38" rx="4" ry="2.8" fill="#FFB3C2" opacity="0.9"/>' +
          memeCap("汪", "#8A5A1E") + '</svg>';
        if(key === "panda") return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<circle cx="15" cy="14" r="9" fill="' + L + '"/><circle cx="49" cy="14" r="9" fill="' + L + '"/>' +
          '<circle cx="15" cy="14" r="4" fill="#4A4A4A"/><circle cx="49" cy="14" r="4" fill="#4A4A4A"/>' +
          '<circle cx="32" cy="32" r="25" fill="#FFFDF6" stroke="' + L + '" stroke-width="3.5"/>' +
          '<ellipse cx="22" cy="30" rx="6.5" ry="9.5" fill="' + L + '" transform="rotate(18 22 30)"/>' +
          '<ellipse cx="42" cy="30" rx="6.5" ry="9.5" fill="' + L + '" transform="rotate(-18 42 30)"/>' +
          '<circle cx="24" cy="28" r="2.8" fill="#fff"/><circle cx="25" cy="28" r="1.3" fill="' + L + '"/>' +
          '<path d="M37 28 Q41 24.5 45 28" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>' +
          '<ellipse cx="32" cy="40" rx="3.8" ry="2.7" fill="' + L + '"/>' +
          '<path d="M27 47 Q34 50 39 44" fill="none" stroke="' + L + '" stroke-width="2.8" stroke-linecap="round"/>' +
          '<path d="M54 22 C51 16 51 12 53 9 C56 12 57 17 56 22 Z" fill="#7EC8F7" stroke="#4A90C4" stroke-width="1.8" stroke-linejoin="round"/>' +
          '<ellipse cx="16" cy="41" rx="4" ry="2.8" fill="#FFB3C2" opacity="0.85"/>' +
          memeCap("就这？") + '</svg>';
        if(key === "frog") return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<circle cx="20" cy="16" r="8.5" fill="#7BC950" stroke="#2E6B1E" stroke-width="3"/>' +
          '<circle cx="44" cy="16" r="8.5" fill="#7BC950" stroke="#2E6B1E" stroke-width="3"/>' +
          '<ellipse cx="32" cy="37" rx="25" ry="20" fill="#8FD65E" stroke="#2E6B1E" stroke-width="3.5"/>' +
          '<ellipse cx="32" cy="45" rx="14" ry="9" fill="#EAF7D8"/>' +
          '<circle cx="20" cy="16" r="5.6" fill="#fff"/><circle cx="44" cy="16" r="5.6" fill="#fff"/>' +
          '<circle cx="22" cy="14.5" r="2.8" fill="' + L + '"/><circle cx="46" cy="14.5" r="2.8" fill="' + L + '"/>' +
          '<circle cx="23" cy="13.5" r="1" fill="#fff"/><circle cx="47" cy="13.5" r="1" fill="#fff"/>' +
          '<circle cx="27" cy="32" r="1.2" fill="#2E6B1E"/><circle cx="37" cy="32" r="1.2" fill="#2E6B1E"/>' +
          '<path d="M18 39 Q32 50 46 39" fill="none" stroke="' + L + '" stroke-width="3" stroke-linecap="round"/>' +
          '<ellipse cx="14" cy="42" rx="4.2" ry="3" fill="#FF9EBB" opacity="0.8"/>' +
          '<ellipse cx="50" cy="42" rx="4.2" ry="3" fill="#FF9EBB" opacity="0.8"/>' +
          memeCap("呱呱", "#2E6B1E") + '</svg>';
        if(key === "possum") return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<circle cx="21" cy="10" r="4.6" fill="#9E9E9E" stroke="#4A4A4A" stroke-width="2.2"/>' +
          '<circle cx="43" cy="10" r="4.6" fill="#9E9E9E" stroke="#4A4A4A" stroke-width="2.2"/>' +
          '<circle cx="21" cy="10" r="2.2" fill="#F8BBD0"/><circle cx="43" cy="10" r="2.2" fill="#F8BBD0"/>' +
          '<ellipse cx="32" cy="19" rx="15.5" ry="12" fill="#C4C4C4" stroke="#4A4A4A" stroke-width="2.8"/>' +
          '<ellipse cx="32" cy="25.5" rx="7" ry="4.8" fill="#ECECEC" stroke="#4A4A4A" stroke-width="1.8"/>' +
          '<path d="M19 16.5 H27" stroke="' + L + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M37 16.5 H45" stroke="' + L + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<circle cx="23" cy="20" r="1.7" fill="' + L + '"/><circle cx="41" cy="20" r="1.7" fill="' + L + '"/>' +
          '<path d="M19 23 Q23 25.5 27 23" fill="none" stroke="#8A8A8A" stroke-width="1.8" stroke-linecap="round"/>' +
          '<path d="M37 23 Q41 25.5 45 23" fill="none" stroke="#8A8A8A" stroke-width="1.8" stroke-linecap="round"/>' +
          '<ellipse cx="32" cy="23" rx="3" ry="2.3" fill="#F48FB1" stroke="#4A4A4A" stroke-width="1.6"/>' +
          '<path d="M28.5 28.5 H35.5" stroke="#4A4A4A" stroke-width="2.2" stroke-linecap="round"/>' +
          '<ellipse cx="32" cy="40" rx="11" ry="10" fill="#C4C4C4" stroke="#4A4A4A" stroke-width="2.8"/>' +
          '<ellipse cx="32" cy="42" rx="6" ry="6.5" fill="#ECECEC" stroke="#4A4A4A" stroke-width="1.8"/>' +
          '<ellipse cx="20.5" cy="45" rx="3.6" ry="2.7" fill="#9E9E9E" stroke="#4A4A4A" stroke-width="1.8"/>' +
          '<ellipse cx="43.5" cy="45" rx="3.6" ry="2.7" fill="#9E9E9E" stroke="#4A4A4A" stroke-width="1.8"/>' +
          '<ellipse cx="25.5" cy="50" rx="3.2" ry="2" fill="#9E9E9E" stroke="#4A4A4A" stroke-width="1.8"/>' +
          '<ellipse cx="38.5" cy="50" rx="3.2" ry="2" fill="#9E9E9E" stroke="#4A4A4A" stroke-width="1.8"/>' +
          '<rect x="8" y="52" width="48" height="11.5" rx="5.75" fill="#FFFDF6" stroke="#4A4A4A" stroke-width="1.4"/>' +
          '<text x="32" y="60.6" text-anchor="middle" font-family="sans-serif" font-size="9" font-weight="800" fill="#4A4A4A">又搞砸了</text></svg>';
        if(key === "love") return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<circle cx="32" cy="30" r="25" fill="#FFC7D6" stroke="' + L + '" stroke-width="3.5"/>' +
          '<ellipse cx="23" cy="17" rx="9" ry="5" fill="#fff" opacity="0.45"/>' +
          memeHeart(21, 28, 1.15) + memeHeart(43, 28, 1.15) +
          '<ellipse cx="32" cy="42" rx="7.5" ry="5.5" fill="#7A3B2E" stroke="' + L + '" stroke-width="2.4"/>' +
          '<ellipse cx="32" cy="44.5" rx="4" ry="2.2" fill="#FF8A80"/>' +
          '<ellipse cx="15" cy="39" rx="5" ry="3.4" fill="#FF7A9E" opacity="0.9"/>' +
          '<ellipse cx="49" cy="39" rx="5" ry="3.4" fill="#FF7A9E" opacity="0.9"/>' +
          memeHeart(9, 12, 0.55) + memeHeart(55, 10, 0.7) + memeHeart(57, 24, 0.45) +
          memeCap("爱了", "#C2185B") + '</svg>';
        var f = MEME_FACE[key] || MEME_FACE.happy;
        var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<circle cx="32" cy="32" r="27" fill="#FFD93B" stroke="#262626" stroke-width="3.5"/>' +
          '<ellipse cx="23" cy="18" rx="10" ry="5.5" fill="#fff" opacity="0.35"/>';
        (f.x || []).forEach(function(x){ s += memeExtraPre(x); });
        s += memeEyes(f.e) + memeMouth(f.m);
        s += '<ellipse cx="15" cy="39" rx="4.2" ry="2.9" fill="#FF9E57" opacity="0.75"/>' +
             '<ellipse cx="49" cy="39" rx="4.2" ry="2.9" fill="#FF9E57" opacity="0.75"/>';
        (f.x || []).forEach(function(x){ s += memeExtraPost(x); });
        return s + '</svg>';
      }
      function memeImg(key, cls){
        return '<img src="data:image/svg+xml;charset=utf-8,' + encodeURIComponent(memeSVG(key)) + '" class="meme-sticker ' + (cls || "md") + '" alt="" draggable="false" aria-hidden="true">';
      }
      var SLEEP_QUALITY_EMOJI = { "很好":"beam", "一般":"meh", "不好":"sad" };
      function sleepQualityEmoji(q){ return SLEEP_QUALITY_EMOJI[q] ? memeImg(SLEEP_QUALITY_EMOJI[q], "md") : ""; }
      var QA_STICKERS = ["crylaugh","doge","panda","frog","possum","love"]; /* v44 方向C混合：狗头/熊猫头重画，新增吉蛙风/负鼠风原创，保留笑哭/爱心；尴尬/思考退出面板（MEME_FACE 保留，旧消息仍渲染） */
      var QA_CHIP_EMOJI = { "跑步前要热身多久？":"run", "深蹲怎么做才标准？":"lift", "每天需要多少蛋白质？":"milk", "运动后吃什么好？":"eat", "减肥要少吃多少热量？":"fresh", "跑步膝盖疼怎么办？":"tired", "分析一下我的睡眠":"sleepy" };
      function qaChipEmoji(q){
        var k = "";
        if(QA_CHIP_EMOJI[q]) k = QA_CHIP_EMOJI[q];
        else if(q.indexOf("睡") >= 0) k = "sleepy";
        else if(q.indexOf("跑步") >= 0) k = "run";
        else if(q.indexOf("深蹲") >= 0 || q.indexOf("力量") >= 0 || q.indexOf("卧推") >= 0) k = "lift";
        else if(q.indexOf("蛋白") >= 0) k = "milk";
        else if(q.indexOf("吃") >= 0 || q.indexOf("热量") >= 0 || q.indexOf("餐") >= 0) k = "eat";
        else if(q.indexOf("减肥") >= 0 || q.indexOf("体重") >= 0) k = "fresh";
        else if(q.indexOf("膝盖") >= 0) k = "tired";
        else if(q.indexOf("肌肉") >= 0 || q.indexOf("酸痛") >= 0) k = "tired";
        else if(q.indexOf("呼吸") >= 0) k = "calm";
        else if(q.indexOf("热身") >= 0) k = "run";
        else if(q.indexOf("练") >= 0 || q.indexOf("运动") >= 0) k = "pump";
        else k = "happy";
        return memeImg(k, "sm");
      }
      function qaSend(text){
        var q = String(text || "").trim();
        if(!q) return;
        if(!Array.isArray(DB.qaChat)) DB.qaChat = [];
        DB.qaChat.push({ role:"user", text:q, ts:Date.now() });
        ui.qaInput = "";
        ui.qaEmojiOpen = false;
        ui.qaThinking = true;
        save(); render();
        var res = qaAnswer(q);
        setTimeout(function(){
          ui.qaThinking = false;
          if(!Array.isArray(DB.qaChat)) DB.qaChat = [];
          DB.qaChat.push({ role:"bot", text:res.a, follow:qaFollowups(res.item), ts:Date.now() });
          save();
          if(current === "health"){ render(); scrollChatBottom(); }
        }, 600);
      }
      /* v31 表情贴发送：点面板贴纸直接发一条贴纸消息，小助手回一张同类反应贴（不走问答库、不改回答内容） */
      function qaSendSticker(key){
        if(!MEME_FACE[key]) return;
        if(!Array.isArray(DB.qaChat)) DB.qaChat = [];
        DB.qaChat.push({ role:"user", sticker:key, text:"", ts:Date.now() });
        ui.qaThinking = true;
        save(); render();
        var rk = MEME_REACT[key] || "happy";
        setTimeout(function(){
          ui.qaThinking = false;
          if(!Array.isArray(DB.qaChat)) DB.qaChat = [];
          DB.qaChat.push({ role:"bot", sticker:rk, text:"", ts:Date.now() });
          save();
          if(current === "health"){ render(); scrollChatBottom(); }
        }, 600);
      }
      function scrollChatBottom(){
        var log = document.getElementById("chatLog");
        if(log) log.scrollTop = log.scrollHeight;
      }
      function qaShortParts(text){
        var t = String(text || "");
        var m = t.match(/^[^。！？]*[。！？]/);
        if(!m) return { short: t, rest: "" };
        return { short: m[0], rest: t.slice(m[0].length) };
      }
      function qaChatHTML(){
        var h = '<section class="glass card chat-card" style="margin-top:12px" data-test="qa-chat">';
        h += '<div class="chat-head"><span class="chat-avatar" aria-hidden="true">' + qaAvatarImg() + '</span><div style="flex:1 1 auto;min-width:0"><div class="chat-name">小助手</div><div class="chat-sub">只回答健身、饮食和睡眠方面的问题</div></div>' +
          '<button type="button" class="btn ghost sm chat-avatar-btn" style="white-space:nowrap" data-action="qa-avatar-toggle">' + (ui.qaAvatarOpen ? "收起形象" : "换形象") + "</button></div>";
        if(ui.qaAvatarOpen){
          h += '<div class="chat-pick">' + QA_PEOPLE.map(function(p, i){
            return '<span class="chat-pick-item"><button type="button" class="' + (qaAvatarIndex() === i ? "on" : "") + '" data-action="qa-avatar-pick" data-i="' + i + '" aria-label="换成' + p.name + '"><img src="' + p.img + '" alt="" draggable="false" /></button><span class="chat-pick-name">' + p.name + "</span></span>";
          }).join("") + "</div>";
        }
        var msgs = Array.isArray(DB.qaChat) ? DB.qaChat : [];
        h += '<div class="chat-intro">健身、吃饭、睡觉的事都能问，点下面就能问，不用打字。</div>';
        h += '<div class="chat-chips-top"><div class="chat-chips">' + QA_QUICK.map(function(q){
          return '<button type="button" class="chip" data-action="qa-chip" data-q="' + esc(q) + '">' + esc(q) + "</button>"; /* v36：快捷问题 chips 去贴纸，只留文字 */
        }).join("") + "</div></div>";
        h += '<div class="chat-log" id="chatLog">';
        if(!msgs.length && !ui.qaThinking){
          h += '<div class="chat-row"><span class="chat-avatar sm" aria-hidden="true">' + qaAvatarImg() + '</span><div class="chat-bubble">你好，健身、吃饭、睡觉的事都可以问我。' + memeImg("happy", "md") + '</div></div>';
        }
        msgs.forEach(function(m){
          if(m.role === "user"){
            h += '<div class="chat-row me"><div class="chat-bubble">' + (m.sticker ? memeImg(m.sticker, "lg") : esc(m.text)) + "</div></div>";
          } else if(m.sticker){
            h += '<div class="chat-row"><span class="chat-avatar sm" aria-hidden="true">' + qaAvatarImg() + '</span><div class="chat-bubble">' + memeImg(m.sticker, "lg") + "</div></div>";
          } else {
            var bp = qaShortParts(m.text);
            var expanded = ui.qaExpanded && ui.qaExpanded[m.ts];
            var showText = (expanded || !bp.rest) ? m.text : bp.short;
            h += '<div class="chat-row"><span class="chat-avatar sm" aria-hidden="true">' + qaAvatarImg() + '</span><div class="chat-bubble">' + esc(showText) + (bp.rest ? ' <button type="button" class="text-btn chat-expand" data-action="qa-expand" data-ts="' + m.ts + '">' + (expanded ? "收起" : "展开") + "</button>" : "") + "</div></div>";
            if(m.follow && m.follow.length){
              h += '<div class="chat-follow">' + m.follow.map(function(f){
                return '<button type="button" class="chip" data-action="qa-follow" data-q="' + esc(f) + '">' + esc(f) + "</button>"; /* v36：追问 chips 去贴纸，只留文字 */
              }).join("") + "</div>";
            }
          }
        });
        if(ui.qaThinking){
          h += '<div class="chat-row thinking"><span class="chat-avatar sm" aria-hidden="true">' + qaAvatarImg() + '</span><div class="chat-bubble">正在思考…</div></div>';
        }
        h += "</div>";
        if(ui.qaEmojiOpen){
          h += '<div class="chat-emoji-panel" id="qaEmojiPanel" role="group" aria-label="常用表情">' + QA_STICKERS.map(function(k){
            return '<button type="button" class="emoji-btn" data-action="qa-emoji" data-e="' + k + '" aria-label="发送表情">' + memeImg(k, "panel") + "</button>";
          }).join("") + "</div>";
        }
        h += '<div class="chat-input"><button type="button" class="btn ghost emoji-toggle" data-action="qa-emoji-toggle" aria-label="打开表情面板" aria-expanded="' + (ui.qaEmojiOpen ? "true" : "false") + '">' + memeImg("happy", "md") + '</button><input id="qa-chat-input" type="text" placeholder="问问运动、饮食或睡眠的事…" value="' + esc(ui.qaInput || "") + '" maxlength="100" /><button type="button" class="btn" data-action="qa-send">发送</button></div>';
        h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px"><span class="chat-foot">仅供参考，不是医疗建议。</span><button type="button" class="btn ghost sm" data-action="qa-clear">清空对话</button></div>';
        h += "</section>";
        return h;
      }
            /* ================= 小助手页顶头像（2026-12-06） =================
         放在健身与饮食页顶圈出的空处：页标题行下方、“快捷记一笔”上方。
         显示当前选中的形象（跟“换形象”走）；轻浮动＋偶尔摇摆；点头像打招呼，气泡里“去聊聊”跳到聊天卡片。
         不改问答库、聊天逻辑和范围卡死。
         v21（2026-12-06）：气泡常驻招呼语、头像右上角脉冲角标，提醒别人一眼看到小助手。 */
      var QA_HERO_GREETS = [["你好呀！今天想练什么，还是想吃点啥？","happy"],["饿了吗？问我吃什么好～","eat"],["动起来！先记一笔运动吧。","pump"],["跑步前记得热身，问我怎么热身最合适。","run"],["昨晚睡得好吗？问我怎么睡得更香～","sleepy"]];
      var QA_HERO_INVITE = ["健身、吃饭、睡觉的事都可以问我。","think"];
      function qaHeroHTML(){
        var g = (ui.qaHeroGreet == null) ? -1 : ui.qaHeroGreet;
        var h = '<div class="qa-hero" data-test="qa-hero">';
        /* v21 常驻招呼：气泡一直显示在头像旁（圈出的空地）；打招呼时换招呼语，4.5 秒后回到招呼语。 */
        if(g >= 0){
          h += '<div class="qa-hero-bubble"><span>' + esc(QA_HERO_GREETS[g][0]) + " " + memeImg(QA_HERO_GREETS[g][1], "md") + '</span><button type="button" class="text-btn qa-hero-chat" data-action="qa-hero-chat">去聊聊 →</button></div>';
        } else {
          h += '<div class="qa-hero-bubble is-invite"><span>' + esc(QA_HERO_INVITE[0]) + " " + memeImg(QA_HERO_INVITE[1], "md") + '</span><button type="button" class="text-btn qa-hero-chat" data-action="qa-hero-chat">去聊聊 →</button></div>';
        }
        h += '<span class="qa-hero-float"><button type="button" class="qa-hero-avatar" data-action="qa-hero-greet" aria-label="和小助手打招呼" aria-expanded="' + (g >= 0) + '">' + qaAvatarImg() + '<span class="qa-hero-dot" aria-hidden="true"></span></button></span></div>';
        return h;
      }
      /* ================= 第二阶段：今日快讯 / 今日总结（首页顶部） ================= */
      /* v25 首页每日快讯：只读 data.json 的 news 数组（当天国内外重大新闻，来源：每天 08:00 晨报）。
         不再读 DB.infos 的竞赛/考研/保研/视频；news 为空显示“暂无今日重大新闻”，不许回退旧口径。 */
      function todayNews(){
        var t = todayStr();
        return (DB.news || []).filter(function(n){ return n && n.date === t && n.title; });
      }
      function newsHTML(){
        var items = todayNews();
        var open = !!ui.newsOpen;
        var shown = open ? items : items.slice(0, 3);
        var body = items.length ? shown.map(function(it){
          return '<button type="button" class="news-row" data-action="news-open" data-id="' + it.id + '" data-test="news-item"><span class="nc">' + esc(it.source || "晨报") + '</span><span class="nt">' + esc(it.title) + '</span>' + (it.video ? '<span class="news-vbadge" data-test="news-video-badge">▶ 视频</span>' : "") + '<span class="nd">' + esc(it.date || "") + '</span></button>';
        }).join("") : '<p class="hint" data-test="news-empty">暂无今日重大新闻</p>';
        return '<section class="glass card news-card" data-test="news"><div class="news-head"><h2>每日快讯</h2><span class="tag">当天重大新闻 · 晨报</span>' +
          (items.length > 3 ? '<button type="button" class="text-btn" data-action="news-toggle">' + (open ? "收起 ▴" : "展开全部 ▾") + '</button>' : "") + '</div>' + body + '</section>';
      }
      /* v36b 横屏返回兜底：全屏元素若是 B 站 iframe（旧入口），立即退出，避免横屏后回不来 */
      document.addEventListener("fullscreenchange", function(){
        var fe = document.fullscreenElement;
        if(fe && fe.tagName === "IFRAME"){ try{ var p = document.exitFullscreen(); if(p && p.catch) p.catch(function(){}); }catch(e){} }
      });
      /* v36b 全屏播放：点“全屏播放”让视频容器全屏（容器内有常驻返回键）；点左上角“‹ 返回”退出全屏回 App */
      function enterVideoFullscreen(){
        var w = document.getElementById("videoWrap");
        if(!w) return;
        try{
          var p = w.requestFullscreen ? w.requestFullscreen() : (w.webkitRequestFullscreen ? w.webkitRequestFullscreen() : null);
          if(p && p.catch) p.catch(function(){ toast("当前浏览器不支持全屏播放"); });
        }catch(e){ toast("当前浏览器不支持全屏播放"); }
      }
      function bindVideoFullscreen(){
        var vfsBtn = document.getElementById("vfs");
        if(vfsBtn) vfsBtn.addEventListener("click", enterVideoFullscreen);
        var vfsEnter = document.getElementById("vfsEnter");
        if(vfsEnter) vfsEnter.addEventListener("click", enterVideoFullscreen);
        var vb = document.getElementById("vfsBack");
        if(vb) vb.addEventListener("click", function(){
          try{ var p = document.exitFullscreen ? document.exitFullscreen() : null; if(p && p.catch) p.catch(function(){}); }catch(e){}
        });
      }
      /* v36b 快讯配视频：bvid 走 App 内嵌 B 站播放器（同信息平台，带横屏返回键）；url 走外部官方视频页 */
      function newsVideoHTML(n){
        var v = n.video || null;
        if(!v) return "";
        if(v.bvid){
          return '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button type="button" class="btn" id="nplay">▶ 播放视频</button><span style="font-size:12.5px;color:var(--text2)">来源：' + esc(v.source || "官方媒体") + '</span></div>';
        }
        if(v.url){
          return '<div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><a class="btn" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none">▶ 在' + esc(v.source || "官方站") + '打开视频</a><span style="font-size:12.5px;color:var(--text2)">在浏览器里打开官方视频页</span></div>';
        }
        return "";
      }
      function newsPlayerHTML(n){
        var v = n.video || {};
        return '<div class="video-stage" id="videoStage"><div class="video-wrap" id="videoWrap"><iframe src="https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(v.bvid || "") + '&page=1" scrolling="no" title="B站视频播放器"></iframe><button type="button" class="vfs-back" id="vfsBack" aria-label="退出全屏">‹ 返回</button><button type="button" class="vfs-enter" id="vfsEnter" aria-label="全屏播放">⛶ 全屏</button></div>' +
          '<div style="margin-top:10px;display:flex;gap:16px;align-items:center"><button type="button" class="text-btn" id="nback">‹ 返回快讯</button><button type="button" class="text-btn" id="vfs">全屏播放</button></div></div>' +
          '<p style="font-size:12.5px;color:var(--text2);margin-top:8px">来源：' + esc(v.source || "官方媒体") + '</p>';
      }
      function bindNewsDetail(n){
        var mc = document.getElementById("mclose"); if(mc) mc.addEventListener("click", closeModal);
        var ok = document.getElementById("mok"); if(ok) ok.addEventListener("click", closeModal);
        var np = document.getElementById("nplay");
        if(np) np.addEventListener("click", function(){
          var box = document.getElementById("newsDetail"); if(!box) return;
          box.innerHTML = newsPlayerHTML(n);
          bindNewsPlayer(n);
        });
      }
      function bindNewsPlayer(n){
        var back = document.getElementById("nback");
        if(back) back.addEventListener("click", function(){ openNewsItem(n.id); });
        bindVideoFullscreen();
      }
      function openNewsItem(id){
        var n = (DB.news || []).filter(function(x){ return x.id === id; })[0];
        if(n){
          modalBox.innerHTML = '<div id="newsDetail"><div class="mhead"><h3 style="line-height:1.4">' + esc(n.title) + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
            '<p style="font-size:13px;color:var(--text2);margin:2px 0 10px">' + esc(n.date || "") + " · 来源：" + esc(n.source || "晨报") + '</p>' +
            (n.summary ? '<p style="line-height:1.7">' + esc(n.summary) + '</p>' : "") +
            newsVideoHTML(n) +
            '<div class="mfoot" style="margin-top:14px"><button type="button" class="btn" id="mok">知道了</button></div>';
          overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
          bindNewsDetail(n);
          return;
        }
        var it = findItem("infos", id);
        if(!it) return;
        if(it.bvid){ openInfoVideo(id); return; }
        modalBox.innerHTML = '<div class="mhead"><h3 style="line-height:1.4">' + esc(it.title) + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<div class="ic-meta"><span class="tag blue">' + esc(it.category) + '</span> <span style="font-size:13px;color:var(--text2)">来源：' + esc(it.source || "") + ' · 更新 ' + esc(it.updated || dataVersion()) + '</span></div>' +
          (it.note ? '<div class="ic-note" style="margin-top:10px">' + esc(it.note) + '</div>' : "") +
          '<div class="mfoot" style="margin-top:14px">' + (it.link ? '<a class="btn" href="' + esc(hrefOf(it.link)) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none">去看看</a>' : "") +
          '<button type="button" class="btn ghost" id="mgoinfo">去信息平台</button><button type="button" class="btn ghost" id="mcancel">关闭</button></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
        document.getElementById("mgoinfo").addEventListener("click", function(){ closeModal(); go("info"); });
      }
      /* v25 连续打卡：某天算打卡 = 当天有运动 / 饮食 / 睡眠 / 完成待办 / 玩游戏任一记录 */
      function checkinDays(){
        var days = {};
        (DB.workouts || []).forEach(function(w){ if(w.date && !w.deleted_at) days[w.date] = 1; });
        (DB.meals || []).forEach(function(m){ if(m.date && !m.deleted_at) days[m.date] = 1; });
        (DB.sleeps || []).forEach(function(s){ if(s.date && !s.deleted_at) days[s.date] = 1; });
        (DB.todos || []).forEach(function(t){ if(t.done && !t.deleted_at && t.date) days[t.date] = 1; });
        (DB.games || []).forEach(function(g){ (g.sessions || []).forEach(function(s){ if(s.date) days[s.date] = 1; }); });
        return days;
      }
      function checkinDoneToday(){ return !!checkinDays()[todayStr()]; }
      function streakCount(){
        var days = checkinDays(), d = new Date(), n = 0;
        if(!days[dateStr(d)]) d.setDate(d.getDate() - 1); /* 今天还没打卡，就从昨天往前数 */
        while(days[dateStr(d)]){ n++; d.setDate(d.getDate() - 1); }
        return n;
      }
      function streakWord(n){
        if(n <= 0) return "";
        if(n === 1) return "第 1 天，开了个好头！";
        if(n === 2) return "连续 2 天，继续保持！";
        if(n === 3) return "连续 3 天，越打越顺！";
        return "连续 " + n + " 天，太稳了！";
      }
      /* v36 每日动力句：按日期轮换 7 句原创短句，贴在今日总结下方（学习动力，不走网络） */
      var DAILY_MOTTO = [
        "先做 5 分钟，剩下的会自己跟上来。",
        "今天记一笔，明天就轻松一点。",
        "不用一次做完，先把第一步做了。",
        "慢一点没关系，停下来才不行。",
        "把大目标拆小，小步也算前进。",
        "今天的 30 分钟，是给下周的自己存的。",
        "累了就歇会儿，歇完再接着来。"
      ];
      function dailyMotto(){
        var day = Math.floor(Date.now() / 86400000);
        return DAILY_MOTTO[((day % 7) + 7) % 7];
      }
      /* 记一条新纪录后调用：今天刚变成打卡日就报一句鼓励，否则报原来的提示 */
      function toastAfterRecord(wasDone, normalMsg){
        if(!wasDone && checkinDoneToday()){
          var n = streakCount();
          toast(n >= 2 ? "今日打卡完成！连续 " + n + " 天，再接再厉！" : "今日打卡完成！第 1 天，开了个好头！");
          return;
        }
        toast(normalMsg);
      }
      /* v25 睡眠：就寝→起床算时长（跨夜自动 +24 小时）；日期记起床那天，早上记昨晚的睡眠，当天总结就能看到 */
      function sleepMins(bed, wake){
        function toM(s){ var p = String(s || "").split(":"); return (+p[0] || 0) * 60 + (+p[1] || 0); }
        var d = toM(wake) - toM(bed);
        if(d <= 0) d += 1440;
        return d;
      }
      function fmtSleepMins(m){
        m = +m || 0;
        var h = Math.floor(m / 60), r = m % 60;
        return h ? h + "小时" + (r ? r + "分" : "") : r + "分";
      }
      function sleepsToday(){ return (DB.sleeps || []).filter(function(s){ return s.date === todayStr() && !s.deleted_at; }); }
      function todaySummaryHTML(){
        var today = todayStr();
        var tList = todosFor(today);
        var done = tList.filter(function(t){ return t.done; }).length;
        var tw = liveList("workouts").filter(function(w){ return w.date === today; });
        var twMin = tw.reduce(function(s,w){ return s + (+w.duration || 0); }, 0);
        var tm = liveList("meals").filter(function(m){ return m.date === today; });
        var sl = sleepsToday();
        var slMin = sl.reduce(function(s,x){ return s + (+x.durationMin || 0); }, 0);
        var gameMin = 0, gameCnt = 0;
        liveList("games").forEach(function(g){ (g.sessions || []).forEach(function(s){ if(s.date === today){ gameMin += (+s.minutes || 0); gameCnt++; } }); });
        var hasAny = tList.length || tw.length || tm.length || sl.length || gameCnt;
        var st = streakCount();
        var h = '<section class="glass card sum-strip" data-test="summary"><span class="ss-lab">今日总结</span>';
        if(!hasAny){ h += '<span class="ss-empty">今天还没有记录</span>'; }
        else {
          h += '<span>计划 <b>' + (tList.length ? done + "/" + tList.length : "—") + '</b></span>' +
            '<span>运动 <b>' + (tw.length ? esc(fmtDur(twMin)) + " · " + tw.length + " 次" : "—") + '</b></span>' +
            '<span>饮食 <b>' + (tm.length ? tm.length + " 条" : "—") + '</b></span>' +
            '<span>睡眠 <b>' + (sl.length ? esc(fmtSleepMins(slMin)) + (sl[0].quality ? " · 睡得" + esc(sl[0].quality) + (sleepQualityEmoji(sl[0].quality) ? " " + sleepQualityEmoji(sl[0].quality) : "") : "") : "—") + '</b></span>' +
            '<span>游戏 <b>' + (gameCnt ? esc(fmtDur(gameMin)) : "—") + '</b></span>';
        }
        h += '<span class="sum-streak" data-test="streak">🔥 连续打卡 <b>' + st + '</b> 天</span>';
        h += '</section>';
        h += '<p class="sum-word" data-test="streak-word">' + esc(st > 0 ? streakWord(st) : "今天记一次运动、饮食或睡眠，就能点亮连续打卡") + '</p>';
        h += '<p class="sum-motto" data-test="daily-motto">✦ ' + esc(dailyMotto()) + '</p>';
        return h;
      }
      /* ================= 健身计划 ================= */
      function workoutSetsText(w){
        if(!w.sets || !w.sets.length) return "";
        return " · " + w.sets.map(function(s){ return (s.reps || 0) + " 次 × " + (s.weight || 0) + " kg"; }).join("、");
      }
      /* M 打卡日历：月视图显示每天打卡情况——已打卡蜂蜜黄填实、未打卡空白；点某天只看当天记录（先核对：原健身页只有记录列表和分析卡，没有日历视图） */
      function fitnessCalHTML(){
        var all = liveList("workouts");
        var trained = {};
        all.forEach(function(w){ trained[w.date] = true; });
        var base = ui.fitMonth ? parseD(ui.fitMonth) : new Date();
        var y = base.getFullYear(), mo = base.getMonth();
        var first = new Date(y, mo, 1);
        var startOffset = (first.getDay() + 6) % 7; /* 周一起 */
        var start = new Date(y, mo, 1 - startOffset);
        var monthTrained = 0;
        Object.keys(trained).forEach(function(ds){ var d = parseD(ds); if(d.getFullYear() === y && d.getMonth() === mo) monthTrained++; });
        var h = '<div class="cal-head"><button type="button" class="btn ghost sm" data-action="fit-cal-nav" data-d="-1">← 上月</button>' +
          '<span class="cal-title">' + y + " 年 " + (mo + 1) + " 月 · 已打卡 " + monthTrained + " 天</span>" +
          '<button type="button" class="btn ghost sm" data-action="fit-cal-nav" data-d="1">下月 →</button></div>';
        h += '<div class="cal-grid">' + ["一","二","三","四","五","六","日"].map(function(w){ return '<span class="cal-wd">周' + w + "</span>"; }).join("");
        for(var i = 0; i < 42; i++){
          var d = new Date(start); d.setDate(start.getDate() + i);
          var ds = dateStr(d);
          var cls = "cal-d" + (d.getMonth() !== mo ? " dim" : "") + (ds === todayStr() ? " today" : "") + (trained[ds] ? " trained" : "") + (ds === ui.fitSel ? " sel" : "");
          h += '<button type="button" class="' + cls + '" data-action="fit-cal-day" data-date="' + ds + '"' + (trained[ds] ? ' aria-label="' + ds + ' 已打卡"' : "") + '>' + d.getDate() +
            (trained[ds] ? '<span class="cdot"></span>' : "") + "</button>";
        }
        h += '</div><div class="cal-legend"><span><span class="sw" style="background:var(--honey)"></span>已打卡</span><span><span class="sw" style="background:var(--card-strong);border:1px solid var(--stroke)"></span>未打卡</span><span>点某天只看当天的记录</span></div>';
        return h;
      }
      /* v45 饮食热量：内置食物热量库（65 条，5 类；热量为中国食物成分表通用值，约数，仅供参考）。
         kcal = 每单位热量；unit "100克" = 每 100 克，unit "份" = 每份。 */
      var FOOD_LIB = [
        { id:"f01", name:"米饭", cat:"主食", kcal:116, unit:"100克" },
        { id:"f02", name:"面条（煮）", cat:"主食", kcal:109, unit:"100克" },
        { id:"f03", name:"馒头", cat:"主食", kcal:223, unit:"100克" },
        { id:"f04", name:"花卷", cat:"主食", kcal:214, unit:"100克" },
        { id:"f05", name:"包子（猪肉）", cat:"主食", kcal:227, unit:"100克" },
        { id:"f06", name:"饺子（猪肉白菜）", cat:"主食", kcal:240, unit:"100克" },
        { id:"f07", name:"烙饼", cat:"主食", kcal:255, unit:"100克" },
        { id:"f08", name:"面包", cat:"主食", kcal:312, unit:"100克" },
        { id:"f09", name:"燕麦片", cat:"主食", kcal:367, unit:"100克" },
        { id:"f10", name:"玉米", cat:"主食", kcal:112, unit:"100克" },
        { id:"f11", name:"红薯", cat:"主食", kcal:99, unit:"100克" },
        { id:"f12", name:"土豆", cat:"主食", kcal:77, unit:"100克" },
        { id:"f13", name:"白粥", cat:"主食", kcal:46, unit:"100克" },
        { id:"f14", name:"炒饭", cat:"主食", kcal:188, unit:"100克" },
        { id:"f15", name:"炒面", cat:"主食", kcal:192, unit:"100克" },
        { id:"f16", name:"米粉（煮）", cat:"主食", kcal:110, unit:"100克" },
        { id:"f17", name:"方便面（煮）", cat:"主食", kcal:137, unit:"100克" },
        { id:"f18", name:"油条", cat:"主食", kcal:388, unit:"100克" },
        { id:"f19", name:"粽子", cat:"主食", kcal:172, unit:"100克" },
        { id:"f20", name:"煎饼果子", cat:"主食", kcal:300, unit:"份" },
        { id:"f21", name:"鸡蛋", cat:"肉蛋奶", kcal:144, unit:"100克" },
        { id:"f22", name:"鸡胸肉", cat:"肉蛋奶", kcal:133, unit:"100克" },
        { id:"f23", name:"鸡腿肉", cat:"肉蛋奶", kcal:181, unit:"100克" },
        { id:"f24", name:"猪肉（瘦）", cat:"肉蛋奶", kcal:143, unit:"100克" },
        { id:"f25", name:"牛肉（瘦）", cat:"肉蛋奶", kcal:125, unit:"100克" },
        { id:"f26", name:"羊肉", cat:"肉蛋奶", kcal:203, unit:"100克" },
        { id:"f27", name:"草鱼", cat:"肉蛋奶", kcal:113, unit:"100克" },
        { id:"f28", name:"虾", cat:"肉蛋奶", kcal:93, unit:"100克" },
        { id:"f29", name:"豆腐", cat:"肉蛋奶", kcal:82, unit:"100克" },
        { id:"f30", name:"牛奶", cat:"肉蛋奶", kcal:54, unit:"100克" },
        { id:"f31", name:"酸奶", cat:"肉蛋奶", kcal:72, unit:"100克" },
        { id:"f32", name:"奶酪", cat:"肉蛋奶", kcal:328, unit:"100克" },
        { id:"f33", name:"火腿肠", cat:"肉蛋奶", kcal:212, unit:"100克" },
        { id:"f34", name:"鸡蛋羹", cat:"肉蛋奶", kcal:65, unit:"100克" },
        { id:"f35", name:"卤蛋", cat:"肉蛋奶", kcal:144, unit:"100克" },
        { id:"f36", name:"西红柿", cat:"蔬菜水果", kcal:18, unit:"100克" },
        { id:"f37", name:"黄瓜", cat:"蔬菜水果", kcal:16, unit:"100克" },
        { id:"f38", name:"生菜", cat:"蔬菜水果", kcal:16, unit:"100克" },
        { id:"f39", name:"西兰花", cat:"蔬菜水果", kcal:36, unit:"100克" },
        { id:"f40", name:"胡萝卜", cat:"蔬菜水果", kcal:32, unit:"100克" },
        { id:"f41", name:"白菜", cat:"蔬菜水果", kcal:17, unit:"100克" },
        { id:"f42", name:"苹果", cat:"蔬菜水果", kcal:53, unit:"100克" },
        { id:"f43", name:"香蕉", cat:"蔬菜水果", kcal:93, unit:"100克" },
        { id:"f44", name:"橙子", cat:"蔬菜水果", kcal:47, unit:"100克" },
        { id:"f45", name:"梨", cat:"蔬菜水果", kcal:51, unit:"100克" },
        { id:"f46", name:"葡萄", cat:"蔬菜水果", kcal:43, unit:"100克" },
        { id:"f47", name:"西瓜", cat:"蔬菜水果", kcal:31, unit:"100克" },
        { id:"f48", name:"草莓", cat:"蔬菜水果", kcal:32, unit:"100克" },
        { id:"f49", name:"猕猴桃", cat:"蔬菜水果", kcal:61, unit:"100克" },
        { id:"f50", name:"火龙果", cat:"蔬菜水果", kcal:51, unit:"100克" },
        { id:"f51", name:"可乐", cat:"饮品", kcal:43, unit:"100克" },
        { id:"f52", name:"雪碧", cat:"饮品", kcal:43, unit:"100克" },
        { id:"f53", name:"橙汁", cat:"饮品", kcal:47, unit:"100克" },
        { id:"f54", name:"美式咖啡", cat:"饮品", kcal:3, unit:"100克" },
        { id:"f55", name:"拿铁", cat:"饮品", kcal:60, unit:"100克" },
        { id:"f56", name:"珍珠奶茶", cat:"饮品", kcal:90, unit:"100克" },
        { id:"f57", name:"啤酒", cat:"饮品", kcal:43, unit:"100克" },
        { id:"f58", name:"薯片", cat:"零食小吃", kcal:548, unit:"100克" },
        { id:"f59", name:"饼干", cat:"零食小吃", kcal:480, unit:"100克" },
        { id:"f60", name:"巧克力", cat:"零食小吃", kcal:586, unit:"100克" },
        { id:"f61", name:"辣条", cat:"零食小吃", kcal:320, unit:"100克" },
        { id:"f62", name:"汉堡", cat:"零食小吃", kcal:450, unit:"份" },
        { id:"f63", name:"炸鸡腿", cat:"零食小吃", kcal:320, unit:"份" },
        { id:"f64", name:"薯条", cat:"零食小吃", kcal:340, unit:"份" },
        { id:"f65", name:"肉夹馍", cat:"零食小吃", kcal:400, unit:"份" }
      ];
      var FOOD_CATS = ["全部","主食","肉蛋奶","蔬菜水果","饮品","零食小吃"];
      var CAL_PHOTO_MAX = 20;
      var CAL_PHOTO_MAX_BYTES = 51200;
      function foodById(id){ var f = null; FOOD_LIB.forEach(function(x){ if(x.id === id) f = x; }); return f; }
      function calTotalKcal(kcal, unit, amount){ return Math.round(kcal * amount / (unit === "100克" ? 100 : 1)); }
      function calLogsFor(date){ return (DB.calLogs || []).filter(function(x){ return x.date === date && !x.deleted_at; }); }
      function calDayTotal(date){ return calLogsFor(date).reduce(function(a,x){ return a + (+x.totalKcal || 0); }, 0); }
      function calPhotoCount(){ return (DB.calLogs || []).filter(function(x){ return !x.deleted_at && x.photo; }).length; }
      /* 照片压缩：最长边 480px、JPEG 0.7；超 50KB 再压到 320px/0.6；仍超则不存（回调 null）。 */
      function compressCalPhoto(file, cb){
        if(!file || !file.type || file.type.indexOf("image/") !== 0){ cb(null, "notImage"); return; }
        var img = new Image();
        var url = URL.createObjectURL(file);
        img.onload = function(){
          URL.revokeObjectURL(url);
          function attempt(maxDim, q){
            var w = img.naturalWidth || 0, h = img.naturalHeight || 0;
            if(!w || !h) return "";
            var s = Math.min(1, maxDim / Math.max(w, h));
            var c = document.createElement("canvas");
            c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
            var ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, c.width, c.height);
            return c.toDataURL("image/jpeg", q);
          }
          var out = attempt(480, 0.7);
          if(!out){ cb(null, "bad"); return; }
          if(out.length > CAL_PHOTO_MAX_BYTES) out = attempt(320, 0.6);
          if(out.length > CAL_PHOTO_MAX_BYTES){ cb(null, "tooBig"); return; }
          cb(out, "");
        };
        img.onerror = function(){ URL.revokeObjectURL(url); cb(null, "bad"); };
        img.src = url;
      }

      function mealsFor(date){ return DB.meals.filter(function(m){ return m.date === date && !m.deleted_at; }); }
      function mealListHTML(){
        var date = ui.mealDate, list = mealsFor(date);
        var h = "";
        ["早餐","午餐","晚餐"].forEach(function(meal){
          var rec = list.filter(function(m){ return m.meal === meal; })[0];
          h += '<div class="meal-slot"' + (rec ? ' data-swipe="meal-del" data-sid="' + rec.id + '"' : "") + '><div class="ic">' + meal.slice(0,1) + '</div><div class="main" style="flex:1 1 auto;min-width:0">' +
            '<div class="title" style="font-size:15.5px;font-weight:600">' + meal + "</div>" +
            '<div class="meta" style="font-size:13.5px;color:var(--text2)">' + (rec ? esc(rec.content) : "还没记录") + "</div></div>";
          if(rec){
            h += '<button type="button" class="btn sm ' + (rec.eaten ? "" : "ghost") + '" data-action="meal-toggle" data-id="' + rec.id + '">' + (rec.eaten ? "已吃 ✓" : "标记已吃") + "</button>" +
              '<button type="button" class="icon-btn" data-action="meal-del" data-id="' + rec.id + '" aria-label="删除">×</button>';
          } else {
            h += '<button type="button" class="btn sm ghost" data-action="meal-add-slot" data-meal="' + meal + '">记录</button>';
          }
          h += "</div>";
        });
        var extra = list.filter(function(m){ return ["早餐","午餐","晚餐"].indexOf(m.meal) < 0; });
        extra.forEach(function(m){
          h += '<div class="meal-slot" data-swipe="meal-del" data-sid="' + m.id + '"><div class="ic">·</div><div class="main" style="flex:1 1 auto"><div class="title" style="font-size:15.5px;font-weight:600">' + esc(m.meal) + '</div><div class="meta" style="font-size:13.5px;color:var(--text2)">' + esc(m.content) + "</div></div>" +
            '<button type="button" class="icon-btn" data-action="meal-del" data-id="' + m.id + '" aria-label="删除">×</button></div>';
        });
        return h;
      }
      /* v45 饮食热量卡片：放健身与饮食页，与现有饮食记录入口衔接，不另开导航页 */
      function calListHTML(){
        var date = ui.calDate, list = calLogsFor(date);
        if(!list.length) return emptyHTML("今天还没记热量，点上面「拍一下，记热量」记一笔。");
        var order = ["早餐","午餐","晚餐","加餐"];
        var h = "";
        order.forEach(function(meal){
          var rows = list.filter(function(x){ return x.meal === meal; });
          if(!rows.length) return;
          var sub = rows.reduce(function(a,x){ return a + (+x.totalKcal || 0); }, 0);
          h += '<div class="cal-group-h"><span>' + meal + '</span><span>小计 ' + sub + ' 千卡</span></div>';
          rows.forEach(function(x){
            h += '<div class="row-item" data-swipe="cal-del" data-sid="' + x.id + '">' +
              (x.photo ? '<img class="cal-thumb" loading="lazy" decoding="async" src="' + x.photo + '" alt="配图" data-action="cal-view-photo" data-id="' + x.id + '" />' : "") +
              '<div class="main"><div class="title">' + esc(x.name) + '</div><div class="meta">' + esc(String(x.amount)) + " " + (x.unit === "100克" ? "克" : "份") + " · 约 " + (+x.totalKcal || 0) + " 千卡</div></div>" +
              '<button type="button" class="btn ghost sm" data-action="cal-edit" data-id="' + x.id + '">编辑</button>' +
              '<button type="button" class="icon-btn" data-action="cal-del" data-id="' + x.id + '" aria-label="删除">×</button></div>';
          });
        });
        return h;
      }
      function calCardHTML(){
        var date = ui.calDate, total = calDayTotal(date);
        var isToday = date === todayStr();
        var lastPhoto = (DB.calLogs || []).filter(function(x){ return !x.deleted_at && x.photo; })
          .sort(function(a,b){ return (b.createdAt || 0) - (a.createdAt || 0); })[0];
        var heroPhoto = lastPhoto
          ? '<img class="cal-hero-photo" src="' + lastPhoto.photo + '" alt="最近一餐的照片" data-action="cal-view-photo" data-id="' + lastPhoto.id + '" />'
          : '<div class="cal-hero-photo ph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2.5v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2v-7"/><path d="M7 2.5V21M7 11.5V21"/><path d="M19 2.5c-1.8 1.2-2.8 3.6-2.8 6 0 2 1 3 2.8 3v10"/></svg></div>';
        return '<section class="glass card cal-card-wrap" style="margin-top:30px" data-test="cal-card">' + heroPhoto + '<h2>饮食热量</h2>' +
          '<p class="hint">拍张照、选食物、定份量，热量自动估算；全程离线，照片和记录只存本机。</p>' +
          '<button type="button" class="cal-snap-entry" data-action="cal-snap" data-test="cal-snap-entry" aria-label="拍一下，记热量">' +
          '<span class="cal-snap-ico"><svg viewBox="0 0 24 24" fill="none" stroke="#b02a20" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.6"/></svg></span>' +
          '<span class="cal-snap-txt"><span class="cal-snap-title">拍一下，记热量</span>' +
          '<span class="cal-snap-sub">不用查表不用填 key，热量营养自动算</span></span>' +
          '<span class="cal-snap-go">立即拍</span></button>' +
          '<div class="ana-num" data-test="cal-total">' + total + '<small> 千卡' + (isToday ? " · 今日共计" : " · " + esc(fmtDate(date))) + '</small></div>' +
          '<div style="margin-bottom:10px;display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn ghost" data-action="cal-add">＋ 手动记热量</button></div>' +
          '<div class="date-nav" style="margin-bottom:8px">' +
          '<button type="button" class="btn ghost sm" data-action="cal-prev">← 前一天</button>' +
          '<input type="date" id="calDateInput" value="' + esc(date) + '" />' +
          '<button type="button" class="btn ghost sm" data-action="cal-next">后一天 →</button>' +
          '<button type="button" class="btn ghost sm" data-action="cal-today">回到今天</button>' +
          '<span style="font-size:14px;color:var(--text2)">热量为中国食物成分表通用值（约数），仅供参考，不是医疗建议。</span></div>' +
          '<div id="calList">' + calListHTML() + "</div>" + calAnalysisHTML() + "</section>";
      }
      /* 快捷记一笔（2026-12-05 简化轮）：模板一键记、常用项目一键记 30 分钟、记一餐 */
      function quickHealthHTML(){
        var tpls = DB.templates || [];
        var h = '<section class="glass card quick-strip" style="margin-top:14px"><div class="qs-label">快捷记一笔</div><div class="qs-row">';
        tpls.slice(0, 4).forEach(function(tp){
          h += '<button type="button" class="btn" data-action="template-start" data-id="' + tp.id + '">▶ ' + esc(tp.name) + "</button>";
        });
        ["跑步","快走","力量训练"].forEach(function(nm){
          var dup = tpls.some(function(t){ return t.name === nm; });
          if(!dup) h += '<button type="button" class="btn ghost" data-action="workout-quick" data-type="' + esc(nm) + '">' + esc(nm) + " 30 分钟</button>";
        });
        h += '<button type="button" class="btn ghost" data-action="meal-add">＋ 记一餐</button>';
        return h + "</div></section>";
      }
      /* v25 睡眠记录：健身与饮食页内嵌，不新开导航页；数据存本地（DB.sleeps） */
      function sleepListHTML(){
        var list = (DB.sleeps || []).slice().sort(function(a,b){
          if(a.date !== b.date) return a.date < b.date ? 1 : -1;
          return (b.createdAt || 0) - (a.createdAt || 0);
        }).filter(function(s){ return !s.deleted_at; });
        if(!list.length) return emptyHTML("还没记过睡眠，点「＋ 记录睡眠」记一晚。");
        var recent = list.slice(0, 7);
        var avg = Math.round(recent.reduce(function(a,s){ return a + (+s.durationMin || 0); }, 0) / recent.length);
        var h = '<p class="hint">近 ' + recent.length + ' 次平均睡 ' + esc(fmtSleepMins(avg)) + '。</p>';
        h += recent.map(function(s){
          return '<div class="row-item" data-swipe="sleep-del" data-sid="' + s.id + '"><div class="main"><div class="title">' + esc(fmtDate(s.date)) + " · " + (s.bedtime && s.wakeTime ? esc(s.bedtime) + " → " + esc(s.wakeTime) : "直接记时长") + '</div><div class="meta">睡了 ' + esc(fmtSleepMins(s.durationMin || 0)) + (s.quality ? " · 睡得" + esc(s.quality) + (sleepQualityEmoji(s.quality) ? " " + sleepQualityEmoji(s.quality) : "") : "") + "</div></div>" +
            '<button type="button" class="icon-btn" data-action="sleep-del" data-id="' + s.id + '" aria-label="删除睡眠记录">×</button></div>';
        }).join("");
        return h;
      }
      function sleepCardHTML(){
        return '<section class="glass card" style="margin-top:14px" data-test="sleep-card"><h2>睡眠记录</h2><p class="hint">记昨晚几点睡、几点起。</p>' +
          '<div style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-action="sleep-add">＋ 记录睡眠</button><button type="button" class="btn ghost" data-action="sleep-analyze">分析一下我的睡眠</button></div>' +
          '<div id="sleepList">' + sleepListHTML() + '</div>' +
          '<div class="ana-advice" data-test="fb-sleep">' + esc(sleepFeedback()) + "</div></section>";
      }
      /* v28 三卡并排条：运动/饮食/睡眠三张小卡一屏同时出现（390×844 内不用滚动就能全看到）。
         每张带今日小结＋记一笔入口（点开对应记录表单）；下面的完整记录列表不动。
         v29：整张卡可点（与按钮同动作）；卡片禁双击缩放/选字——真机上多点两下曾把小结文字顶出视野，
         根因是卡片是无手势保护的纯 div（按钮早有 touch-action:manipulation），且卡身点按无反应才让人反复点。 */
      function healthTrioHTML(){
        var t = todayStr();
        var wToday = liveList("workouts").filter(function(w){ return w.date === t; });
        var wMin = wToday.reduce(function(a,w){ return a + (+w.duration || 0); }, 0);
        var wText = wToday.length ? ("今日 " + wMin + " 分钟 · " + wToday.length + " 次") : "今天还没动";
        var mToday = liveList("meals").filter(function(m){ return m.date === t; });
        var mText = mToday.length ? ("今日已记 " + mToday.length + " 餐") : "今天还没记";
        var calToday = calDayTotal(t);
        if(calToday) mText += " · 约 " + calToday + " 千卡";
        var sl = (DB.sleeps || []).filter(function(s){ return !s.deleted_at; }).sort(function(a,b){ return a.date < b.date ? 1 : -1; })[0];
        var sText;
        if(!sl) sText = "还没记过睡眠";
        else {
          var y = new Date(); y.setDate(y.getDate() - 1);
          var lastNight = (sl.date === t || sl.date === dateStr(y));
          sText = (lastNight ? "昨晚睡了 " : "上次睡了 ") + fmtSleepMins(+sl.durationMin || 0);
        }
        function card(title, sum, action, btn, emoji){
          return '<div class="trio-card" data-action="' + action + '"><h3>' + title + '</h3><div class="trio-sum"><span class="trio-emoji" aria-hidden="true">' + memeImg(emoji, "md") + '</span>' + sum + '</div><button type="button" class="btn sm" data-action="' + action + '">' + btn + "</button></div>";
        }
        return '<section class="health-trio" data-test="health-trio" aria-label="运动饮食睡眠今日小结">' +
          card("运动", wText, "workout-add", "＋ 记运动", wToday.length ? "pump" : "lazy") +
          card("饮食", mText, "meal-add", "＋ 记一餐", mToday.length ? "full" : "hungry") +
          card("睡眠", sText, "sleep-add", "＋ 记睡眠", sl ? "zzz" : "awake") + "</section>";
      }
      function renderHealth(){
        var all = liveList("workouts");
        var list = all.slice().sort(function(a,b){
          if(a.date !== b.date) return a.date < b.date ? 1 : -1;
          return b.createdAt - a.createdAt;
        });
        if(ui.fitSel) list = list.filter(function(w){ return w.date === ui.fitSel; });
        var h = headHTML("健身与饮食", "运动、吃饭、睡眠。",
          '<button type="button" class="btn" data-action="workout-add">＋ 添加运动记录</button>') + introHTML("health");
        h += calCardHTML();
        h += qaHeroHTML();
        h += healthTrioHTML();
        h += quickHealthHTML();
        h += qaChatHTML();
        h += foldSectionHTML("health-ana", "本周分析", "运动 · 饮食", fitnessAnaHTML(all) + foodAnaHTML(), "margin-top:14px");
        h += foldSectionHTML("fitness-calendar", "打卡日历", "", '<p class="hint">点某天只看当天。</p>' + fitnessCalHTML(), "margin-top:14px");
        var tpls = DB.templates || [];
        var tplInner = '<p class="hint">存成模板，下次一键开始。</p>' +
          '<div style="margin-bottom:8px"><button type="button" class="btn ghost sm" data-action="template-add">＋ 新建模板</button></div>';
        tplInner += tpls.length ? tpls.map(function(tp){
          return '<div class="row-item">' + workoutIconHTML(tp, true) + '<div class="main"><div class="title">' + esc(tp.name) + '</div><div class="meta">默认时长 ' + (+tp.duration || 0) + ' 分钟</div></div>' +
            '<button type="button" class="btn sm" data-action="template-start" data-id="' + tp.id + '">开始训练</button>' +
            '<button type="button" class="icon-btn" data-action="template-del" data-id="' + tp.id + '" aria-label="删除模板">×</button></div>';
        }).join("") : emptyActionHTML("还没有模板，常练的运动存一个，下次一键开始。", "＋ 新建模板", "template-add");
        h += foldSectionHTML("fitness-templates", "常用模板", tpls.length + " 个", tplInner, "margin-top:14px");
        h += '<section class="glass card" style="margin-top:14px"><h2>运动记录' + (ui.fitSel ? " · " + esc(fmtDate(ui.fitSel)) : "") + "</h2>";
        if(ui.fitSel) h += '<div style="margin-bottom:8px"><button type="button" class="chip active" data-action="fit-cal-all">只看 ' + esc(fmtDate(ui.fitSel)) + " ×</button></div>";
        h += list.length ? list.map(function(w){
          return '<div class="row-item" data-swipe="workout-del" data-sid="' + w.id + '">' + workoutIconHTML(w, true) + '<div class="main"><div class="title">' + esc(w.type) + '</div><div class="meta">' +
            esc(fmtDate(w.date)) + "（" + esc(w.date) + "）· " + (+w.duration || 0) + " 分钟" + esc(workoutSetsText(w)) + (w.note ? " · " + esc(w.note) : "") + "</div></div>" +
            '<button type="button" class="btn ghost sm" data-action="workout-edit" data-id="' + w.id + '">编辑</button>' +
            '<button type="button" class="icon-btn" data-action="workout-del" data-id="' + w.id + '" aria-label="删除记录">×</button></div>';
        }).join("") : (ui.fitSel ? emptyHTML("这一天还没有运动记录，点上面的「＋ 添加运动记录」记一条吧。") : emptyActionHTML("还没有运动记录，点一下就能记。", "＋ 添加运动记录", "workout-add"));
        h += "</section>";
        var future = DB.meals.filter(function(m){ return !m.deleted_at && m.date > todayStr(); })
          .sort(function(a,b){ return a.date < b.date ? -1 : 1; });
        h += '<section class="glass card" style="margin-top:14px"><h2>饮食记录</h2>' + introHTML("diet") +
          '<div style="margin-bottom:10px"><button type="button" class="btn" data-action="meal-add">＋ 记录一餐</button></div>' +
          '<div class="date-nav" style="margin-bottom:8px">' +
          '<button type="button" class="btn ghost sm" data-action="meal-prev">← 前天</button>' +
          '<input type="date" id="mealDateInput" value="' + esc(ui.mealDate) + '" />' +
          '<button type="button" class="btn ghost sm" data-action="meal-next">后天 →</button>' +
          '<button type="button" class="btn ghost sm" data-action="meal-today">今天</button>' +
          '<button type="button" class="btn ghost sm" data-action="meal-copy-yesterday">复制昨天</button>' +
          '<span style="font-size:14px;color:var(--text2)">' + esc(fmtDate(ui.mealDate)) + "（" + esc(ui.mealDate) + "）</span></div>" +
          '<div id="mealList">' + mealListHTML() + "</div></section>";
        h += sleepCardHTML();
        h += moodLogCardHTML();
        if(future.length){
          h += foldSectionHTML("food-future", "已提前安排", future.length + " 餐", future.map(function(m){
            return '<div class="row-item"><div class="main"><div class="title">' + esc(m.meal) + " · " + esc(m.content) + '</div><div class="meta">' + esc(fmtDate(m.date)) + "（" + esc(m.date) + "）" + (m.eaten ? " · 已吃" : "") + "</div></div>" +
              '<button type="button" class="icon-btn" data-action="meal-del" data-id="' + m.id + '" aria-label="删除">×</button></div>';
          }).join(""), "margin-top:14px");
        }
        return h;
      }

      /* ================= v46 番茄专注钟（今日计划页） =================
         计时用时间戳算（endAt - now），切后台/锁屏回来不会错；运行态存独立键，
         刷新/重开恢复；完成一轮专注记一条 DB.focusLogs，只存本地、不登录。 */
      var POMO_PRESETS = [ { focus: 25, rest: 5 }, { focus: 45, rest: 10 }, { focus: 50, rest: 10 } ];
      var POMO_KEY = "worklife.pomo.v1";
      var pomo = { preset: 0, phase: "idle", running: false, endAt: 0, remainMs: 25 * 60000, totalMs: 25 * 60000, round: 1, taskId: "", taskTitle: "", pausedAt: 0 };
      var pomoTimer = null, pomoAudio = null;
      function pomoPreset(){ return POMO_PRESETS[pomo.preset] || POMO_PRESETS[0]; }
      function pomoFmt(ms){
        var s = Math.max(0, Math.ceil(ms / 1000));
        var m = Math.floor(s / 60), ss = s % 60;
        return (m < 10 ? "0" : "") + m + ":" + (ss < 10 ? "0" : "") + ss;
      }
      function pomoRemain(){
        if(pomo.running) return Math.max(0, pomo.endAt - Date.now());
        return Math.max(0, pomo.remainMs);
      }
      function pomoSaveState(){
        try{ localStorage.setItem(POMO_KEY, JSON.stringify(pomo)); }catch(e){}
      }
      function pomoPhaseText(){
        if(pomo.phase === "focus") return pomo.running ? "专注中" : "专注已暂停";
        if(pomo.phase === "rest") return pomo.running ? "休息中" : "休息已暂停";
        return "准备开始";
      }
      function focusLogsFor(date){ return (DB.focusLogs || []).filter(function(x){ return x.date === date && !x.deleted_at; }); }
      function pomoRecordFocus(endedAt){
        badgeEnsureSeen();
        DB.focusLogs = DB.focusLogs || [];
        DB.focusLogs.push({ id: uid(), date: dateStr(new Date(endedAt)), minutes: pomoPreset().focus, taskId: pomo.taskId || "", taskTitle: pomo.taskTitle || "", endedAt: endedAt, createdAt: Date.now() });
        var msgs = [];
        if(pomo.taskId){
          var t = findItem("todos", pomo.taskId);
          var est = t ? Math.max(0, Math.min(8, +t.estPomo || 0)) : 0;
          if(t && est > 0 && todoPomoDone(t) === est) msgs.push("「" + t.title + "」预计的 " + est + " 个番茄已完成");
        }
        var nb = badgeCheckNew();
        if(nb.length) msgs.push("新徽章点亮：" + nb.join("、"));
        save();
        return msgs.join("；");
      }
      function pomoBeep(){
        try{
          var AC = window.AudioContext || window.webkitAudioContext;
          if(AC){
            if(!pomoAudio) pomoAudio = new AC();
            if(pomoAudio.state === "suspended") pomoAudio.resume();
            var t0 = pomoAudio.currentTime;
            [0, 0.28, 0.56].forEach(function(off){
              var o = pomoAudio.createOscillator(), g = pomoAudio.createGain();
              o.type = "sine"; o.frequency.value = 880;
              g.gain.setValueAtTime(0.0001, t0 + off);
              g.gain.exponentialRampToValueAtTime(0.25, t0 + off + 0.03);
              g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.22);
              o.connect(g); g.connect(pomoAudio.destination);
              o.start(t0 + off); o.stop(t0 + off + 0.25);
            });
          }
        }catch(e){}
        try{ if(navigator.vibrate) navigator.vibrate([200, 100, 200]); }catch(e){}
      }
/* v52 番茄环形计时盘：渐变环＋刻度，专注番茄红橙、休息绿；逻辑不动 */
      function pomoRingTicks(cx, cy, r1, r2, cls){
        var out = "";
        for(var i = 0; i < 12; i++){
          var a = i * 30 * Math.PI / 180;
          out += '<line class="' + cls + '" x1="' + (cx + r1 * Math.sin(a)).toFixed(1) + '" y1="' + (cy - r1 * Math.cos(a)).toFixed(1) +
            '" x2="' + (cx + r2 * Math.sin(a)).toFixed(1) + '" y2="' + (cy - r2 * Math.cos(a)).toFixed(1) + '"/>';
        }
        return out;
      }
      function pomoRingSVG(){
        var C = 2 * Math.PI * 96;
        var frac = pomo.totalMs > 0 ? Math.max(0, Math.min(1, pomoRemain() / pomo.totalMs)) : 0;
        return '<svg class="pomo-ring-svg" viewBox="0 0 220 220" aria-hidden="true"><defs>' +
          '<linearGradient id="pomoGradFocus" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#f6c453"/><stop offset="55%" stop-color="#f2603c"/><stop offset="100%" stop-color="#c93a2e"/></linearGradient>' +
          '<linearGradient id="pomoGradRest" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#5fd0a5"/><stop offset="100%" stop-color="#1e9e6a"/></linearGradient></defs>' +
          '<circle class="pomo-ring-track" cx="110" cy="110" r="96" fill="none" stroke-width="15"/>' +
          pomoRingTicks(110, 110, 80, 86, "pomo-ring-tick") +
          '<circle class="pomo-ring-fg" id="pomoRingFg" cx="110" cy="110" r="96" fill="none" stroke-width="15" stroke-linecap="round" ' +
          'stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - frac)).toFixed(1) + '" transform="rotate(-90 110 110)"/></svg>';
      }
      function pomoPaint(){
        var t = document.getElementById("pomoTime");
        if(t) t.textContent = pomoFmt(pomoRemain());
        var ring = document.getElementById("pomoRingFg");
        if(ring){
          var C = 2 * Math.PI * 96;
          var frac = pomo.totalMs > 0 ? Math.max(0, Math.min(1, pomoRemain() / pomo.totalMs)) : 0;
          ring.setAttribute("stroke-dashoffset", (C * (1 - frac)).toFixed(1));
        }
        var clock = document.getElementById("pomoClock");
        if(clock) clock.className = "pomo-clock " + (pomo.phase === "rest" ? "rest" : (pomo.phase === "focus" ? "focus" : "idle"));
        var ph = document.getElementById("pomoPhase");
        if(ph) ph.textContent = pomoPhaseText() + " · 第 " + pomo.round + " 轮" + (pomo.taskTitle ? " · " + pomo.taskTitle : "");
        immTick();
      }
      function pomoStopLoop(){
        if(pomoTimer){ clearInterval(pomoTimer); pomoTimer = null; }
      }
      function pomoStartLoop(){
        pomoStopLoop();
        if(pomo.running) pomoTimer = setInterval(pomoTick, 250);
      }
      function pomoTick(){
        if(!pomo.running) return;
        if(Date.now() >= pomo.endAt){ pomoCompletePhase(); return; }
        pomoPaint();
      }
      function pomoCompletePhase(){
        var endedAt = pomo.endAt || Date.now();
        pomoStopLoop();
        noiseStop();
        if(pomo.phase === "focus"){
          var extraMsg = pomoRecordFocus(endedAt);
          pomo.phase = "rest";
          pomo.totalMs = pomoPreset().rest * 60000;
          pomo.remainMs = pomo.totalMs;
          pomo.endAt = Date.now() + pomo.totalMs;
          pomo.running = true;
          pomoSaveState();
          pomoBeep();
          toast("专注完成，已记一轮，休息 " + pomoPreset().rest + " 分钟" + (extraMsg ? "。" + extraMsg : ""));
          pomoStartLoop();
        } else if(pomo.phase === "rest"){
          pomo.phase = "idle";
          pomo.round += 1;
          pomo.running = false;
          pomo.totalMs = pomoPreset().focus * 60000;
          pomo.remainMs = pomo.totalMs;
          pomo.endAt = 0;
          pomoSaveState();
          pomoBeep();
          toast("休息结束，准备下一轮专注");
        }
        if(current === "plan") render();
      }
      function pomoStart(){
        if(pomo.phase === "focus" && !pomo.running && pomo.pausedAt && Date.now() - pomo.pausedAt > 5 * 60000){ breakModal("resume"); return; }
        pomo.pausedAt = 0;
        if(pomo.phase === "idle"){
          pomo.phase = "focus";
          pomo.totalMs = pomoPreset().focus * 60000;
          pomo.remainMs = pomo.totalMs;
        }
        pomo.endAt = Date.now() + pomo.remainMs;
        pomo.running = true;
        pomoSaveState();
        pomoStartLoop();
        /* 在开始按钮的手势里预热音频，结束时蜂鸣才响得出来 */
        try{
          var AC = window.AudioContext || window.webkitAudioContext;
          if(AC){ if(!pomoAudio) pomoAudio = new AC(); if(pomoAudio.state === "suspended") pomoAudio.resume(); }
        }catch(e){}
        noise.preview = false; noiseSync();
        if(current === "plan") render();
      }
      function pomoPause(){
        noiseStop();
        if(!pomo.running) return;
        pomo.remainMs = Math.max(0, pomo.endAt - Date.now());
        pomo.running = false;
        pomo.endAt = 0;
        pomo.pausedAt = Date.now();
        pomoStopLoop();
        pomoSaveState();
        if(current === "plan") render();
      }
      function pomoReset(force){
        if(!force && pomo.phase === "focus" && pomoElapsedMin() >= 1){ breakModal("end"); return; }
        noiseStop();
        pomo.pausedAt = 0;
        pomoStopLoop();
        pomo.phase = "idle";
        pomo.running = false;
        pomo.endAt = 0;
        pomo.round = 1;
        pomo.totalMs = pomoPreset().focus * 60000;
        pomo.remainMs = pomo.totalMs;
        pomoSaveState();
        if(current === "plan") render();
      }
      function pomoSetPreset(i){
        if(pomo.running || pomo.phase !== "idle"){ toast("先重置，再换时长"); return; }
        pomo.preset = i;
        pomo.totalMs = pomoPreset().focus * 60000;
        pomo.remainMs = pomo.totalMs;
        pomoSaveState();
        if(current === "plan") render();
      }
      function pomoLoadState(){
        try{
          var raw = localStorage.getItem(POMO_KEY);
          if(!raw) return;
          var s = JSON.parse(raw);
          if(!s || typeof s !== "object") return;
          pomo.preset = (s.preset >= 0 && s.preset < POMO_PRESETS.length) ? s.preset : 0;
          pomo.phase = (s.phase === "focus" || s.phase === "rest") ? s.phase : "idle";
          pomo.round = Math.max(1, +s.round || 1);
          pomo.taskId = s.taskId || "";
          pomo.pausedAt = +s.pausedAt || 0;
          pomo.taskTitle = s.taskTitle || "";
          pomo.totalMs = +s.totalMs || pomoPreset().focus * 60000;
          pomo.remainMs = +s.remainMs || pomo.totalMs;
          pomo.endAt = +s.endAt || 0;
          pomo.running = !!s.running && pomo.phase !== "idle" && pomo.endAt > 0;
          if(pomo.running && Date.now() >= pomo.endAt){
            /* 离开期间到点：补记这一轮，停在下一阶段等用户回来，不连环补 */
            var endedAt = pomo.endAt;
            pomo.running = false;
            pomo.endAt = 0;
            if(pomo.phase === "focus"){
              var extraMsg2 = pomoRecordFocus(endedAt);
              pomo.phase = "rest";
              pomo.totalMs = pomoPreset().rest * 60000;
              pomo.remainMs = pomo.totalMs;
              setTimeout(function(){ toast("离开期间专注已完成，已记一轮" + (extraMsg2 ? "。" + extraMsg2 : "")); }, 900);
            } else {
              pomo.phase = "idle";
              pomo.round += 1;
              pomo.totalMs = pomoPreset().focus * 60000;
              pomo.remainMs = pomo.totalMs;
              setTimeout(function(){ toast("休息已结束，准备下一轮专注"); }, 900);
            }
            pomoSaveState();
          } else if(pomo.running){
            pomoStartLoop();
          }
        }catch(e){}
      }
      document.addEventListener("visibilitychange", function(){
        if(!document.hidden && pomo.running) pomoTick();
      });
      function pomoWeekHTML(){
        var days = [], max = 0;
        for(var i = 6; i >= 0; i--){
          var d = new Date(); d.setDate(d.getDate() - i);
          var ds = dateStr(d);
          var mins = focusLogsFor(ds).reduce(function(a,x){ return a + (+x.minutes || 0); }, 0);
          days.push({ ds: ds, mins: mins, wd: "日一二三四五六"[d.getDay()] });
          if(mins > max) max = mins;
        }
        return '<div class="pomo-week" data-test="pomo-week">' + days.map(function(x){
          var h = max > 0 ? Math.max(4, Math.round(x.mins / max * 100)) : 4;
          return '<div class="pomo-day' + (x.ds === todayStr() ? " today" : "") + '"><span class="pomo-day-min">' + (x.mins || "") + '</span><span class="pomo-day-barwrap"><i class="pomo-day-bar" style="height:' + h + '%"></i></span><span class="pomo-day-lab">周' + x.wd + "</span></div>";
        }).join("") + "</div>";
      }
      function pomoCardHTML(){
        var today = todayStr();
        var logs = focusLogsFor(today).slice().sort(function(a,b){ return (a.endedAt || 0) - (b.endedAt || 0); });
        var totalMin = logs.reduce(function(a,x){ return a + (+x.minutes || 0); }, 0);
        var tasks = todosFor(today).filter(function(t){ return !t.done; });
        var pct = pomo.totalMs > 0 ? Math.min(100, Math.max(0, (1 - pomoRemain() / pomo.totalMs) * 100)) : 0;
        var mainBtn;
        if(pomo.running) mainBtn = '<button type="button" class="btn pomo-main" data-action="pomo-pause">暂停</button>';
        else if(pomo.phase === "idle") mainBtn = '<button type="button" class="btn pomo-main" data-action="pomo-start">开始专注</button>';
        else mainBtn = '<button type="button" class="btn pomo-main" data-action="pomo-start">继续' + (pomo.phase === "rest" ? "休息" : "专注") + "</button>";
        var h = '<section class="glass card" data-test="pomo-card"><h2>番茄专注钟</h2>' +
          '<p class="hint">专注一轮自动记一笔，锁屏不丢时。</p>' +
          '<div class="chips pomo-presets">' + POMO_PRESETS.map(function(p, i){
            return '<button type="button" class="chip' + (pomo.preset === i ? " active" : "") + '" data-action="pomo-preset" data-i="' + i + '">' + p.focus + " 分钟专注 · " + p.rest + " 分钟休息</button>";
          }).join("") + "</div>" +
          '<div class="pomo-taskrow"><label for="pomoTask">关联今日任务（可选）</label>' +
          '<select id="pomoTask" data-change="pomo-task"><option value="">不关联任务</option>' +
          tasks.map(function(t){ var est = Math.max(0, Math.min(8, +t.estPomo || 0)); var tail = est ? "（番茄 " + todoPomoDone(t) + "/" + est + "）" : ""; return '<option value="' + esc(t.id) + '"' + (pomo.taskId === t.id ? " selected" : "") + ">" + esc(t.title + tail) + "</option>"; }).join("") +
          "</select></div>" +
          '<div class="pomo-clock ' + (pomo.phase === "rest" ? "rest" : (pomo.phase === "focus" ? "focus" : "idle")) + '" id="pomoClock" data-test="pomo-clock">' + pomoRingSVG() +
          '<div class="pomo-ring-center"><div class="pomo-time" id="pomoTime" data-test="pomo-time">' + pomoFmt(pomoRemain()) + "</div>" +
          '<div class="pomo-phase" id="pomoPhase">' + pomoPhaseText() + " · 第 " + pomo.round + " 轮" + (pomo.taskTitle ? " · " + esc(pomo.taskTitle) : "") + "</div></div></div>" +
          '<div class="pomo-ops">' + mainBtn +
          (pomo.phase === "rest" ? '<button type="button" class="btn ghost" data-action="pomo-skip-rest">跳过休息</button>' : "") +
          '<button type="button" class="btn ghost" data-action="pomo-immersive">沉浸专注</button>' +
          '<button type="button" class="btn ghost" data-action="pomo-reset">重置</button></div>' +
          noiseRowHTML() +
          '<div class="pomo-stats" data-test="pomo-stats">今日专注 <b>' + totalMin + " 分钟</b> · 完成 <b>" + logs.length + " 轮</b></div>" +
          pomoWeekHTML();
        if(logs.length){
          h += '<div class="pomo-logs">' + logs.map(function(x){
            var d = new Date(x.endedAt || x.createdAt || Date.now());
            var hh = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
            return '<div class="row-item" data-swipe="focus-del" data-sid="' + x.id + '"><div class="main"><div class="title">' + (+x.minutes || 0) + " 分钟专注" + (x.taskTitle ? " · " + esc(x.taskTitle) : "") + '</div><div class="meta">' + hh + " 完成</div></div>" +
              '<button type="button" class="icon-btn" data-action="focus-del" data-id="' + x.id + '" aria-label="删除专注记录">×</button></div>';
          }).join("") + "</div>";
        }
        return h + "</section>";
      }

      /* ================= v55 成就照片墙（吃/学/游戏战绩，本地压缩存储） ================= */
      var PHOTO_MAX = 30;
      var PHOTO_CATS = [
        { key: "eat", label: "吃", color: "#e2603c" },
        { key: "study", label: "学", color: "#1d7fe0" },
        { key: "game", label: "游戏战绩", color: "#7c5cd6" }
      ];
      function photoCat(key){ return PHOTO_CATS.filter(function(c){ return c.key === key; })[0] || PHOTO_CATS[0]; }
      function livePhotos(){ return (DB.photos || []).filter(function(p){ return !p.deleted_at; })
        .sort(function(a, b){ return b.createdAt - a.createdAt; }); }
      function photoWallHTML(){
        var all = livePhotos();
        var cat = ui.photoCat || "all";
        var list = cat === "all" ? all : all.filter(function(p){ return p.cat === cat; });
        var showAll = !!ui.photoAll;
        var shown = showAll ? list : list.slice(0, 6);
        var chips = [{ key: "all", label: "全部" }].concat(PHOTO_CATS).map(function(c){
          var n = c.key === "all" ? all.length : all.filter(function(p){ return p.cat === c.key; }).length;
          return '<button type="button" class="chip' + (cat === c.key ? " active" : "") + '" data-action="photo-cat" data-cat="' + c.key + '">' + c.label + (n ? " " + n : "") + "</button>";
        }).join("");
        var inner = '<p class="hint">吃、学、游戏战绩拍下来，攒成就感。只存本机。</p>' +
          '<button type="button" class="pw-add" data-action="photo-add">＋ 拍一张成就照</button>' +
          '<div class="pw-chips">' + chips + "</div>" +
          (list.length ? '<div class="pw-grid" data-test="photo-grid">' + shown.map(function(p){
            var c = photoCat(p.cat);
            return '<button type="button" class="pw-item" data-action="photo-view" data-id="' + p.id + '" data-cat="' + p.cat + '" aria-label="' + esc(c.label + "照片") + '">' +
              '<img src="' + p.img + '" alt="" loading="lazy" decoding="async" />' +
              '<span class="pw-cat" style="background:' + c.color + '">' + c.label + "</span>" +
              (p.note ? '<span class="pw-note">' + esc(p.note) + "</span>" : "") + "</button>";
          }).join("") + "</div>" +
          (list.length > 6 ? '<div class="more-row"><button type="button" class="btn ghost sm" data-action="photo-more">' + (showAll ? "收起" : "展开全部 " + list.length + " 张") + "</button></div>" : "")
          : emptyHTML(all.length ? "这一类还没有照片。" : "还没有照片，拍第一张吧。"));
        return foldSectionHTML("photo-wall", "成就照片墙", all.length + " 张", inner, "margin-top:14px");
      }
      function openPhotoForm(){
        if(livePhotos().length >= PHOTO_MAX){ toast("照片墙已满 " + PHOTO_MAX + " 张，删掉旧的再拍"); return; }
        var picked = (ui.photoCat && ui.photoCat !== "all") ? ui.photoCat : "eat";
        var imgData = "";
        modalBox.innerHTML = '<div class="mhead"><h3>拍一张成就照</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<form id="mform" novalidate>' +
          '<div class="field"><label>是哪一类</label><div class="chips" id="pw-cats">' + PHOTO_CATS.map(function(c){
            return '<button type="button" class="chip' + (c.key === picked ? " active" : "") + '" data-pw-cat="' + c.key + '">' + c.label + "</button>";
          }).join("") + "</div></div>" +
          '<div class="field"><label for="pw-photo">照片（只存本机，自动压缩）</label><input type="file" id="pw-photo" accept="image/*" capture="environment" /><div class="cal-photo-prev" id="pw-prev"></div></div>' +
          '<div class="field"><label for="pw-note">一句话（可选）</label><input type="text" id="pw-note" maxlength="40" placeholder="比如：第一次跑完 5 公里" /></div>' +
          '<div class="mfoot"><button type="button" class="btn ghost" id="mcancel">取消</button><button type="submit" class="btn">上墙</button></div></form>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
        document.getElementById("pw-cats").addEventListener("click", function(e){
          var b = e.target.closest("[data-pw-cat]"); if(!b) return;
          picked = b.getAttribute("data-pw-cat");
          modalBox.querySelectorAll("[data-pw-cat]").forEach(function(x){ x.classList.toggle("active", x === b); });
        });
        document.getElementById("pw-photo").addEventListener("change", function(e){
          var f = e.target.files && e.target.files[0];
          if(!f) return;
          compressCalPhoto(f, function(dataUrl, err){
            if(!dataUrl){ toast(err === "tooBig" ? "这张照片压完还是太大，换一张试试" : "这张照片读不出来，换一张试试"); e.target.value = ""; return; }
            imgData = dataUrl;
            document.getElementById("pw-prev").innerHTML = '<img src="' + imgData + '" alt="已选照片" />';
          });
        });
        document.getElementById("mform").addEventListener("submit", function(e){
          e.preventDefault();
          if(!imgData){ toast("先拍一张或选一张照片"); return; }
          DB.photos = DB.photos || [];
          DB.photos.push({ id: uid(), cat: picked, img: imgData,
            note: document.getElementById("pw-note").value.trim(), date: todayStr(), createdAt: Date.now() });
          ui.folds["photo-wall"] = true;
          save(); render(); closeModal(); toast("已上墙");
        });
      }
      function viewPhoto(id){
        var p = findItem("photos", id);
        if(!p) return;
        var c = photoCat(p.cat);
        modalBox.innerHTML = '<div class="mhead"><h3>' + esc(c.label) + (p.note ? " · " + esc(p.note) : "") + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<img src="' + p.img + '" alt="成就照片" style="width:100%;border-radius:14px" />' +
          '<p class="hint" style="margin-top:8px">' + esc(fmtDate(p.date)) + '</p>' +
          '<div class="mfoot"><button type="button" class="btn ghost" id="pw-del">删除</button><button type="button" class="btn" id="mcancel">知道了</button></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
        document.getElementById("pw-del").addEventListener("click", function(){ closeModal(); doSoftDelete("photo-del", id); });
      }
      pomoLoadState();

      /* ================= v54 创新三件套：习惯打卡 / 待办分组 / 白噪音 =================
         全部本地存储、不登录；只借思路，文案图标自制。 */
      function addDaysStr(ds, n){ var d = parseD(ds); d.setDate(d.getDate() + n); return dateStr(d); }

      /* ---- 习惯打卡（今日计划页） ---- */
      var HABIT_COLORS = ["#f2603c", "#2f9e6e", "#4a90d9", "#b02a5b", "#7c5cd6", "#d98a00"];
      function habitsLive(){ return (DB.habits || []).filter(function(x){ return !x.deleted_at; }); }
      function ensureHabitsSeeded(){
        DB.settings = DB.settings || {};
        if(DB.settings.habitsSeeded) return;
        DB.habits = DB.habits || [];
        if(!DB.habits.length){
          DB.habits = [
            { id: uid(), name: "早起", period: "day", target: 1, logs: {}, createdAt: Date.now() },
            { id: uid(), name: "背单词", period: "day", target: 1, logs: {}, createdAt: Date.now() },
            { id: uid(), name: "运动", period: "week", target: 3, logs: {}, createdAt: Date.now() }
          ];
        }
        DB.settings.habitsSeeded = true;
        save();
      }
      function habitCountOn(h, ds){ return Math.max(0, +((h.logs || {})[ds]) || 0); }
      function habitWeekCount(h, offset){
        return weekDates(offset || 0).reduce(function(s, ds){ return s + habitCountOn(h, ds); }, 0);
      }
      function habitStreak(h){
        var target = Math.max(1, +h.target || 1), n = 0, i;
        if(h.period === "week"){
          i = habitWeekCount(h, 0) >= target ? 0 : -1;
          while(habitWeekCount(h, i) >= target){ n++; i--; }
          return n;
        }
        var ds = todayStr();
        if(habitCountOn(h, ds) < target) ds = addDaysStr(ds, -1);
        while(habitCountOn(h, ds) >= target){ n++; ds = addDaysStr(ds, -1); }
        return n;
      }
      function habitCardHTML(){
        ensureHabitsSeeded();
        var list = habitsLive(), today = todayStr();
        var h = '<section class="glass card" data-test="habit-card"><h2>习惯打卡</h2>' +
          '<p class="hint">断了也没关系，今天重新开始就好。</p>';
        if(!list.length) h += emptyActionHTML("还没有习惯，先定一个小目标吧。", "＋ 新建习惯", "habit-add");
        h += list.map(function(hb, idx){
          var target = Math.max(1, +hb.target || 1);
          var todayN = habitCountOn(hb, today);
          var streak = habitStreak(hb);
          var doneToday = hb.period === "week" ? habitWeekCount(hb, 0) >= target : todayN >= target;
          var meta = hb.period === "week"
            ? "每周目标 " + target + " 次 · 本周 " + habitWeekCount(hb, 0) + "/" + target + " · 连续 " + streak + " 周"
            : "每天目标 " + target + " 次 · 今天 " + todayN + "/" + target + " · 连续 " + streak + " 天";
          var cells = "";
          for(var i = 6; i >= 0; i--){
            var ds = addDaysStr(today, -i), c = habitCountOn(hb, ds);
            var frac = hb.period === "week" ? (c > 0 ? 100 : 0) : Math.min(100, Math.round(c / target * 100));
            cells += '<span class="habit-cell' + (ds === today ? " today" : "") + '" title="' + ds + '"><i style="width:' + frac + '%"></i></span>';
          }
          return '<div class="habit-row" data-test="habit-row" data-name="' + esc(hb.name) + '">' +
            '<span class="habit-ic" style="background:linear-gradient(140deg,' + HABIT_COLORS[idx % HABIT_COLORS.length] + ',' + HABIT_COLORS[(idx + 2) % HABIT_COLORS.length] + ')" aria-hidden="true">' + esc((hb.name || "习").slice(0, 1)) + "</span>" +
            '<div class="habit-main"><div class="habit-name">' + esc(hb.name) + '</div>' +
            '<div class="habit-meta">' + esc(meta) + '</div>' +
            '<div class="habit-week" aria-hidden="true">' + cells + "</div></div>" +
            '<div class="habit-ops">' +
            '<button type="button" class="habit-check' + (doneToday ? " done" : "") + '" data-action="habit-check" data-id="' + hb.id + '">' + (doneToday ? "已达标 ✓" : "打卡 +1") + "</button>" +
            '<span class="habit-mini">' +
            (todayN > 0 ? '<button type="button" data-action="habit-undo" data-id="' + hb.id + '">撤销</button>' : "") +
            '<button type="button" data-action="habit-edit" data-id="' + hb.id + '">编辑</button>' +
            '<button type="button" data-action="habit-del" data-id="' + hb.id + '" aria-label="删除习惯">删除</button>' +
            "</span></div></div>";
        }).join("");
        h += '<div style="margin-top:14px"><button type="button" class="btn ghost sm" data-action="habit-add">＋ 新建习惯</button></div>';
        return h + "</section>";
      }
      function openHabitForm(hb){
        var isEdit = !!(hb && hb.id);
        formModal(isEdit ? "编辑习惯" : "新建习惯", [
          { name: "name", label: "习惯名称", required: true, value: isEdit ? hb.name : "", placeholder: "比如：早起 / 背单词 / 喝水" },
          { name: "period", label: "打卡周期", type: "select", options: ["每天", "每周"], value: isEdit && hb.period === "week" ? "每周" : "每天" },
          { name: "target", label: "目标次数", type: "number", min: 1, value: isEdit ? Math.max(1, +hb.target || 1) : 1, placeholder: "1" }
        ], isEdit ? "保存" : "新建", function(d){
          if(!d.name) return;
          var period = d.period === "每周" ? "week" : "day";
          var target = Math.max(1, Math.min(99, parseInt(d.target, 10) || 1));
          if(isEdit){ hb.name = d.name; hb.period = period; hb.target = target; }
          else { DB.habits = DB.habits || []; DB.habits.push({ id: uid(), name: d.name, period: period, target: target, logs: {}, createdAt: Date.now() }); }
          save(); render(); toast(isEdit ? "习惯已保存" : "习惯已建好，今天就可以打卡");
        });
      }

      /* ---- 待办分组 ---- */
      function todoGroupsLive(){ return (DB.todoGroups || []).filter(function(g){ return !g.deleted_at; }); }
      function groupNameOf(t){
        if(!t || !t.groupId) return "";
        var g = todoGroupsLive().filter(function(x){ return x.id === t.groupId; })[0];
        return g ? g.name : "";
      }
      function sortTodosByPeriod(items){
        return items.slice().sort(function(a, b){
          var pa = PERIODS.indexOf(a.period), pb = PERIODS.indexOf(b.period);
          if(pa !== pb) return pa - pb;
          return (a.createdAt || 0) - (b.createdAt || 0);
        });
      }
      function planTodayListHTML(tList){
        var groups = todoGroupsLive();
        if(!groups.length){
          var h0 = "";
          PERIODS.forEach(function(p){
            var items = tList.filter(function(t){ return t.period === p; });
            if(!items.length) return;
            h0 += '<div class="period-label">' + p + "</div>" + items.map(function(t){ return todoRow(t, false); }).join("");
          });
          return h0;
        }
        var buckets = groups.map(function(g){
          return { id: g.id, name: g.name, items: tList.filter(function(t){ return t.groupId === g.id; }) };
        });
        buckets.push({ id: "", name: "未分组", items: tList.filter(function(t){
          return !t.groupId || !groups.some(function(g){ return g.id === t.groupId; });
        }) });
        var h = "";
        buckets.forEach(function(b){
          if(!b.items.length && b.id === "") return;
          var done = b.items.filter(function(t){ return t.done; }).length;
          var open = ui.folds["tg-" + (b.id || "none")] !== false;
          h += '<div class="todo-group" data-test="todo-group" data-group="' + esc(b.name) + '">' +
            '<button type="button" class="todo-group-head" data-action="todo-group-fold" data-id="' + b.id + '" aria-expanded="' + open + '">' +
            '<span class="todo-group-name">' + esc(b.name) + '</span>' +
            '<span class="todo-group-count">' + done + "/" + b.items.length + " 已完成</span>" +
            (b.id ? '<span class="todo-group-del" data-action="todo-group-del" data-id="' + b.id + '">删除分组</span>' : "") +
            '<span class="todo-group-arrow">' + (open ? "▾" : "▸") + "</span></button>" +
            (open ? (b.items.length
              ? sortTodosByPeriod(b.items).map(function(t){ return todoRow(t, false); }).join("")
              : '<div class="empty" style="padding:10px">这个组今天还没有待办</div>') : "") +
            "</div>";
        });
        return h;
      }


      /* ---- 白噪音（Web Audio 现场生成，无外部音频文件） ---- */
      var NOISE_TYPES = [
        { k: "off", name: "关闭" }, { k: "rain", name: "雨声" }, { k: "wind", name: "风声" },
        { k: "fire", name: "篝火" }, { k: "hum", name: "嗡鸣" }
      ];
      var noise = { ctx: null, master: null, nodes: [], timers: [], type: "off", playing: false, preview: false };
      window.__wlNoise = noise;
      function noiseSettings(){
        DB.settings = DB.settings || {};
        if(!DB.settings.noiseType) DB.settings.noiseType = "off";
        if(DB.settings.noiseVol == null) DB.settings.noiseVol = 50;
        return DB.settings;
      }
      function noiseName(k){
        var t = NOISE_TYPES.filter(function(x){ return x.k === k; })[0];
        return t ? t.name : "关闭";
      }
      function noiseBuffer(ctx, brown){
        var len = ctx.sampleRate * 2;
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = buf.getChannelData(0), last = 0;
        for(var i = 0; i < len; i++){
          var w = Math.random() * 2 - 1;
          if(brown){ last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
          else d[i] = w;
        }
        return buf;
      }
      function noiseSrc(ctx, brown){
        var s = ctx.createBufferSource();
        s.buffer = noiseBuffer(ctx, brown);
        s.loop = true;
        noise.nodes.push(s);
        return s;
      }
      function noiseFilter(ctx, type, freq, q){
        var f = ctx.createBiquadFilter();
        f.type = type; f.frequency.value = freq; if(q) f.Q.value = q;
        noise.nodes.push(f);
        return f;
      }
      function noiseGain(ctx, v){
        var g = ctx.createGain(); g.gain.value = v;
        noise.nodes.push(g);
        return g;
      }
      function noiseStop(){
        noise.timers.forEach(function(t){ clearTimeout(t); });
        noise.timers = [];
        noise.nodes.forEach(function(n){
          try{ if(n.stop) n.stop(); }catch(e){}
          try{ n.disconnect(); }catch(e){}
        });
        noise.nodes = [];
        noise.playing = false;
        noise.preview = false;
        noisePaint();
      }
      function noiseCrackle(ctx){
        if(!noise.playing || noise.type !== "fire") return;
        try{
          var s = ctx.createBufferSource();
          s.buffer = noiseBuffer(ctx, false);
          var f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1400 + Math.random() * 1600; f.Q.value = 1.2;
          var g = ctx.createGain();
          var t0 = ctx.currentTime;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.16, t0 + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07 + Math.random() * 0.06);
          s.connect(f); f.connect(g); g.connect(noise.master);
          s.start(t0, Math.random() * 1.5); s.stop(t0 + 0.2);
        }catch(e){}
        noise.timers.push(setTimeout(function(){ noiseCrackle(ctx); }, 90 + Math.random() * 420));
      }
      function noisePlay(type){
        if(type === "off"){ noiseStop(); return; }
        var keepPreview = noise.preview;
        noiseStop();
        noise.preview = keepPreview;
        try{
          var AC = window.AudioContext || window.webkitAudioContext;
          if(!AC){ toast("这个浏览器不支持白噪音播放"); return; }
          if(!noise.ctx) noise.ctx = new AC();
          var ctx = noise.ctx;
          if(ctx.state === "suspended") ctx.resume();
          noise.master = ctx.createGain();
          noise.master.gain.value = (Math.max(0, Math.min(100, +noiseSettings().noiseVol || 0)) / 100) * 0.5;
          noise.master.connect(ctx.destination);
          noise.nodes.push(noise.master);
          if(type === "rain"){
            var r1 = noiseSrc(ctx, false), rf = noiseFilter(ctx, "lowpass", 1500), rg = noiseGain(ctx, 0.85);
            r1.connect(rf); rf.connect(rg); rg.connect(noise.master); r1.start();
            var r2 = noiseSrc(ctx, false), rf2 = noiseFilter(ctx, "highpass", 4200), rg2 = noiseGain(ctx, 0.10);
            r2.connect(rf2); rf2.connect(rg2); rg2.connect(noise.master); r2.start();
          } else if(type === "wind"){
            var w1 = noiseSrc(ctx, true), wf = noiseFilter(ctx, "lowpass", 420, 0.8), wg = noiseGain(ctx, 1.15);
            w1.connect(wf); wf.connect(wg); wg.connect(noise.master); w1.start();
            var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
            var lfoG = ctx.createGain(); lfoG.gain.value = 190;
            lfo.connect(lfoG); lfoG.connect(wf.frequency); lfo.start();
            noise.nodes.push(lfo, lfoG);
            var lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.045;
            var lfo2G = ctx.createGain(); lfo2G.gain.value = 0.32;
            lfo2.connect(lfo2G); lfo2G.connect(wg.gain); lfo2.start();
            noise.nodes.push(lfo2, lfo2G);
          } else if(type === "fire"){
            var f1 = noiseSrc(ctx, true), ff = noiseFilter(ctx, "lowpass", 380), fg = noiseGain(ctx, 1.25);
            f1.connect(ff); ff.connect(fg); fg.connect(noise.master); f1.start();
          } else {
            var h1 = noiseSrc(ctx, false), hf = noiseFilter(ctx, "lowpass", 480), hg = noiseGain(ctx, 0.8);
            h1.connect(hf); hf.connect(hg); hg.connect(noise.master); h1.start();
            [55, 110].forEach(function(fr, i){
              var o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = fr;
              var og = noiseGain(ctx, i === 0 ? 0.05 : 0.02);
              o.connect(og); og.connect(noise.master); o.start();
              noise.nodes.push(o);
            });
          }
          noise.type = type;
          noise.playing = true;
          if(type === "fire") noiseCrackle(ctx);
        }catch(e){ noise.playing = false; }
        noisePaint();
      }
      function noiseSync(){
        var t = noiseSettings().noiseType;
        if(t !== "off" && pomo.running && pomo.phase === "focus"){
          noise.preview = false;
          if(!noise.playing || noise.type !== t) noisePlay(t);
        } else if(noise.playing && !noise.preview){
          noiseStop();
        }
      }
      function noiseSetVol(v){
        var s = noiseSettings();
        s.noiseVol = Math.max(0, Math.min(100, Math.round(+v || 0)));
        if(noise.master && noise.ctx) noise.master.gain.value = (s.noiseVol / 100) * 0.5;
        save();
      }
      function noiseStateText(){
        var t = noiseSettings().noiseType;
        if(noise.playing) return "正在播放 · " + noiseName(noise.type);
        if(t === "off") return "专注时陪你安静下来";
        return "已选" + noiseName(t) + "，开始专注自动播放";
      }
      function noisePaint(){
        var row = document.querySelector("[data-test='noise-row']");
        if(row){
          row.setAttribute("data-noise-type", noiseSettings().noiseType);
          row.setAttribute("data-noise-playing", noise.playing ? "1" : "0");
          row.querySelectorAll("[data-noise-chip]").forEach(function(b){
            b.classList.toggle("on", b.getAttribute("data-noise-chip") === noiseSettings().noiseType);
          });
          var st = document.getElementById("noiseState");
          if(st) st.textContent = noiseStateText();
        }
        document.querySelectorAll("[data-imm-noise]").forEach(function(b){
          b.classList.toggle("on", b.getAttribute("data-imm-noise") === noiseSettings().noiseType);
        });
      }
      function noiseRowHTML(){
        var s = noiseSettings();
        return '<div class="noise-row" data-test="noise-row" data-noise-type="' + esc(s.noiseType) + '" data-noise-playing="' + (noise.playing ? "1" : "0") + '">' +
          '<div class="noise-head">白噪音<span class="noise-state" id="noiseState">' + esc(noiseStateText()) + "</span></div>" +
          '<div class="noise-chips">' + NOISE_TYPES.map(function(t){
            return '<button type="button" class="noise-chip' + (s.noiseType === t.k ? " on" : "") + '" data-action="noise-set" data-noise="' + t.k + '" data-noise-chip="' + t.k + '" aria-pressed="' + (s.noiseType === t.k) + '">' + t.name + "</button>";
          }).join("") + "</div>" +
          '<label class="noise-vol">音量<input type="range" min="0" max="100" step="1" value="' + Math.max(0, Math.min(100, +s.noiseVol || 0)) + '" id="noiseVol" aria-label="白噪声音量" /></label></div>';
      }
      function immNoiseHTML(){
        var s = noiseSettings();
        return '<div class="imm-noise" data-test="imm-noise">' + NOISE_TYPES.map(function(t){
          return '<button type="button" class="' + (s.noiseType === t.k ? "on" : "") + '" data-imm="noise" data-noise="' + t.k + '" data-imm-noise="' + t.k + '">' + t.name + "</button>";
        }).join("") + "</div>";
      }
      function noisePick(type){
        var s = noiseSettings();
        s.noiseType = type;
        save();
        if(type === "off"){ noiseStop(); toast("白噪音已关闭"); return; }
        noise.preview = !(pomo.running && pomo.phase === "focus");
        noisePlay(type);
        toast(noise.preview ? "试听" + noiseName(type) + "，开始专注会自动播放" : "白噪音：" + noiseName(type));
      }

      /* ===== v54 拍一下记热量:营养素估算+分析(离线本地规则,无AI无key) ===== */
      var FOOD_MACRO = {f01:[2.6,.3,25.9],f02:[2.5,.5,24.5],f03:[7,1.1,47],f04:[6.5,2,44],f05:[9,9,29],f06:[8.5,11,30],f07:[7,8,42],f08:[8.5,4.5,54],f09:[15,6.7,62],f10:[4,.9,22.8],f11:[1.6,.2,23],f12:[2,.2,17.2],f13:[1.1,.3,9.8],f14:[4.5,7,28],f15:[5,8,29],f16:[1.8,.4,24],f17:[3.5,4.5,22],f18:[6.9,17.6,51],f19:[3.5,3,33],f20:[9,11,38],f21:[13.3,8.8,2.8],f22:[24.6,1.9,0],f23:[20,9,0],f24:[20.3,6.2,1.5],f25:[20.2,4.2,2],f26:[19,14.1,0],f27:[16.6,5.2,0],f28:[18.6,.8,2.8],f29:[8.1,3.7,4.2],f30:[3,3.2,3.4],f31:[2.5,2.7,9.3],f32:[25.7,23.5,3.5],f33:[14,10.4,7.6],f34:[5.2,3.4,2.6],f35:[13.3,8.8,2.8],f36:[.9,.2,3.5],f37:[.8,.2,2.9],f38:[1.3,.3,2.1],f39:[4.1,.6,4.3],f40:[1,.2,7.7],f41:[1.5,.2,3.2],f42:[.2,.2,13.7],f43:[1.4,.2,22],f44:[.8,.2,11.1],f45:[.4,.2,13.3],f46:[.5,.2,10.3],f47:[.6,.2,5.8],f48:[1,.2,7.1],f49:[1.1,.6,14.5],f50:[1.1,.2,13.9],f51:[0,0,10.6],f52:[0,0,10.6],f53:[.7,.2,10.5],f54:[.2,0,.5],f55:[3,3.5,5],f56:[1.5,2.5,17],f57:[.4,0,3.6],f58:[4.8,48,47],f59:[7,18,66],f60:[9,40,51],f61:[6,14,42],f62:[18,20,40],f63:[22,18,14],f64:[4,15,44],f65:[14,16,44]};
      function calGoal(){ var g = DB.settings && +DB.settings.calGoal; return g > 0 ? g : 2000; }
      function calMacroOf(x){
        if(x && (+x.p || +x.f || +x.c)) return { p: +x.p || 0, f: +x.f || 0, c: +x.c || 0 };
        var m = x && x.foodId ? FOOD_MACRO[x.foodId] : null;
        var amt = +((x && x.amount)) || 0;
        if(m){ var k = x.unit === "份" ? amt : amt / 100; return { p: m[0] * k, f: m[1] * k, c: m[2] * k }; }
        var t = +((x && x.totalKcal)) || 0;
        return { p: t * .15 / 4, f: t * .30 / 9, c: t * .55 / 4 };
      }
      function calDayTotals(ds){
        var t = { kcal: 0, p: 0, f: 0, c: 0, n: 0 };
        (DB.calLogs || []).forEach(function(x){
          if(x.date !== ds) return;
          t.kcal += +x.totalKcal || 0; t.n++;
          var m = calMacroOf(x); t.p += m.p; t.f += m.f; t.c += m.c;
        });
        return t;
      }
      function calAnalysisHTML(){
        var goal = calGoal();
        var today = calDayTotals(ui.calDate);
        var pct = Math.min(100, Math.round(today.kcal / goal * 100));
        var C = 2 * Math.PI * 44;
        var ring = '<svg viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="44" fill="none" stroke="rgba(127,127,127,.22)" stroke-width="10"/><circle cx="52" cy="52" r="44" fill="none" stroke="' + (today.kcal > goal ? "#c22e2e" : "#c2541a") + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (C * pct / 100).toFixed(1) + " " + C.toFixed(1) + '"/></svg>';
        var pk = today.p * 4, fk = today.f * 9, ck = today.c * 4, mk = pk + fk + ck;
        var pp = mk ? Math.round(pk / mk * 100) : 0, fp = mk ? Math.round(fk / mk * 100) : 0, cp = mk ? Math.max(0, 100 - pp - fp) : 0;
        var macro = mk
          ? '<div class="cal-macro-bar"><i style="width:' + pp + '%;background:#c2541a"></i><i style="width:' + fp + '%;background:#e0a83c"></i><i style="width:' + cp + '%;background:#5b8c5a"></i></div>' +
            '<div class="cal-macro-leg"><span><i class="cal-dot" style="background:#c2541a"></i>蛋白 <b>' + Math.round(today.p) + "克</b> " + pp + '%</span><span><i class="cal-dot" style="background:#e0a83c"></i>脂肪 <b>' + Math.round(today.f) + "克</b> " + fp + '%</span><span><i class="cal-dot" style="background:#5b8c5a"></i>碳水 <b>' + Math.round(today.c) + "克</b> " + cp + "%</span></div>"
          : '<div class="hint">记一餐后，这里会显示蛋白 / 脂肪 / 碳水占比（估算）。</div>';
        var days = [], base = new Date(ui.calDate + "T12:00:00");
        for(var i = 6; i >= 0; i--){
          var d = new Date(base); d.setDate(d.getDate() - i);
          var ds = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
          days.push({ ds: ds, lab: "日一二三四五六"[d.getDay()], t: calDayTotals(ds) });
        }
        var logged = days.filter(function(x){ return x.t.n > 0; });
        var avg = logged.length ? Math.round(logged.reduce(function(s, x){ return s + x.t.kcal; }, 0) / logged.length) : 0;
        var maxK = Math.max(goal, avg, days.reduce(function(s, x){ return Math.max(s, x.t.kcal); }, 0), 1);
        var bars = days.map(function(x){
          var h = Math.max(3, Math.round(x.t.kcal / maxK * 62));
          return '<div class="cal-week-col' + (x.ds === ui.calDate ? " today" : "") + '" title="' + x.ds + " 约" + x.t.kcal + '千卡"><div class="cal-week-bar" style="height:' + h + 'px"></div><span>周' + x.lab + "</span></div>";
        }).join("");
        var avgLine = avg ? '<div class="cal-week-avg" style="bottom:' + (18 + Math.round(avg / maxK * 62)) + 'px"><span>日均 ' + avg + "</span></div>" : "";
        var sum;
        if(!logged.length) sum = "近 7 天还没记过饮食。点上面「拍一下，记热量」，拍张照、选食物、定份量，几秒就记好。";
        else {
          var pAvg = Math.round(logged.reduce(function(s, x){ return s + x.t.p; }, 0) / logged.length);
          var trend = avg > goal * 1.1 ? "日均比目标高一截，下一餐可以清淡点" : (avg < goal * 0.8 ? "日均低于目标，别饿着自己，正常吃饱" : "日均和目标很接近，节奏不错");
          sum = "近 7 天记了 " + logged.length + " 天，日均约 " + avg + " 千卡（目标 " + goal + "），" + trend + "。蛋白日均约 " + pAvg + " 克" + (pAvg < 60 ? "，偏少，鸡蛋、牛奶、鸡胸肉可以多来点。" : "，够用了。");
        }
        return '<div class="cal-analysis" data-test="cal-analysis"><div class="cal-an-head">热量分析<span class="sp"></span><button type="button" class="btn ghost sm" data-action="cal-goal">目标 ' + goal + ' 千卡/天</button></div>' +
          '<div class="cal-ring-row"><div class="cal-ring" data-test="cal-ring">' + ring + '<div class="cal-ring-c"><b>' + today.kcal + '</b><span>/ ' + goal + " 千卡 · " + pct + "%</span></div></div>" +
          '<div class="cal-macro"><div style="font-weight:700;font-size:13.5px;margin-bottom:6px">三大营养素（估算）</div>' + macro + "</div></div>" +
          '<div class="cal-week" data-test="cal-week"><div class="cal-week-bars">' + bars + "</div>" + avgLine + "</div>" +
          '<div class="cal-week-sum">' + esc(sum) + "</div></div>";
      }
      function calFreqFoods(){
        var cnt = {};
        (DB.calLogs || []).forEach(function(x){ if(x.foodId) cnt[x.foodId] = (cnt[x.foodId] || 0) + 1; });
        return Object.keys(cnt).sort(function(a, b){ return cnt[b] - cnt[a]; }).slice(0, 6).map(foodById).filter(Boolean);
      }

      /* ===== v54 今日一句:自制双语短句按日轮换,点按换一句(借编号语录卡排版,文案自制) ===== */
      var QUOTES = [
        ["慢慢来，比较快。","Slow is smooth, smooth is fast."],
        ["今天也要好好吃饭。","Eat well today; you deserve it."],
        ["把小事做完，就是大事。","Finish the small things; they add up."],
        ["累了就歇会儿，天不会塌。","Rest when tired; the sky can wait."],
        ["先完成，再完美。","Done is better than perfect."],
        ["阳光会照到每一个早起的人。","Morning light finds those who rise."],
        ["一步一步，也能走很远。","Step by step, you go far."],
        ["给自己留一杯热茶的时间。","Leave time for a warm cup of tea."],
        ["不懂就问，不丢人。","Asking questions is never shameful."],
        ["今天的努力，明天会记得。","Tomorrow remembers today's effort."],
        ["心放宽，路就宽。","A wider heart makes a wider road."],
        ["睡个好觉，是最便宜的充电。","Good sleep is the cheapest recharge."],
        ["别和别人比，和昨天的自己比。","Compare with yesterday's you."],
        ["热爱可抵岁月漫长。","Love what you do; time will pass gently."],
        ["小步快跑，持续向前。","Small steps, steady pace, keep going."],
        ["把烦恼写下来，它就变小了。","Write worries down; they shrink."],
        ["运动出汗，烦恼减半。","Sweat a little, worry half as much."],
        ["读书是给大脑开窗。","Reading opens windows in the mind."],
        ["笑一笑，没什么大不了。","Smile; it is not that serious."],
        ["专注当下这一件小事。","Focus on this one small thing."],
        ["好好吃饭，好好睡觉，好好学习。","Eat well, sleep well, learn well."],
        ["困难是暂时的，本事是自己的。","Hardship is temporary; skill is yours."],
        ["给明天留个好开始。","Leave tomorrow a good beginning."],
        ["不慌不忙，自有答案。","Stay calm; answers will come."],
        ["每一次打卡，都是对自己的交代。","Every check-in is a promise kept."],
        ["风会停，雨会晴，你会好。","Wind stops, rain clears, you will be fine."],
        ["把日子过成喜欢的样子。","Live your days the way you like."],
        ["认真吃饭的人，运气不会差。","Those who eat with care attract luck."],
        ["学一点，是一点。","Learn a little, gain a little."],
        ["对自己温柔一点。","Be gentle with yourself."],
        ["今天也是值得期待的一天。","Today is worth looking forward to."],
        ["坚持的意义，是回头时不后悔。","Persistence means no regrets looking back."]
      ];
      function quoteHTML(){
        var d = new Date();
        var dayIdx = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
        var idx = ((dayIdx + (ui.quoteOff || 0)) % QUOTES.length + QUOTES.length) % QUOTES.length;
        var q = QUOTES[idx];
        return '<button type="button" class="quote-line" data-action="quote-next" data-test="quote-line" aria-label="今日一句，点按换一句">' +
          '<span class="quote-no">No.' + String(idx + 1).padStart(2, "0") + '</span>' +
          '<span class="quote-txt"><span class="quote-zh">' + esc(q[0]) + '</span><span class="quote-en">' + esc(q[1]) + "</span></span>" +
          '<span class="quote-next">换一句 ›</span></button>';
      }

      /* ================= v46 心情/能量打卡（健身与饮食页） =================
         每天一条 DB.moodLogs，只存本地；日常记录，不是医疗/心理诊断。
         与首页三选一状态卡（DB.moods）分开存，保存今日打卡时同步首页状态。 */
      var MOOD_LEVELS = ["很差", "不太好", "一般", "不错", "很好"];
      var moodDraft = { date: "", mood: 0, energy: 0, note: "", recId: "", recUpdatedAt: 0 };
      function moodLogFor(date){
        return (DB.moodLogs || []).filter(function(x){ return x.date === date && !x.deleted_at; })[0] || null;
      }
      function moodFaceSVG(level){
        /* 原创简单脸：圆脸＋两眼＋嘴弧，弧度随档位变，不搬官方表情原图 */
        var mouth = ["M14 27 Q20 21 26 27", "M14 26 Q20 23 26 26", "M14 25 L26 25", "M14 23 Q20 28 26 23", "M13 22 Q20 30 27 22"][level - 1];
        return '<svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true" focusable="false">' +
          '<circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="2.4"/>' +
          '<circle cx="14" cy="16" r="1.9" fill="currentColor"/><circle cx="26" cy="16" r="1.9" fill="currentColor"/>' +
          '<path d="' + mouth + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
      }
      function moodDraftSync(){
        var today = todayStr();
        var rec = moodLogFor(today);
        var recId = rec ? rec.id : "";
        var recUp = rec ? (rec.updatedAt || rec.createdAt || 0) : 0;
        /* 记录被外部改动（导入备份、回收站恢复）时草稿跟着重同步；
           自己未保存的点选不动记录，不会被冲掉 */
        if(moodDraft.date === today && moodDraft.recId === recId && moodDraft.recUpdatedAt === recUp) return;
        moodDraft = { date: today, mood: rec ? (+rec.mood || 0) : 0, energy: rec ? (+rec.energy || 0) : 0, note: rec ? (rec.note || "") : "", recId: recId, recUpdatedAt: recUp };
      }
      function moodPaint(){
        document.querySelectorAll('[data-action="mood-pick"]').forEach(function(b){
          b.classList.toggle("on", +b.getAttribute("data-v") === moodDraft.mood);
        });
        document.querySelectorAll('[data-action="energy-pick"]').forEach(function(b){
          b.classList.toggle("on", +b.getAttribute("data-v") === moodDraft.energy);
        });
      }
      function moodWeekHTML(){
        var days = [], moodSum = 0, moodN = 0, enSum = 0, enN = 0;
        for(var i = 6; i >= 0; i--){
          var d = new Date(); d.setDate(d.getDate() - i);
          var ds = dateStr(d);
          var rec = moodLogFor(ds);
          days.push({ ds: ds, wd: "日一二三四五六"[d.getDay()], mood: rec ? (+rec.mood || 0) : 0, energy: rec ? (+rec.energy || 0) : 0 });
          if(rec){ moodSum += +rec.mood || 0; moodN++; enSum += +rec.energy || 0; enN++; }
        }
        return '<div class="mood-week" data-test="mood-week">' + days.map(function(x){
          return '<div class="mood-day' + (x.ds === todayStr() ? " today" : "") + '">' +
            '<span class="mood-bars"><i class="mood-bar m" style="height:' + (x.mood ? x.mood * 20 : 4) + '%"></i><i class="mood-bar e" style="height:' + (x.energy ? x.energy * 20 : 4) + '%"></i></span>' +
            '<span class="mood-day-lab">周' + x.wd + "</span></div>";
        }).join("") + "</div>" +
        '<div class="mood-legend"><span><i class="mood-dot m"></i>心情</span><span><i class="mood-dot e"></i>能量</span>' +
        (moodN ? '<span class="mood-avg">近 7 天平均心情 ' + (moodSum / moodN).toFixed(1) + " · 平均能量 " + (enSum / enN).toFixed(1) + "</span>" : '<span class="mood-avg">近 7 天还没记过</span>') + "</div>";
      }
      function moodLogCardHTML(){
        moodDraftSync();
        var today = todayStr();
        var rec = moodLogFor(today);
        var hist = (DB.moodLogs || []).filter(function(x){ return !x.deleted_at; })
          .slice().sort(function(a,b){ return a.date < b.date ? 1 : -1; }).slice(0, 10);
        var h = '<section class="glass card" style="margin-top:14px" data-test="mood-card"><h2>心情与能量</h2>' +
          '<p class="hint">日常记录，不是医疗或心理诊断。</p>' +
          '<div class="moodlog-lab">今天心情怎么样？</div>' +
          '<div class="mood-faces">' + MOOD_LEVELS.map(function(lab, i){
            var v = i + 1;
            return '<button type="button" class="mood-face-btn' + (moodDraft.mood === v ? " on" : "") + '" data-action="mood-pick" data-v="' + v + '" aria-label="心情：' + lab + '">' + moodFaceSVG(v) + "<span>" + lab + "</span></button>";
          }).join("") + "</div>" +
          '<div class="moodlog-lab">今天能量怎么样？<span class="moodlog-lab-sub">1 很低 · 5 很足</span></div>' +
          '<div class="energy-row">' + [1,2,3,4,5].map(function(v){
            return '<button type="button" class="energy-btn' + (moodDraft.energy === v ? " on" : "") + '" data-action="energy-pick" data-v="' + v + '" aria-label="能量 ' + v + '">' + v + "</button>";
          }).join("") + "</div>" +
          '<div class="mood-note"><input id="moodNote" type="text" maxlength="60" placeholder="一句话备注（可选），比如：下午跑完步很舒服" value="' + esc(moodDraft.note) + '" /></div>' +
          '<div class="mood-ops"><button type="button" class="btn" data-action="mood-save">' + (rec ? "更新今日打卡" : "保存今日打卡") + "</button>" +
          (rec ? '<button type="button" class="btn ghost" data-action="mood-del" data-id="' + rec.id + '">删除今日打卡</button>' : "") + "</div>" +
          moodWeekHTML();
        if(hist.length){
          h += '<div class="mood-hist">' + hist.map(function(x){
            return '<div class="row-item" data-swipe="mood-del" data-sid="' + x.id + '"><div class="main"><div class="title">' + esc(fmtDate(x.date)) + " · 心情" + esc(MOOD_LEVELS[(+x.mood || 3) - 1] || "") + " · 能量 " + (+x.energy || 0) + "</div>" +
              (x.note ? '<div class="meta">' + esc(x.note) + "</div>" : "") + "</div>" +
              '<button type="button" class="icon-btn" data-action="mood-del" data-id="' + x.id + '" aria-label="删除打卡">×</button></div>';
          }).join("") + "</div>";
        }
        return h + "</section>";
      }
      function moodSave(){
        moodDraftSync();
        if(!moodDraft.mood){ toast("先选一下今天的心情"); var mf = document.querySelector(".mood-faces"); if(mf) mf.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        if(!moodDraft.energy){ toast("再选一下今天的能量"); var er = document.querySelector(".energy-row"); if(er){ er.classList.add("need-pick"); er.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(function(){ er.classList.remove("need-pick"); }, 2400); } return; }
        var noteEl = document.getElementById("moodNote");
        var note = noteEl ? noteEl.value.trim() : moodDraft.note;
        var today = todayStr();
        var rec = moodLogFor(today);
        DB.moodLogs = DB.moodLogs || [];
        if(rec){
          rec.mood = moodDraft.mood; rec.energy = moodDraft.energy; rec.note = note; rec.updatedAt = Date.now();
        } else {
          DB.moodLogs.push({ id: uid(), date: today, mood: moodDraft.mood, energy: moodDraft.energy, note: note, createdAt: Date.now(), updatedAt: Date.now() });
        }
        moodDraft.note = note;
        /* 同步首页三选一状态卡，首页星期圆点跟着亮 */
        DB.moods = DB.moods || {};
        DB.moods[today] = moodDraft.mood >= 4 ? "good" : (moodDraft.mood === 3 ? "ok" : "tired");
        save(); render();
        toast(rec ? "今日打卡已更新" : "今日打卡已保存");
      }


      /* ================= v48 游戏转盘（游戏娱乐页） =================
         12 个预设游戏分段，勾选参与、缓动旋转出结果；配色自制深色段＋白字。
         「就玩它」复用记时长弹窗：无记录先建在玩记录。减动效下瞬时出结果。 */
      var WHEEL_COLORS = ["#8a5a00","#2f6b2a","#1d5fa8","#b02a5b","#17457e","#4a3a7a","#3f6b1e","#374151","#a81f28","#0f5c36","#9a4a08","#1e4f9e"];
      var WHEEL_SHORT = { wzry:"王者", hpjy:"和平", yuanshen:"原神", danzai:"蛋仔", lolm:"英雄", dwrg:"第五", mc:"我的", codm:"使命", valorant:"无畏", fcmobile:"FC", ow:"守望", cr:"皇室" };
      var wheel = { off: {}, angle: 0, spinning: false, resultKey: "", resultName: "" };
      function wheelItems(){
        return GAME_ICON_PRESETS.filter(function(p){ return !wheel.off[p.key]; }).map(function(p){
          return { key: p.key, name: p.name, short: WHEEL_SHORT[p.key] || p.name.slice(0, 2), bg: p.bg, initial: p.initial,
            color: WHEEL_COLORS[GAME_ICON_PRESETS.indexOf(p) % WHEEL_COLORS.length] };
        });
      }
      function wheelPt(cx, cy, r, deg){
        var a = deg * Math.PI / 180;
        return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
      }
      function wheelSVG(items){
        var cx = 150, cy = 152, r = 124, n = items.length, seg = 360 / Math.max(1, n);
        var IMGS = gameIconImgs();
        var paths = items.map(function(it, i){
          var a0 = i * seg - seg / 2, a1 = i * seg + seg / 2;
          var p0 = wheelPt(cx, cy, r, a0), p1 = wheelPt(cx, cy, r, a1);
          var large = seg > 180 ? 1 : 0;
          var d = "M" + cx + " " + cy + " L" + p0[0].toFixed(1) + " " + p0[1].toFixed(1) +
            " A" + r + " " + r + " 0 " + large + " 1 " + p1[0].toFixed(1) + " " + p1[1].toFixed(1) + " Z";
          var win = !!(wheel.resultKey && it.key === wheel.resultKey);
          var ic = IMGS[it.key]
            ? '<image href="' + IMGS[it.key] + '" x="-19" y="-19" width="38" height="38" clip-path="url(#wheelIcClip)" preserveAspectRatio="xMidYMid slice"/>'
            : '<rect x="-19" y="-19" width="38" height="38" rx="9" fill="' + it.bg + '"/>' +
              '<text x="0" y="1" fill="#ffffff" font-size="17" font-weight="800" text-anchor="middle" dominant-baseline="middle">' + esc(it.initial) + "</text>";
          return '<path class="wheel-seg' + (win ? " win" : "") + '" d="' + d + '" fill="' + it.color + '"/>' +
            (win ? '<path d="' + d + '" fill="rgba(255,209,102,.30)" pointer-events="none"/>' : "") +
            '<g transform="rotate(' + (i * seg).toFixed(1) + " " + cx + " " + cy + ')">' +
            '<g class="wheel-seg-ic" data-key="' + it.key + '" transform="translate(' + cx + " " + (cy - 99) + ')">' + ic + "</g>" +
            '<text class="wheel-seg-lab" x="' + cx + '" y="' + (cy - 64) + '">' + esc(it.short) + "</text></g>";
        }).join("");
        var studs = "";
        for(var s = 0; s < 24; s++){
          var sp = wheelPt(cx, cy, 136, s * 15);
          studs += '<circle cx="' + sp[0].toFixed(1) + '" cy="' + sp[1].toFixed(1) + '" r="3" fill="' + (s % 2 ? "rgba(255,255,255,.55)" : "#ffd166") + '"/>';
        }
        return '<svg class="wheel-svg" id="wheelSvg" viewBox="0 0 300 312" role="img" aria-label="随机选游戏转盘">' +
          "<defs>" +
          '<radialGradient id="wheelHub" cx="38%" cy="32%" r="80%">' +
          '<stop offset="0%" stop-color="#ffe1a1"/><stop offset="55%" stop-color="#f2b544"/><stop offset="100%" stop-color="#c47f17"/></radialGradient>' +
          '<linearGradient id="wheelRing" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#f6c453"/><stop offset="50%" stop-color="#b97e14"/><stop offset="100%" stop-color="#f6c453"/></linearGradient>' +
          '<clipPath id="wheelIcClip"><rect x="-19" y="-19" width="38" height="38" rx="9"/></clipPath>' +
          "</defs>" +
          '<circle cx="' + cx + '" cy="' + cy + '" r="136" fill="none" stroke="url(#wheelRing)" stroke-width="11"/>' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="142.5" fill="none" stroke="rgba(122,82,0,.55)" stroke-width="1.5"/>' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="130" fill="var(--hover)"/>' +
          '<g id="wheelG" style="transform:rotate(' + wheel.angle + 'deg);transform-origin:150px 152px">' +
          paths + studs + "</g>" +
          '<g class="wheel-hub" data-action="wheel-spin" role="button" aria-label="开始转">' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="38" fill="url(#wheelHub)" stroke="rgba(255,255,255,.9)" stroke-width="2.5"/>' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="30" fill="none" stroke="rgba(74,47,0,.35)" stroke-width="1.5" stroke-dasharray="3 4"/>' +
          '<text x="' + cx + '" y="' + (cy - 3) + '" fill="#4a2f00" font-size="16" font-weight="800" text-anchor="middle" dominant-baseline="middle">转盘</text>' +
          '<text x="' + cx + '" y="' + (cy + 14) + '" fill="#6b4700" font-size="9.5" font-weight="700" text-anchor="middle" dominant-baseline="middle">点我转</text></g>' +
          '<g class="wheel-pointer"><path d="M150 2 L164 29 Q150 38 136 29 Z" fill="#e8a93d" stroke="#7a5200" stroke-width="2" stroke-linejoin="round"/>' +
          '<circle cx="150" cy="16" r="4.5" fill="#ffffff" stroke="#7a5200" stroke-width="1.5"/></g></svg>';
      }
      function wheelResultHTML(){
        var p = gamePresetByKey(wheel.resultKey);
        var img = p ? gameIconImgs()[p.key] : "";
        var ic = img ? '<img class="wr-icon" src="' + img + '" alt="" />'
          : '<span class="wr-icon" data-key="' + wheel.resultKey + '" style="background:' + (p ? p.bg : "#7c3aed") + '">' + esc(p ? p.initial : "游") + "</span>";
        var cols = ["#f2603c","#ffffff","#2fbf8f","#4a90d9","#b02a5b","#7c5cd6"];
        var conf = "";
        for(var i = 0; i < 24; i++){
          var left = (3 + (i * 37) % 94), top = (2 + (i * 23) % 46);
          conf += '<i style="left:' + left + '%;top:' + top + '%;background:' + cols[i % cols.length] +
            ';animation-delay:' + (i * 30) + 'ms;transform:rotate(' + ((i * 47) % 70 - 35) + 'deg)"></i>';
        }
        return '<div class="wr-confetti" aria-hidden="true">' + conf + "</div>" +
          '<span class="wr-badge">转到了</span>' + ic +
          '<div class="wr-name">' + esc(wheel.resultName) + "</div>" +
          '<div class="wr-sub">就它了，别纠结，开玩吧</div>' +
          '<div class="wr-ops"><button type="button" class="wr-play" data-action="wheel-play" data-key="' + wheel.resultKey + '">就玩它，记时长</button>' +
          '<button type="button" class="wr-again" data-action="wheel-spin">再转一次</button></div>';
      }
      function wheelCardHTML(){
        var items = wheelItems();
        var h = '<section class="glass card" data-test="wheel-card"><h2>随机选游戏</h2>' +
          '<p class="hint">纠结玩什么就转一下，点游戏名取消勾选。</p>' +
          '<div class="wheel-wrap">' + wheelSVG(items) +
          (wheel.resultName
            ? '<div class="wheel-result wheel-result-card" data-test="wheel-result">' + wheelResultHTML() + "</div>"
            : '<div class="wheel-result wheel-result-wait" data-test="wheel-result">还没转，点下面开始</div>' +
              '<div class="wheel-ops"><button type="button" class="btn" data-action="wheel-spin"' + (wheel.spinning ? " disabled" : "") + ">开始转</button></div>") +
          '<div class="wheel-chips">' + GAME_ICON_PRESETS.map(function(p){
            var off = !!wheel.off[p.key];
            return '<button type="button" class="wheel-chip' + (off ? " off" : "") + '" data-action="wheel-toggle" data-key="' + p.key + '" aria-pressed="' + (!off) + '">' + esc(p.name) + "</button>";
          }).join("") + "</div></div></section>";
        return h;
      }
      function wheelSpin(){
        if(wheel.spinning) return;
        var items = wheelItems();
        if(items.length < 2){ toast("至少勾选 2 个游戏再转"); return; }
        var idx = Math.floor(Math.random() * items.length);
        var seg = 360 / items.length, center = idx * seg;
        var reduce = !!((DB.settings && DB.settings.reduceMotion) ||
          (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches));
        var cur = wheel.angle;
        var target = Math.ceil((cur + 1440) / 360) * 360 + ((360 - center) % 360);
        if(target <= cur + 720) target += 360;
        wheel.spinning = true; wheel.resultKey = ""; wheel.resultName = "";
        var g = document.getElementById("wheelG");
        document.querySelectorAll('[data-action="wheel-spin"]').forEach(function(b){ b.disabled = true; });
        var wsvg = document.getElementById("wheelSvg");
        if(wsvg && !reduce) wsvg.classList.add("spinning");
        var res = document.querySelector('[data-test="wheel-result"]');
        if(res){ res.className = "wheel-result wheel-result-wait"; res.textContent = "转起来了…"; }
        if(g){
          g.style.transition = reduce ? "none" : "transform 3.6s cubic-bezier(.12,.82,.08,1.005)";
          requestAnimationFrame(function(){ g.style.transform = "rotate(" + target + "deg)"; });
        }
        wheel.angle = target;
        setTimeout(function(){
          wheel.spinning = false;
          wheel.resultKey = items[idx].key;
          wheel.resultName = items[idx].name;
          render();
          toast("转到：" + items[idx].name);
          var card = document.querySelector(".wheel-result-card");
          if(card && card.scrollIntoView){
            try{ card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); }catch(e){ card.scrollIntoView(); }
          }
        }, reduce ? 60 : 3750);
      }
      function openGameLog(g){
        var wasCkG = checkinDoneToday();
        formModal("记一次时长 · " + g.name, [
          { name:"date", label:"日期", type:"date", value: todayStr(), required:true },
          { name:"minutes", label:"这次玩了多少分钟", type:"number", min:1, required:true, placeholder:"60" }
        ], "记下", function(d){
          var mins = +d.minutes;
          if(!(mins > 0)){ toast("时长要大于 0"); return; }
          g.sessions = g.sessions || [];
          g.sessions.push({ date: d.date || todayStr(), minutes: mins });
          g.totalMinutes = (g.totalMinutes || 0) + mins;
          if(g.status === "想玩") g.status = "在玩";
          save(); render(); toastAfterRecord(wasCkG, "已记下 " + mins + " 分钟");
        });
      }
      function wheelPlay(key){
        var p = gamePresetByKey(key);
        if(!p) return;
        var g = DB.games.filter(function(x){
          if(x.deleted_at) return false;
          if(x.iconKey === key) return true;
          var pr = gamePresetByName(x.name);
          return !!(pr && pr.key === key);
        })[0];
        if(!g){
          g = { id: uid(), name: p.name, status: "在玩", iconKey: key, iconBg: "", totalMinutes: 0, sessions: [], createdAt: Date.now() };
          DB.games.push(g); save();
        }
        openGameLog(g);
      }

      /* ================= v48 一周生活画像（首页本周总结折叠内） =================
         近 7 天本地记录汇总，数据不足如实显示还没记；canvas 绘制导出 PNG。 */
      function last7Dates(){
        var out = [];
        for(var i = 6; i >= 0; i--){
          var d = new Date(); d.setDate(d.getDate() - i);
          out.push(dateStr(d));
        }
        return out;
      }
      function portraitStats(){
        var days = last7Dates();
        function inR(d){ return days.indexOf(d) >= 0; }
        var todos = liveList("todos").filter(function(t){ return inR(t.date); });
        var done = todos.filter(function(t){ return t.done; }).length;
        var wk = liveList("workouts").filter(function(w){ return inR(w.date); });
        var wkMin = wk.reduce(function(s, w){ return s + (+w.duration || 0); }, 0);
        var sleeps = (DB.sleeps || []).filter(function(s){ return !s.deleted_at && inR(s.date) && (+s.durationMin || 0) > 0; });
        var sleepAvg = sleeps.length ? sleeps.reduce(function(s, x){ return s + (+x.durationMin || 0); }, 0) / sleeps.length : null;
        var moods = (DB.moodLogs || []).filter(function(m){ return !m.deleted_at && inR(m.date) && (+m.mood || 0) > 0; });
        var moodAvg = moods.length ? moods.reduce(function(s, x){ return s + (+x.mood || 0); }, 0) / moods.length : null;
        var focusMin = (DB.focusLogs || []).filter(function(f){ return !f.deleted_at && inR(f.date); })
          .reduce(function(s, f){ return s + (+f.minutes || 0); }, 0);
        var gameMin = 0;
        liveList("games").forEach(function(g){ (g.sessions || []).forEach(function(s){ if(inR(s.date)) gameMin += (+s.minutes || 0); }); });
        var mealDaySet = {};
        liveList("meals").forEach(function(m){ if(inR(m.date)) mealDaySet[m.date] = 1; });
        (DB.calLogs || []).forEach(function(c){ if(!c.deleted_at && inR(c.date)) mealDaySet[c.date] = 1; });
        return { days: days,
          plan: todos.length ? { done: done, total: todos.length, pct: Math.round(done / todos.length * 100) } : null,
          workout: wk.length ? { cnt: wk.length, min: wkMin } : null,
          sleepAvg: sleepAvg, moodAvg: moodAvg,
          focusMin: focusMin > 0 ? focusMin : null,
          gameMin: gameMin > 0 ? gameMin : null,
          mealDays: Object.keys(mealDaySet).length || null };
      }
      function portraitRows(st){
        return [
          ["plan", "计划完成率", st.plan ? st.plan.pct + "%（" + st.plan.done + "/" + st.plan.total + "）" : null],
          ["workout", "运动", st.workout ? st.workout.cnt + " 次 · " + st.workout.min + " 分钟" : null],
          ["sleep", "睡眠均值", st.sleepAvg === null ? null : (Math.round(st.sleepAvg / 6) / 10) + " 小时"],
          ["mood", "心情均值", st.moodAvg === null ? null : st.moodAvg.toFixed(1) + " / 5"],
          ["focus", "专注", st.focusMin === null ? null : st.focusMin + " 分钟"],
          ["game", "游戏", st.gameMin === null ? null : fmtDur(st.gameMin)],
          ["meal", "饮食记录", st.mealDays === null ? null : st.mealDays + " 天"]
        ];
      }
      function portraitHTML(){
        var st = portraitStats();
        var range = st.days[0].slice(5).replace("-", "月") + "日 – " + st.days[6].slice(5).replace("-", "月") + "日";
        return '<div class="portrait" data-test="portrait-card"><h3>一周生活画像</h3>' +
          '<p class="hint" style="margin-bottom:0">近 7 天（' + esc(range) + '），只算你记下来的。</p>' +
          '<div class="portrait-grid">' + portraitRows(st).map(function(r){
            return '<div class="portrait-item" data-test="portrait-item" data-k="' + r[0] + '"><div class="portrait-lab">' + r[1] + "</div>" +
              '<div class="portrait-val' + (r[2] === null ? " none" : "") + '">' + (r[2] === null ? "还没记" : esc(r[2])) + "</div></div>";
          }).join("") + "</div>" +
          '<div style="margin-top:12px"><button type="button" class="btn ghost sm" data-action="portrait-save">保存为图片</button></div></div>';
      }
      function portraitSave(){
        try{
          var st = portraitStats(), rows = portraitRows(st);
          var cv = document.createElement("canvas");
          cv.width = 780; cv.height = 1080;
          var ctx = cv.getContext("2d");
          var grad = ctx.createLinearGradient(0, 0, 780, 1080);
          grad.addColorStop(0, "#fff7ea"); grad.addColorStop(0.55, "#ffeef4"); grad.addColorStop(1, "#eaf6ff");
          ctx.fillStyle = grad; ctx.fillRect(0, 0, 780, 1080);
          ctx.fillStyle = "#1d1d1f";
          ctx.font = "800 52px sans-serif";
          ctx.fillText("一周生活画像", 56, 104);
          ctx.font = "600 30px sans-serif"; ctx.fillStyle = "#5f5f66";
          ctx.fillText("近 7 天 · " + st.days[0] + " 至 " + st.days[6], 56, 156);
          var y = 236;
          rows.forEach(function(r){
            ctx.font = "650 32px sans-serif"; ctx.fillStyle = "#5f5f66";
            ctx.fillText(r[1], 56, y);
            ctx.font = "800 38px sans-serif"; ctx.fillStyle = r[2] === null ? "#8a8a92" : "#1d1d1f";
            var val = r[2] === null ? "还没记" : r[2];
            ctx.fillText(val, 724 - ctx.measureText(val).width, y);
            ctx.strokeStyle = "rgba(29,29,31,.12)"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(56, y + 30); ctx.lineTo(724, y + 30); ctx.stroke();
            y += 104;
          });
          ctx.font = "600 26px sans-serif"; ctx.fillStyle = "#5f5f66";
          ctx.fillText("工作生活专属 App · 数据只存本地", 56, 1016);
          var fname = "一周生活画像-" + todayStr() + ".png";
          function dl(url){
            var a = document.createElement("a");
            a.href = url; a.download = fname;
            document.body.appendChild(a); a.click(); a.remove();
            toast("画像图片已保存");
          }
          if(cv.toBlob){
            cv.toBlob(function(blob){
              if(blob){ var u = URL.createObjectURL(blob); dl(u); setTimeout(function(){ URL.revokeObjectURL(u); }, 2000); }
              else dl(cv.toDataURL("image/png"));
            }, "image/png");
          } else dl(cv.toDataURL("image/png"));
        }catch(e){ toast("图片导出失败，换个浏览器再试"); }
      }

      /* ================= v48 沉浸式专注页 =================
         全屏大数字＋圆环进度＋自制励志语；与 v46 同一套 pomo 计时状态。
         Wake Lock 保持亮屏，不支持静默降级；退出全屏不中断计时。 */
      var POMO_QUOTES = [
        "先把这一轮做完，其他事等会儿再说。",
        "不用一次学完，先把眼前这一小步走稳。",
        "手机放远一点，脑子就近一点。",
        "慢没关系，停下来才可惜。",
        "这一轮的安静，是给未来的自己存的。",
        "想放弃的时候，先数到十，再继续。",
        "把注意力放在一件事上，就是今天的胜利。",
        "休息是为了下一轮更稳，不是逃跑。"
      ];
      var imm = { open: false, style: "ring", wake: null, sig: "" };
      function immQuote(){
        var d = new Date();
        var n = d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate() + pomo.round;
        return POMO_QUOTES[n % POMO_QUOTES.length];
      }
      function immWake(){
        try{
          if(navigator.wakeLock && navigator.wakeLock.request){
            navigator.wakeLock.request("screen").then(function(w){ imm.wake = w; }).catch(function(){});
          }
        }catch(e){}
      }
      function immRelease(){
        try{ if(imm.wake) imm.wake.release(); }catch(e){}
        imm.wake = null;
      }
      document.addEventListener("visibilitychange", function(){
        if(!document.hidden && imm.open) immWake();
      });
      function immEnsure(){
        if(document.getElementById("pomoImmersive")) return;
        var div = document.createElement("div");
        div.id = "pomoImmersive";
        div.className = "pomo-imm";
        div.setAttribute("data-test", "pomo-immersive");
        document.body.appendChild(div);
        div.addEventListener("click", function(e){
          var el = e.target.closest("[data-imm]");
          if(!el) return;
          var a = el.getAttribute("data-imm");
          if(a === "toggle-style"){ imm.style = imm.style === "ring" ? "digits" : "ring"; imm.sig = ""; immPaint(); }
          else if(a === "pause"){ pomoPause(); immPaint(); }
          else if(a === "resume"){ pomoStart(); immPaint(); }
          else if(a === "exit"){ immClose(); }
          else if(a === "end"){ immClose(); pomoReset(); }
          else if(a === "noise"){ noisePick(el.getAttribute("data-noise") || "off"); imm.sig = ""; immPaint(); }
        });
      }
      function immOpen(){
        immEnsure();
        imm.open = true; imm.sig = "";
        document.getElementById("pomoImmersive").classList.add("open");
        immPaint();
        immWake();
      }
      function immClose(){
        imm.open = false;
        var el = document.getElementById("pomoImmersive");
        if(el) el.classList.remove("open");
        immRelease();
      }
      function immPaint(){
        if(!imm.open) return;
        var el = document.getElementById("pomoImmersive");
        if(!el) return;
        var remain = pomoRemain();
        var frac = pomo.totalMs > 0 ? Math.max(0, Math.min(1, remain / pomo.totalMs)) : 0;
        var C = 2 * Math.PI * 124;
        var clock;
        if(imm.style === "ring"){
          clock = '<div class="imm-ringwrap"><svg viewBox="0 0 300 300" aria-hidden="true"><defs>' +
            '<linearGradient id="immGradFocus" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#f6c453"/><stop offset="55%" stop-color="#f2603c"/><stop offset="100%" stop-color="#c93a2e"/></linearGradient>' +
            '<linearGradient id="immGradRest" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#5fd0a5"/><stop offset="100%" stop-color="#1e9e6a"/></linearGradient></defs>' +
            '<circle cx="150" cy="150" r="124" fill="none" stroke="var(--hover)" stroke-width="16"/>' +
            pomoRingTicks(150, 150, 104, 112, "imm-ring-tick") +
            '<circle class="imm-ring-fg" id="immRing" cx="150" cy="150" r="124" fill="none" stroke-width="16" stroke-linecap="round" ' +
            'stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - frac)).toFixed(1) + '" transform="rotate(-90 150 150)"/></svg>' +
            '<div class="imm-ring-time" id="immTime">' + pomoFmt(remain) + "</div></div>";
        } else {
          clock = '<div class="imm-time" id="immTime">' + pomoFmt(remain) + "</div>";
        }
        var mainBtn = pomo.running
          ? '<button type="button" class="btn" data-imm="pause">暂停</button>'
          : '<button type="button" class="btn" data-imm="resume">' + (pomo.phase === "idle" ? "开始专注" : "继续") + "</button>";
        el.className = "pomo-imm open" + (pomo.phase === "rest" ? " rest" : "");
        el.innerHTML =
          '<div class="imm-phase" id="immPhase">' + pomoPhaseText() + " · 第 " + pomo.round + " 轮" +
          (pomo.taskTitle ? " · " + esc(pomo.taskTitle) : "") + "</div>" +
          '<button type="button" class="imm-clock" data-imm="toggle-style" aria-label="切换数字或圆环样式">' + clock + "</button>" +
          '<div class="imm-quote">' + esc(immQuote()) + "</div>" +
          '<div class="imm-hint">点时钟切换样式 · 退出后计时继续</div>' +
          immNoiseHTML() +
          '<div class="imm-ops">' + mainBtn +
          '<button type="button" class="btn ghost" data-imm="exit">退出全屏</button>' +
          '<button type="button" class="btn ghost" data-imm="end">结束并重置</button></div>';
        imm.sig = pomo.phase + "|" + pomo.running + "|" + imm.style + "|" + pomo.round + "|" + noiseSettings().type + "|" + noise.playing;
      }
      function immTick(){
        if(!imm.open) return;
        var sig = pomo.phase + "|" + pomo.running + "|" + imm.style + "|" + pomo.round + "|" + noiseSettings().type + "|" + noise.playing;
        if(sig !== imm.sig){ immPaint(); return; }
        var t = document.getElementById("immTime");
        if(t) t.textContent = pomoFmt(pomoRemain());
        var ring = document.getElementById("immRing");
        if(ring){
          var C = 2 * Math.PI * 124;
          var frac = pomo.totalMs > 0 ? Math.max(0, Math.min(1, pomoRemain() / pomo.totalMs)) : 0;
          ring.setAttribute("stroke-dashoffset", (C * (1 - frac)).toFixed(1));
        }
      }

      /* ================= v48 专注热力图＋一周纵览＋高效时段 =================
         近 5 周热力图按日分钟分档；本周彩色时间块；高效时段按结束时刻归段。 */
      var WB_COLORS = ["#1d5fa8","#b02a5b","#2f6b2a","#8a5a00","#4a3a7a","#0f5c36","#a81f28"];
      function focusMinOn(ds){
        return focusLogsFor(ds).reduce(function(s, x){ return s + (+x.minutes || 0); }, 0);
      }
      function heatLevel(min){
        if(min <= 0) return 0;
        if(min < 15) return 1;
        if(min < 30) return 2;
        if(min < 60) return 3;
        if(min < 100) return 4;
        return 5;
      }
      var heatSel = "";
      function heatDetailText(ds){
        var d = parseD(ds), today = todayStr();
        var lab = (ds === today ? "今天 " : "") + (d.getMonth() + 1) + "月" + d.getDate() + "日 周" + "一二三四五六日"[(d.getDay() + 6) % 7];
        if(ds > today) return lab + " · 还没到";
        var logs = focusLogsFor(ds);
        var min = logs.reduce(function(s, x){ return s + (+x.minutes || 0); }, 0);
        if(!min) return lab + " · 还没专注记录";
        return lab + " · 专注 " + min + " 分钟 · " + logs.length + " 轮";
      }
      function focusStreakDays(){
        var set = {};
        (DB.focusLogs || []).forEach(function(f){ if(!f.deleted_at && f.date && (+f.minutes || 0) > 0) set[f.date] = 1; });
        var total = Object.keys(set).length;
        var d = new Date(); d.setHours(0, 0, 0, 0);
        if(!set[dateStr(d)]) d.setDate(d.getDate() - 1);
        var streak = 0;
        while(set[dateStr(d)]){ streak++; d.setDate(d.getDate() - 1); }
        return { streak: streak, totalDays: total };
      }
      function focusStatsCardHTML(){
        var now = new Date(), today = todayStr();
        var year = now.getFullYear(), month = now.getMonth();
        var first = new Date(year, month, 1);
        var daysInMonth = new Date(year, month + 1, 0).getDate();
        var leadBlanks = (first.getDay() + 6) % 7;
        var cells = "", monthTotal = 0, monthDays = 0;
        for(var b = 0; b < leadBlanks; b++) cells += '<span class="heat-blank" aria-hidden="true"></span>';
        for(var day = 1; day <= daysInMonth; day++){
          var d = new Date(year, month, day), ds = dateStr(d);
          var logs = focusLogsFor(ds);
          var min = logs.reduce(function(s, x){ return s + (+x.minutes || 0); }, 0);
          var lv = heatLevel(min), future = ds > today;
          monthTotal += min;
          if(min > 0) monthDays++;
          cells += '<button type="button" class="heat-cell l' + lv + (ds === today ? " today" : "") + (future ? " future" : "") +
            (ds === (heatSel || today) ? " sel" : "") + '" data-action="heat-cell" data-test="heat-cell" data-date="' + ds +
            '" data-min="' + min + '" data-level="' + lv + '" data-rounds="' + logs.length +
            '" aria-label="' + (month + 1) + "月" + day + "日 专注 " + min + ' 分钟"><span class="heat-d">' + day + "</span></button>";
        }
        var sd = focusStreakDays();
        var totalText = monthTotal >= 60 ? (Math.floor(monthTotal / 60) + "小时" + (monthTotal % 60 ? (monthTotal % 60) + "分" : "")) : (monthTotal + " 分钟");
        var stats = '<div class="heat-stats" data-test="heat-stats">' +
          '<div class="heat-stat" data-k="total"><b>' + totalText + '</b><span>本月总时长</span></div>' +
          '<div class="heat-stat" data-k="days"><b>' + monthDays + ' 天</b><span>本月专注天数</span></div>' +
          '<div class="heat-stat" data-k="streak"><b>' + sd.streak + ' 天</b><span>连续专注</span></div>' +
          '<div class="heat-stat" data-k="alldays"><b>' + sd.totalDays + ' 天</b><span>共专注</span></div></div>';
        var head = '<div class="heat-head" aria-hidden="true">' + "一二三四五六日".split("").map(function(w, wi){
          var isToday = wi === ((now.getDay() + 6) % 7);
          return '<span' + (isToday ? ' class="today"' : "") + ">" + w + "</span>";
        }).join("") + "</div>";
        var weekDays = weekDates(0);
        var blocks = weekDays.map(function(ds, di){
          var logs = focusLogsFor(ds).slice().sort(function(a, b){ return (a.endedAt || 0) - (b.endedAt || 0); });
          var min = logs.reduce(function(s, x){ return s + (+x.minutes || 0); }, 0);
          var inner = logs.map(function(x, li){
            var hgt = Math.max(10, Math.min(64, Math.round((+x.minutes || 0) * 0.9)));
            return '<i class="wb-block" data-test="wb-block" style="height:' + hgt + "px;background:" + WB_COLORS[(di + li) % WB_COLORS.length] + '\"></i>';
          }).join("");
          return '<div class="wb-day' + (ds === today ? " today" : "") + '"><span class="wb-min">' + (min || "") + '</span>' +
            '<span class="wb-col">' + inner + '</span><span class="wb-lab">周' + "一二三四五六日"[di] + "</span></div>";
        }).join("");
        var slots = [0, 0, 0];
        var slotStart = new Date(); slotStart.setDate(slotStart.getDate() - 34);
        (DB.focusLogs || []).forEach(function(f){
          if(f.deleted_at || !f.date) return;
          if(parseD(f.date) < parseD(dateStr(slotStart))) return;
          var hr = new Date(f.endedAt || f.createdAt || Date.now()).getHours();
          slots[hr < 12 ? 0 : (hr < 18 ? 1 : 2)] += (+f.minutes || 0);
        });
        var slotTotal = slots[0] + slots[1] + slots[2];
        function slotText(i, name){
          if(!slotTotal) return name + " 还没记";
          return name + " " + slots[i] + " 分钟（" + Math.round(slots[i] / slotTotal * 100) + "%）";
        }
        var h = '<section class="glass card" style="margin-top:14px" data-test="focus-stats-card"><h2>专注回顾</h2>' +
          '<p class="hint">颜色越深，专注越久。</p>';
        if(!monthTotal) h += '<div class="empty" style="padding:12px">本月还没有专注记录，完成一轮番茄钟后这里会亮起第一格，连续天数也会开始累计。</div>';
        h += stats +
          '<div class="heat-month"><b>' + year + "年" + (month + 1) + '月专注热力图</b><span>点格子看当天时长</span></div>' +
          head + '<div class="heat-grid">' + cells + "</div>" +
          '<div class="heat-detail" data-test="heat-detail">' + heatDetailText(heatSel || today) + "</div>" +
          '<div class="heat-legend"><span>少</span><span class="heat-cell l0"></span><span class="heat-cell l1"></span><span class="heat-cell l2"></span><span class="heat-cell l3"></span><span class="heat-cell l4"></span><span class="heat-cell l5"></span><span>多 · 描边是今天</span></div>' +
          '<div class="week-blocks">' + blocks + "</div>" +
          '<div class="slot-row" data-test="focus-slots"><span><b>高效时段</b>（近 5 周）</span>' +
          "<span>" + slotText(0, "上午") + "</span><span>" + slotText(1, "下午") + "</span><span>" + slotText(2, "晚间") + "</span></div>" + breakWeekHTML() + "</section>";
        return h;
      }

      /* ================= v48 目标体系 =================
         学期总目标＋日/周目标，存 DB.settings.focusGoals，随备份导出/导入。 */
      function focusGoals(){
        var g = (DB.settings && DB.settings.focusGoals) || {};
        return { termHours: Math.max(0, +g.termHours || 0), dayMin: Math.max(0, +g.dayMin || 0), weekMin: Math.max(0, +g.weekMin || 0) };
      }
      function goalRowHTML(label, curMin, goalMin, unitText){
        if(!(goalMin > 0)){
          return '<div class="goal-row"><div class="goal-head"><span>' + label + '</span><span class="goal-pct">还没设目标</span></div>' +
            '<div class="goal-bar"><i style="width:0%"></i></div></div>';
        }
        var pct = Math.min(100, Math.round(curMin / goalMin * 100));
        return '<div class="goal-row"><div class="goal-head"><span>' + label + " " + unitText + '</span><span class="goal-pct">' + pct + '%</span></div>' +
          '<div class="goal-bar"><i style="width:' + pct + '%"></i></div></div>';
      }
      function goalCardHTML(){
        var g = focusGoals();
        var totalMin = (DB.focusLogs || []).filter(function(f){ return !f.deleted_at; })
          .reduce(function(s, f){ return s + (+f.minutes || 0); }, 0);
        var todayMin = focusMinOn(todayStr());
        var weekMin = weekDates(0).reduce(function(s, ds){ return s + focusMinOn(ds); }, 0);
        var termText = (Math.round(totalMin / 6) / 10) + " / " + g.termHours + " 小时";
        return '<section class="glass card" style="margin-top:14px" data-test="goal-card"><h2>专注目标</h2>' +
          '<p class="hint">学期大目标拆到每天、每周。</p>' +
          goalRowHTML("学期目标", totalMin, g.termHours * 60, termText) +
          goalRowHTML("今日目标", todayMin, g.dayMin, todayMin + " / " + g.dayMin + " 分钟") +
          goalRowHTML("本周目标", weekMin, g.weekMin, weekMin + " / " + g.weekMin + " 分钟") +
          '<div class="goal-inputs">' +
          '<div class="gi"><label for="goalTerm">学期总目标（小时）</label><input id="goalTerm" type="number" min="0" step="1" value="' + (g.termHours || "") + '" placeholder="100" /></div>' +
          '<div class="gi"><label for="goalDay">日目标（分钟）</label><input id="goalDay" type="number" min="0" step="5" value="' + (g.dayMin || "") + '" placeholder="50" /></div>' +
          '<div class="gi"><label for="goalWeek">周目标（分钟）</label><input id="goalWeek" type="number" min="0" step="10" value="' + (g.weekMin || "") + '" placeholder="300" /></div>' +
          '<button type="button" class="btn" data-action="goal-save" style="min-height:48px">保存目标</button></div>' + "</section>";
      }
      function goalSave(){
        var t = document.getElementById("goalTerm"), d = document.getElementById("goalDay"), w = document.getElementById("goalWeek");
        DB.settings = DB.settings || {};
        DB.settings.focusGoals = {
          termHours: Math.max(0, Math.round(+((t && t.value) || 0))),
          dayMin: Math.max(0, Math.round(+((d && d.value) || 0))),
          weekMin: Math.max(0, Math.round(+((w && w.value) || 0)))
        };
        save(); var nb = badgeCheckNew(); render(); toast(nb.length ? "新徽章点亮：" + nb.join("、") : "专注目标已保存");
      }

      /* ================= v50 番茄Todo 靠拢三件套 =================
         打断/放弃原因记录 + 成就徽章墙 + 待办预计番茄数。只借思路，文案图标自制。 */
      var BREAK_REASONS = ["被打断", "太难了", "没状态", "临时有事", "其他"];
      function pomoElapsedMin(){
        if(pomo.phase !== "focus") return 0;
        var used = pomo.totalMs - pomoRemain();
        return Math.max(0, Math.round(used / 60000));
      }
      function breakModal(mode){
        var picked = "";
        var title = mode === "resume" ? "刚才暂停了好一会儿" : "这一轮先到这里";
        var sub = mode === "resume"
          ? "记一下刚才为什么停下来，方便以后复盘。不记也可以，直接继续。"
          : "已经专注了约 " + pomoElapsedMin() + " 分钟。记一下为什么停下来，方便以后复盘；不记也可以。";
        modalBox.innerHTML = '<div class="mhead"><h3>' + title + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<p class="hint">' + sub + '</p>' +
          '<div class="break-opts" data-test="break-opts">' + BREAK_REASONS.map(function(r){
            return '<button type="button" class="chip break-opt" data-break-reason="' + r + '" aria-pressed="false">' + r + '</button>';
          }).join("") + '</div>' +
          '<div class="field"><label for="breakNote">补一句（可选）</label><input id="breakNote" type="text" maxlength="60" placeholder="比如：室友喊我去拿快递" /></div>' +
          '<div class="mfoot"><button type="button" class="btn ghost" id="breakSkip">' + (mode === "resume" ? "跳过，继续专注" : "跳过，直接结束") + '</button>' +
          '<button type="button" class="btn" id="breakSave">' + (mode === "resume" ? "记下并继续" : "记下并结束") + '</button></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        function finish(record){
          if(record && picked){
            DB.focusBreaks = DB.focusBreaks || [];
            var noteEl = document.getElementById("breakNote");
            DB.focusBreaks.push({ id: uid(), date: todayStr(), reason: picked, note: noteEl ? noteEl.value.trim() : "",
              taskTitle: pomo.taskTitle || "", elapsedMin: pomoElapsedMin(), kind: mode === "resume" ? "pause" : "giveup", createdAt: Date.now() });
            save();
          }
          closeModal();
          if(mode === "resume"){ pomo.pausedAt = 0; pomoStart(); immOpen(); }
          else pomoReset(true);
        }
        modalBox.querySelectorAll("[data-break-reason]").forEach(function(b){
          b.addEventListener("click", function(){
            picked = b.getAttribute("data-break-reason");
            modalBox.querySelectorAll("[data-break-reason]").forEach(function(x){
              var on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on));
            });
          });
        });
        document.getElementById("mclose").addEventListener("click", function(){ closeModal(); });
        document.getElementById("breakSkip").addEventListener("click", function(){ finish(false); });
        document.getElementById("breakSave").addEventListener("click", function(){
          if(!picked){ toast("先选一个原因，或者点跳过"); return; }
          finish(true);
        });
      }
      function breakWeekHTML(){
        var counts = {}, total = 0;
        var start = new Date(); start.setDate(start.getDate() - 6);
        (DB.focusBreaks || []).forEach(function(b){
          if(b.deleted_at || !b.date) return;
          if(parseD(b.date) < parseD(dateStr(start))) return;
          counts[b.reason] = (counts[b.reason] || 0) + 1; total++;
        });
        var h = '<div class="break-box" data-test="break-box"><div class="break-title">近 7 天打断原因' + (total ? "（共 " + total + " 次）" : "") + '</div>';
        if(!total) return h + '<div class="break-empty">近 7 天没有中途停下的记录。放弃一轮或暂停太久时，会请你选个原因记在这里。</div></div>';
        var max = 0; BREAK_REASONS.forEach(function(r){ if((counts[r] || 0) > max) max = counts[r]; });
        h += BREAK_REASONS.filter(function(r){ return counts[r]; }).map(function(r){
          var pct = max ? Math.round(counts[r] / max * 100) : 0;
          return '<div class="break-row"><span class="break-lab">' + esc(r) + '</span><span class="break-barwrap"><i class="break-bar" style="width:' + pct + '%"></i></span><span class="break-n">' + counts[r] + ' 次</span></div>';
        }).join("");
        return h + "</div>";
      }
      function badgeStats(){
        var logs = (DB.focusLogs || []).filter(function(f){ return !f.deleted_at; });
        var totalMin = logs.reduce(function(s, f){ return s + (+f.minutes || 0); }, 0);
        var byDay = {}, early = false, night = false;
        logs.forEach(function(f){
          byDay[f.date] = byDay[f.date] || { rounds: 0, min: 0 };
          byDay[f.date].rounds++; byDay[f.date].min += (+f.minutes || 0);
          var hr = new Date(f.endedAt || f.createdAt || 0).getHours();
          if(hr > 0 && hr < 9) early = true;
          if(hr >= 22) night = true;
        });
        var streak = 0, d = new Date();
        if(!byDay[dateStr(d)]) d.setDate(d.getDate() - 1);
        while(byDay[dateStr(d)]){ streak++; d.setDate(d.getDate() - 1); }
        var maxRounds = 0, maxDayMin = 0;
        Object.keys(byDay).forEach(function(k){
          if(byDay[k].rounds > maxRounds) maxRounds = byDay[k].rounds;
          if(byDay[k].min > maxDayMin) maxDayMin = byDay[k].min;
        });
        var g = focusGoals();
        return { rounds: logs.length, totalMin: totalMin, streak: streak, maxRounds: maxRounds,
          maxDayMin: maxDayMin, early: early, night: night,
          todayMin: focusMinOn(todayStr()), dayGoal: g.dayMin || 0,
          goalMet: g.dayMin > 0 && focusMinOn(todayStr()) >= g.dayMin };
      }
      function badgeIcon(kind, on){
        var c = "var(--bc)", lite = "color-mix(in srgb,var(--bc) 45%,#ffffff)", deep = "color-mix(in srgb,var(--bc) 68%,#3a2400)";
        var shapes = {
          sprout: '<path d="M15 27 V17" stroke="' + deep + '" stroke-width="2.6" stroke-linecap="round"/><path d="M15 17 C15 11 11 7.5 5.5 7.5 C5.5 13.5 9.5 17 15 17 Z" fill="' + c + '"/><path d="M15 14 C15 8.5 18.5 5.5 24 5.5 C24 11 20.5 14 15 14 Z" fill="' + lite + '"/><path d="M8 27 H22" stroke="' + deep + '" stroke-width="2.6" stroke-linecap="round"/>',
          flame: '<path d="M15 3 C19 9 23 12.5 23 18.5 A8 8 0 1 1 7 18.5 C7 12.5 11.5 9.5 15 3 Z" fill="' + c + '"/><path d="M15 12 C17.2 15 19 16.8 19 19.5 A4 4 0 1 1 11 19.5 C11 16.5 13 15 15 12 Z" fill="' + lite + '"/>',
          crown: '<path d="M4 23 L6.5 9 L12 15.5 L15 6 L18 15.5 L23.5 9 L26 23 Z" fill="' + c + '"/><circle cx="6.5" cy="8" r="2" fill="' + lite + '"/><circle cx="15" cy="5" r="2.2" fill="' + lite + '"/><circle cx="23.5" cy="8" r="2" fill="' + lite + '"/><rect x="4" y="23" width="22" height="3.4" rx="1.7" fill="' + deep + '"/><circle cx="15" cy="18.5" r="2.4" fill="#e5484d"/><circle cx="9.5" cy="19.5" r="1.6" fill="#4a90d9"/><circle cx="20.5" cy="19.5" r="1.6" fill="#2fbf8f"/>',
          clock: '<circle cx="15" cy="15" r="11" fill="' + lite + '"/><circle cx="15" cy="15" r="11" fill="none" stroke="' + c + '" stroke-width="2.8"/><path d="M15 9 V15 L19.5 18" fill="none" stroke="' + deep + '" stroke-width="2.8" stroke-linecap="round"/><circle cx="15" cy="15" r="1.8" fill="' + deep + '"/>',
          gem: '<path d="M8 6 H22 L27 13 L15 26 L3 13 Z" fill="' + c + '"/><path d="M8 6 L12 13 L15 26 L3 13 Z" fill="' + lite + '"/><path d="M22 6 L18 13 L15 26 L27 13 Z" fill="' + deep + '" opacity="0.55"/><path d="M3 13 H27 M8 6 L12 13 H18 L22 6" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.8"/>',
          bolt: '<path d="M17.5 2.5 L6.5 17.5 H13.5 L11.5 27.5 L23.5 11.5 H16.5 Z" fill="' + c + '" stroke="' + deep + '" stroke-width="1.4" stroke-linejoin="round"/>',
          sun: '<circle cx="15" cy="15" r="6.5" fill="' + c + '"/><circle cx="15" cy="15" r="6.5" fill="none" stroke="' + deep + '" stroke-width="1.6"/><path d="M15 2.5 V6 M15 24 V27.5 M2.5 15 H6 M24 15 H27.5 M6 6 L8.5 8.5 M21.5 21.5 L24 24 M24 6 L21.5 8.5 M8.5 21.5 L6 24" stroke="' + c + '" stroke-width="2.6" stroke-linecap="round"/><circle cx="12.8" cy="14" r="1.1" fill="#7a3c00"/><circle cx="17.2" cy="14" r="1.1" fill="#7a3c00"/><path d="M12.8 17.5 Q15 19.3 17.2 17.5" fill="none" stroke="#7a3c00" stroke-width="1.6" stroke-linecap="round"/>',
          moon: '<path d="M23 20.5 A10.5 10.5 0 1 1 9.5 4.5 A8.5 8.5 0 0 0 23 20.5 Z" fill="' + c + '"/><path d="M22 5 L23 8 L26 9 L23 10 L22 13 L21 10 L18 9 L21 8 Z" fill="' + lite + '"/>',
          target: '<circle cx="15" cy="15" r="11.5" fill="#ffffff" stroke="' + c + '" stroke-width="2.6"/><circle cx="15" cy="15" r="7.5" fill="' + lite + '"/><circle cx="15" cy="15" r="4" fill="' + c + '"/><circle cx="15" cy="15" r="1.6" fill="#ffffff"/>',
          star: '<path d="M15 3.5 L18.3 11 L26.5 12 L20.3 17.3 L22.2 25.5 L15 21 L7.8 25.5 L9.7 17.3 L3.5 12 L11.7 11 Z" fill="' + c + '" stroke="' + deep + '" stroke-width="1.4" stroke-linejoin="round"/><circle cx="12.8" cy="14.5" r="1.1" fill="#7a4a00"/><circle cx="17.2" cy="14.5" r="1.1" fill="#7a4a00"/><path d="M12.8 17.6 Q15 19.2 17.2 17.6" fill="none" stroke="#7a4a00" stroke-width="1.5" stroke-linecap="round"/>'
        };
        return '<span class="badge-ic"><svg viewBox="0 0 30 30" aria-hidden="true" focusable="false">' + (shapes[kind] || shapes.star) + '</svg></span>';
      }
      function badgeDefs(st){
        function hrs(min){ return (Math.round(min / 6) / 10) + ""; }
        return [
          { id: "first", name: "初露锋芒", cond: "完成第 1 轮专注", icon: "sprout", color: "#2e9e4f", on: st.rounds >= 1,
            prog: Math.min(1, st.rounds), detail: "已完成 " + st.rounds + " / 1 轮专注" },
          { id: "streak3", name: "三日连专注", cond: "连续 3 天有专注", icon: "flame", color: "#f2603c", on: st.streak >= 3,
            prog: Math.min(1, st.streak / 3), detail: "当前连续 " + st.streak + " / 3 天" },
          { id: "streak7", name: "七日连专注", cond: "连续 7 天有专注", icon: "crown", color: "#e8a93d", on: st.streak >= 7,
            prog: Math.min(1, st.streak / 7), detail: "当前连续 " + st.streak + " / 7 天" },
          { id: "hours10", name: "十小时俱乐部", cond: "累计专注 10 小时", icon: "clock", color: "#7c5cd6", on: st.totalMin >= 600,
            prog: Math.min(1, st.totalMin / 600), detail: "已专注 " + hrs(st.totalMin) + " / 10 小时" },
          { id: "hours50", name: "五十小时", cond: "累计专注 50 小时", icon: "gem", color: "#1fa8c9", on: st.totalMin >= 3000,
            prog: Math.min(1, st.totalMin / 3000), detail: "已专注 " + hrs(st.totalMin) + " / 50 小时" },
          { id: "day4", name: "单日四轮", cond: "一天完成 4 轮", icon: "bolt", color: "#f2b705", on: st.maxRounds >= 4,
            prog: Math.min(1, st.maxRounds / 4), detail: "单日最多 " + st.maxRounds + " / 4 轮" },
          { id: "day100", name: "单日百分钟", cond: "一天专注满 100 分钟", icon: "star", color: "#ff8a3d", on: st.maxDayMin >= 100,
            prog: Math.min(1, st.maxDayMin / 100), detail: "单日最多 " + st.maxDayMin + " / 100 分钟" },
          { id: "early", name: "晨光专注", cond: "早上 9 点前完成一轮", icon: "sun", color: "#ff9f1c", on: st.early,
            prog: st.early ? 1 : 0, detail: st.early ? "已在早上 9 点前完成过一轮" : "还没在早上 9 点前完成过" },
          { id: "night", name: "夜猫子专注", cond: "晚上 10 点后完成一轮", icon: "moon", color: "#5b6ee1", on: st.night,
            prog: st.night ? 1 : 0, detail: st.night ? "已在晚上 10 点后完成过一轮" : "还没在晚上 10 点后完成过" },
          { id: "goal", name: "目标达成者", cond: "设日目标并在今天达标", icon: "target", color: "#e5484d", on: st.goalMet,
            prog: st.dayGoal > 0 ? Math.min(1, st.todayMin / st.dayGoal) : 0,
            detail: st.dayGoal > 0 ? ("今天已专注 " + st.todayMin + " / " + st.dayGoal + " 分钟") : "还没设每日目标，在上面填一个吧" }
        ];
      }
      var badgeSel = "";
      function badgeEnsureSeen(){
        DB.settings = DB.settings || {};
        if(!Array.isArray(DB.settings.badgesSeen)){
          DB.settings.badgesSeen = badgeDefs(badgeStats()).filter(function(b){ return b.on; }).map(function(b){ return b.id; });
        }
        return DB.settings.badgesSeen;
      }
      function badgeCheckNew(){
        var seen = badgeEnsureSeen();
        var fresh = badgeDefs(badgeStats()).filter(function(b){ return b.on && seen.indexOf(b.id) < 0; });
        if(fresh.length){
          fresh.forEach(function(b){ seen.push(b.id); });
          save();
          return fresh.map(function(b){ return b.name; });
        }
        return [];
      }
      function badgeWallHTML(){
        badgeEnsureSeen();
        var defs = badgeDefs(badgeStats());
        var got = defs.filter(function(b){ return b.on; }).length;
        var sel = defs.filter(function(b){ return b.id === badgeSel; })[0];
        return '<section class="glass card" style="margin-top:14px" data-test="badge-card"><h2>成就徽章</h2><p class="hint">已点亮 ' + got + ' / ' + defs.length + '，点徽章看进度。</p><div class="badge-box" data-test="badge-wall">' +
          '<div class="badge-grid">' + defs.map(function(b){
            return '<button type="button" class="badge' + (b.on ? " on" : " locked") + (b.id === badgeSel ? " sel" : "") +
              '" data-action="badge-detail" data-badge="' + b.id + '" data-on="' + (b.on ? "1" : "0") +
              '" style="--bc:' + b.color + '" aria-label="' + esc(b.name) + "，" + esc(b.cond) + '">' +
              badgeIcon(b.icon, b.on) + '<span class="b-name">' + esc(b.name) + '</span><span class="b-cond">' + esc(b.cond) + "</span>" +
              '<span class="b-prog" aria-hidden="true"><i style="width:' + Math.round((b.prog || 0) * 100) + '%"></i></span></button>';
          }).join("") + "</div>" +
          '<div class="badge-detail" data-test="badge-detail">' +
          (sel ? esc(sel.name + "：" + sel.detail + (sel.on ? "，已点亮" : "")) : "点任意一枚徽章，看它离点亮还差多少") +
          "</div></div></section>";
      }
      function todoPomoDone(t){
        return (DB.focusLogs || []).filter(function(f){ return !f.deleted_at && f.taskId && f.taskId === t.id; }).length;
      }
      function pomoChipHTML(t){
        var est = Math.max(0, Math.min(8, +t.estPomo || 0));
        var done = todoPomoDone(t);
        var tomato = '<svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="17" r="10" fill="#c93a2e"/><path d="M15 8 C14 5 11 4 8 5 C11 7 13 8 15 8 C17 8 19 7 22 5 C19 4 16 5 15 8 Z" fill="#2f6b2a"/></svg>';
        if(est > 0){
          return '<button type="button" class="pomo-chip' + (done >= est ? " met" : "") + '" data-action="todo-pomo-set" data-id="' + t.id + '" aria-label="预计番茄进度，点一下修改">' + tomato + done + "/" + est + '</button>';
        }
        if(t.done) return "";
        return '<button type="button" class="pomo-chip" data-action="todo-pomo-set" data-id="' + t.id + '" aria-label="设置预计番茄数">' + tomato + '设番茄</button>';
      }
      /* ================= 游戏娱乐 ================= */
      function gameCardHTML(g){
        return '<div class="glass game-card" data-swipe="game-del" data-sid="' + g.id + '">' +
          '<button type="button" class="icon-btn game-del-x" data-action="game-del" data-id="' + g.id + '" aria-label="删除游戏">×</button>' +
          '<div class="game-top"><div class="game-drag-handle" data-drag="card" data-id="' + g.id + '" data-name="' + esc(g.name) + '">' + gameIconHTML(g, false) + '</div>' +
          '<div style="flex:1 1 auto;min-width:0"><div class="gname">' + esc(g.name) + '</div>' +
          '<div class="gmeta">累计 ' + esc(fmtDur(g.totalMinutes)) + " · 共 " + (g.sessions || []).length + " 次</div></div></div>" +
          '<div class="game-ops">' +
          '<button type="button" class="btn sm" data-action="game-log" data-id="' + g.id + '">记一次时长</button>' +
          '<select data-change="game-status" data-id="' + g.id + '" aria-label="游戏状态" style="padding:7px 10px;border-radius:980px;border:1px solid var(--stroke);background:var(--input)">' +
          ["想玩","在玩","已玩"].map(function(s){ return '<option value="' + s + '"' + (g.status === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></div></div>";
      }
      /* ================= 游戏可选区（2026-12-05 拖拽） =================
         可选游戏 = 12 个预设真图标 ＋ 用户自己加的游戏（iconKey 为 custom 或名字对不上预设）。
         已在清单里的会打上所在区的小标签；拖到区里，已有的就改状态，没有的就新建。 */
      function gamePoolHTML(){
        var items = GAME_ICON_PRESETS.map(function(p){
          var ex = DB.games.filter(function(g){ return !g.deleted_at && (g.iconKey === p.key || (gamePresetByName(g.name) && gamePresetByName(g.name).key === p.key)); })[0];
          return { key: p.key, name: p.name, img: gameIconImgs()[p.key] || "", initial: p.initial, bg: p.bg, id: ex ? ex.id : "", status: ex ? ex.status : "" };
        });
        liveList("games").forEach(function(g){
          if(gamePresetByKey(g.iconKey) || gamePresetByName(g.name)) return;
          var ic = gameIcon(g);
          items.push({ key: "", name: g.name, img: ic.img || "", initial: ic.initial, bg: ic.bg, id: g.id, status: g.status });
        });
        return '<section class="glass card game-pool"><h2>可选游戏</h2><p class="hint">点一下就能加入，也能按住拖。</p>' +
          '<div class="game-pool-grid">' + items.map(function(it){
            var inner = it.img ? '<img loading="lazy" decoding="async" src="' + it.img + '" alt="" draggable="false" />' : esc(it.initial);
            return '<div class="gi-tile game-pool-item" data-drag="pool" data-key="' + esc(it.key) + '" data-id="' + esc(it.id) + '" data-name="' + esc(it.name) + '" role="button" tabindex="0" aria-label="拖动' + esc(it.name) + '"><span class="gi-box" style="background:' + it.bg + '">' + inner + '</span><span class="gi-name">' + esc(it.name) + '</span>' +
              (it.status ? '<span class="pool-tag">' + esc(it.status) + '</span>' : "") + "</div>";
          }).join("") + "</div></section>";
      }
      function renderGame(){
        var wr = weekRange(), weekMin = 0;
        liveList("games").forEach(function(g){ (g.sessions || []).forEach(function(s){ var d = parseD(s.date); if(d >= wr.start && d <= wr.end) weekMin += (+s.minutes || 0); }); });
        var h = headHTML("游戏娱乐", "想玩、在玩、已玩分开放，玩了多久随手记一笔。本周已玩 " + fmtDur(weekMin) + "。",
          '<button type="button" class="btn" data-action="game-add">＋ 添加游戏</button>') + introHTML("game");
        h += wheelCardHTML();
        h += gamePoolHTML();
        h += foldSectionHTML("game-ana", "本周游戏分析", "", gameAnaHTML(), "margin-top:14px");
        h += '<div class="game-grid">';
        ["想玩","在玩","已玩"].forEach(function(st){
          var list = DB.games.filter(function(g){ return g.status === st && !g.deleted_at; });
          var open = ui.gameFolds[st] !== false;
          h += '<section data-dropzone="' + st + '"><button type="button" class="game-sec-head" data-action="game-fold" data-st="' + st + '" aria-expanded="' + open + '"><span class="gsh-title">' + st + '</span><span class="tag">' + list.length + ' 个</span><span class="fold-arrow">' + (open ? "▾" : "▸") + "</span></button>" +
            (open ? (list.length ? list.map(gameCardHTML).join("") : '<div class="glass card" style="padding:16px">' + emptyActionHTML("暂无游戏", "＋ 添加游戏", "game-add") + "</div>") : "") + "</section>";
        });
        return h + "</div>";
      }

      /* ================= 学习资料汇总（Phase 3） ================= */
      function noteCats(){
        var set = [];
        liveList("notes").forEach(function(n){ if(n.category && set.indexOf(n.category) < 0) set.push(n.category); });
        return set;
      }
      function notesListHTML(){
        var q = ui.noteQ.toLowerCase();
        var list = DB.notes.filter(function(n){
          if(n.deleted_at) return false;
          if(ui.noteCat !== "全部" && n.category !== ui.noteCat) return false;
          if(q && (n.title + " " + (n.note||"") + " " + (n.tags||"")).toLowerCase().indexOf(q) < 0) return false;
          return true;
        }).sort(function(a,b){ return b.createdAt - a.createdAt; });
        if(!list.length) return liveList("notes").length ? emptyHTML("没有符合条件的资料，换个关键词或分类试试。") : emptyActionHTML("还没有资料，添加第一条吧。", "＋ 添加资料", "note-add");
        return list.map(function(n){
          var tags = (n.tags || "").split(/[,，、\s]+/).filter(Boolean);
          return '<div class="row-item" data-swipe="note-del" data-sid="' + n.id + '"><div class="main"><div class="title">' + esc(n.title) + "</div>" +
            '<div class="meta">' + (n.category ? '<span class="tag blue">' + esc(n.category) + "</span> " : "") +
            tags.map(function(t){ return '<span class="tag">' + esc(t) + "</span>"; }).join(" ") +
            (n.note ? '<div style="margin-top:4px">' + esc(n.note) + "</div>" : "") +
            (n.link ? '<div style="margin-top:3px">' + linkHTML(n.link) + "</div>" : "") + "</div></div>" +
            '<button type="button" class="icon-btn" data-action="note-del" data-id="' + n.id + '" aria-label="删除资料">×</button></div>';
        }).join("");
      }
      function renderNotes(){
        var cats = ["全部"].concat(noteCats());
        return headHTML("学习资料汇总", "按科目或主题收藏学习链接和笔记，能搜能找。",
          '<button type="button" class="btn" data-action="note-add">＋ 添加资料</button>') +
          titleCardHTML("notes", "book", "学习资料汇总", "共 " + liveList("notes").length + " 条 · 本地保存") +
          '<section class="glass card"><div class="searchbar"><input type="search" id="noteSearch" placeholder="搜索标题、笔记或标签…" value="' + esc(ui.noteQ) + '" />' +
          '<div class="chips" id="noteChips">' + cats.map(function(c){
            return '<button type="button" class="chip' + (ui.noteCat === c ? " active" : "") + '" data-action="note-cat" data-cat="' + esc(c) + '">' + esc(c) + "</button>";
          }).join("") + "</div></div>" +
          '<div id="notesList" style="margin-top:8px">' + notesListHTML() + "</div></section>";
      }

      /* ================= 信息搜集平台 ================= */
      var INFO_CATS = ["竞赛","考研","保研","科研学术","AI 工具","考公","期末考试","青年大学习","大学生活","职业与赚钱","专业与选科","学习方法与资源","考研复试","面试","其他"];
      function infoDeadlineTag(i){
        if(!i.deadline) return "";
        var dl = daysLeft(i.deadline);
        if(dl < 0) return '<span class="tag red">已截止 · ' + esc(i.deadline) + "</span>";
        if(dl === 0) return '<span class="tag red">今天截止</span>';
        if(dl <= 7) return '<span class="tag orange">还剩 ' + dl + " 天 · " + esc(i.deadline) + "</span>";
        return '<span class="tag">截止 ' + esc(i.deadline) + "</span>";
      }
      function hrefOf(url){
        if(!url) return "";
        var u = String(url);
        if(!/^https?:\/\//i.test(u)) u = "https://" + u;
        return u;
      }
      function infoCardHTML(i){
        var isVideo = !!i.bvid;
        var seg = ["未看","已看","已报名"].map(function(s){
          return '<button type="button" class="' + (i.status === s ? "on" : "") + '" data-action="info-status" data-id="' + i.id + '" data-status="' + s + '">' + s + "</button>";
        }).join("");
        /* E22 左侧 4px 竖线：逾期红 / 3 天内蜂蜜黄 / 其余分类身份色 */
        var dl = i.deadline ? daysLeft(i.deadline) : null;
        var bar = dl !== null && dl < 0 ? "var(--danger)" : (dl !== null && dl <= 3 ? "var(--honey)" : "var(--accent)");
        var pillCls = dl !== null && dl >= 0 && dl <= 3 ? "status-pill hot" : (i.status === "未看" ? "status-pill" : "status-pill seen");
        var pillTxt = dl !== null && dl >= 0 && dl <= 3 ? (dl === 0 ? "今天截止" : "还剩 " + dl + " 天") : i.status;
        var cover = "";
        if(isVideo){
          cover = '<div class="vcover" data-action="info-play" data-id="' + i.id + '" role="button" title="点开看视频详情"><span class="ph">' + esc(i.title) + "</span>" +
            (i.cover ? '<img data-src="' + esc(i.cover) + '" alt="" referrerpolicy="no-referrer" decoding="async" />' : "") +
            (i.dur ? '<span class="dur-badge">' + esc(i.dur) + "</span>" : "") + "</div>";
        }
        var head = '<div class="ic-head"><div class="ic-title' + (isVideo ? " playable" : "") + '"' +
          (isVideo ? ' data-action="info-play" data-id="' + i.id + '" role="button" title="点开在线播放"' : "") + ">" + esc(i.title) + "</div>" +
          '<span class="' + pillCls + '">' + esc(pillTxt) + "</span></div>";
        var meta = '<div class="ic-meta"><span class="tag blue">' + esc(i.category) + "</span> " +
          (isVideo
            ? esc("来源：" + (i.source || "") + " · 发布 " + (i.pubdate || "") + " · 播放 " + (i.plays || ""))
            : esc("来源：" + (i.source || "") + " · 截止：以官网为准")) +
          ' <span class="daily-badge">每日更新</span> <span class="tag">更新 ' + esc(i.updated || dataVersion()) + "</span>" +
          (infoDeadlineTag(i) ? " " + infoDeadlineTag(i) : "") + "</div>";
        var rawNote = isVideo ? (i.desc || "") : (i.note || "");
        var body = "";
        if(rawNote){
          var open = !!ui.expanded[i.id];
          var long = rawNote.length > 110;
          body = '<div class="ic-note' + (long && !open ? " clamp" : "") + '">' + esc(rawNote) + "</div>" +
            (long ? '<button type="button" class="text-btn" data-action="info-expand" data-id="' + i.id + '">' + (open ? "收起" : "展开") + "</button>" : "");
        } else if(isVideo) body = '<div class="ic-note">—（UP 主未填写简介）</div>';
        var mainBtn = isVideo
          ? '<button type="button" class="btn sm" data-action="info-play" data-id="' + i.id + '">▶ 在线播放</button>' +
            '<a class="btn ghost sm" href="' + esc(hrefOf(i.link)) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none">在 B 站打开</a>'
          : (i.link ? '<a class="btn sm" href="' + esc(hrefOf(i.link)) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none">去看看</a>' : "");
        var actions = '<div class="ic-actions">' + mainBtn + '<span class="spacer"></span>' +
          '<span class="seg">' + seg + "</span>" +
          '<button type="button" class="text-btn" data-action="info-to-todo" data-id="' + i.id + '">转为今日事项</button>' +
          '<button type="button" class="text-btn" data-action="info-del" data-id="' + i.id + '">删除</button></div>';
        return '<div class="info-card" style="--bar:' + bar + '" data-swipe="info-del" data-sid="' + i.id + '">' + cover + head + meta + body + actions + "</div>";
      }
      /* 信息平台：按分类折叠分组，每组每页 10 条分页；默认只展开第一组，搜索时自动展开有结果的组 */
      var INFO_GROUP_ORDER = ["竞赛","考研","保研","科研学术","AI 工具","考公","期末考试","青年大学习","大学生活","职业与赚钱","专业与选科","学习方法与资源","考研复试","面试","其他"];
      var INFO_PAGE_SIZE = 5;
      /* v23 视频列表改横向行：缩略图＋标题＋一行元数据；状态/转事项/删除移到详情弹窗 */
      function videoRowHTML(i){
        var seen = (i.status === "已看" || i.status === "已报名");
        return '<div class="vrow' + (seen ? " seen" : "") + '" data-action="info-play" data-id="' + i.id + '" data-swipe="info-del" data-sid="' + i.id + '" role="button" title="点开看视频详情">' +
          '<div class="vthumb"><span class="vplay" aria-hidden="true">▶</span>' +
          (i.cover ? '<img data-src="' + esc(i.cover) + '" alt="" referrerpolicy="no-referrer" decoding="async" />' : "") +
          (i.dur ? '<span class="dur-badge">' + esc(i.dur) + "</span>" : "") + "</div>" +
          '<div class="vbody"><div class="vrow-title">' + esc(i.title) + "</div>" +
          '<div class="vrow-meta">▶ ' + esc(i.plays || "") + " · " + esc(i.pubdate || "") + "</div></div></div>";
      }
      function infoGroupOpen(key, hasSearch, defaultOpen){
        if(hasSearch) return true;
        if(ui.infoOpen[key] !== undefined) return ui.infoOpen[key];
        return !!defaultOpen;
      }
      /* 一组折叠分组（视频组 key 前缀 v-，文字组 t-，避免同名分类互相串状态） */
      function infoGroupsHTML(items, prefix, hasSearch, firstDefaultOpen){
        var groups = {};
        items.forEach(function(i){ (groups[i.category] = groups[i.category] || []).push(i); });
        var order = INFO_GROUP_ORDER.slice();
        Object.keys(groups).forEach(function(c){ if(order.indexOf(c) < 0) order.push(c); });
        var h = "", first = true;
        order.forEach(function(cat){
          var gitems = groups[cat];
          if(!gitems || !gitems.length) return;
          gitems.sort(function(a,b){
            var da = a.deadline || "9999", db = b.deadline || "9999";
            if(da !== db) return da < db ? -1 : 1;
            return b.createdAt - a.createdAt;
          });
          var key = prefix + "-" + cat;
          var urgent = gitems.some(function(i){ return i.deadline && daysLeft(i.deadline) >= 0 && daysLeft(i.deadline) <= 7; });
          var open = infoGroupOpen(key, hasSearch, (first && firstDefaultOpen) || urgent);
          first = false;
          var pages = Math.max(1, Math.ceil(gitems.length / INFO_PAGE_SIZE));
          var page = Math.min(Math.max(1, ui.infoPages[key] || 1), pages);
          h += '<section class="glass info-group" id="infogroup-' + esc(key) + '"><button type="button" class="fold-head" data-action="info-group-toggle" data-gkey="' + esc(key) + '" aria-expanded="' + open + '"><span class="fh-title">' + esc(cat) + '</span><span class="tag">' + gitems.length + ' 条</span><span class="fold-arrow">' + (open ? "▾" : "▸") + "</span></button>";
          if(open){
            h += '<div class="fold-body">' + gitems.slice((page - 1) * INFO_PAGE_SIZE, page * INFO_PAGE_SIZE).map(prefix === "v" ? videoRowHTML : infoCardHTML).join("");
            if(pages > 1){
              h += '<div class="pager"><button type="button" class="btn ghost sm" data-action="info-page" data-gkey="' + esc(key) + '" data-page="' + (page - 1) + '"' + (page <= 1 ? " disabled" : "") + '>← 上一页</button>' +
                '<span class="pg-info">第 ' + page + " / " + pages + " 页 · 共 " + gitems.length + " 条</span>" +
                '<button type="button" class="btn ghost sm" data-action="info-page" data-gkey="' + esc(key) + '" data-page="' + (page + 1) + '"' + (page >= pages ? " disabled" : "") + ">下一页 →</button></div>";
            }
            h += "</div>";
          }
          h += "</section>";
        });
        return h;
      }
      function infosListHTML(){
        var q = ui.infoQ.toLowerCase();
        var list = DB.infos.filter(function(i){
          if(i.deleted_at) return false;
          if(q && (i.title + " " + (i.note||"") + " " + (i.desc||"") + " " + (i.source||"") + " " + (i.bvid||"")).toLowerCase().indexOf(q) < 0) return false;
          return true;
        });
        if(!list.length) return liveList("infos").length ? emptyHTML("没有符合条件的信息，换个关键词试试。") : '<div class="empty">这里暂时是空的。内置的竞赛 / 考研 / 保研信息和「取景框看世界」「依问三不知」的视频如果不见了，点下面按钮就能全部找回。<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" data-action="info-restore-seeds">恢复内置信息</button><button type="button" class="btn ghost sm" data-action="info-add">＋ 添加信息</button></div></div>';
        var hasSearch = !!q;
        var videos = list.filter(function(i){ return !!i.bvid; });
        var texts = list.filter(function(i){ return !i.bvid; });
        var h = "";
        if(videos.length){
          h += '<div class="lib-head" id="videoLib"><span class="lib-title">B 站视频库</span><span class="tag">' + videos.length + ' 条视频</span></div>';
          h += '<p class="hint" data-test="video-play-hint" style="margin:0 0 10px">点整行打开详情页，点封面或「▶ 播放视频」开始播；封面带 ▶ 的就是能播的视频。</p>';
          h += '<div style="margin:0 0 12px"><button type="button" class="btn ghost sm" data-action="video-add-custom">＋ 添加自定义视频</button></div>';
          h += infoGroupsHTML(videos, "v", hasSearch, true);
        }
        if(texts.length){
          h += '<div class="lib-head" id="textLib"><span class="lib-title">竞赛 · 考研 · 保研信息</span><span class="tag">' + texts.length + ' 条</span></div>';
          h += infoGroupsHTML(texts, "t", hasSearch, !videos.length);
        }
        return h;
      }
      /* 封面懒加载：卡片滚到接近可见时才给 img 赋值加载；加载失败就隐藏 img、只留纯色占位块和标题 */
      var coverObserver = null;
      function loadCover(img){
        img.addEventListener("error", function(){ img.style.display = "none"; });
        img.addEventListener("load", function(){
          img.classList.add("ld");
          var ph = img.parentNode ? img.parentNode.querySelector(".ph") : null;
          if(ph) ph.style.display = "none";
        });
        img.decoding = "async";
        img.src = img.getAttribute("data-src");
        img.removeAttribute("data-src");
      }
      function observeCovers(){
        var imgs = content.querySelectorAll("img[data-src]");
        if(!imgs.length) return;
        if(!("IntersectionObserver" in window)){
          imgs.forEach(function(img){ loadCover(img); });
          return;
        }
        if(!coverObserver){
          coverObserver = new IntersectionObserver(function(entries){
            entries.forEach(function(en){
              if(en.isIntersecting){ loadCover(en.target); coverObserver.unobserve(en.target); }
            });
          }, { rootMargin: "240px" });
        }
        imgs.forEach(function(img){ coverObserver.observe(img); });
      }
      function refreshInfosList(){
        var box = document.getElementById("infosList");
        if(box){ box.innerHTML = infosListHTML(); observeCovers(); }
      }
      /* G 视频详情（多页式）：详情页含封面、标题、简介、播放入口；点封面或「播放视频」才加载播放器，列表页只放封面图、不加载播放器 */
      function openInfoVideo(id){
        var it = findItem("infos", id);
        if(!it || !it.bvid) return;
        var link = hrefOf(it.link) || ("https://www.bilibili.com/video/" + it.bvid);
        function detailHTML(){
          return '<div class="video-stage" id="videoStage"><div class="vcover" id="videoCover" role="button" tabindex="0" title="点封面开始播放"><span class="ph">' + esc(it.title) + "</span>" +
            (it.cover ? '<img src="' + esc(it.cover) + '" alt="" referrerpolicy="no-referrer" decoding="async" onerror="this.style.display=\'none\'" style="opacity:1" />' : "") +
            (it.dur ? '<span class="dur-badge">' + esc(it.dur) + "</span>" : "") +
            '<span class="play-badge">▶ 点击封面播放</span></div></div>' +
            '<div class="video-meta">' + esc("发布 " + (it.pubdate || "") + " · 时长 " + (it.dur || "") + " · 播放 " + (it.plays || "")) + "<br>来源：" + esc(it.source || "取景框看世界 · B站") + " · " + esc(it.bvid) + " · 更新 " + esc(it.updated || dataVersion()) + "</div>" +
            (it.desc ? '<div class="ic-note" style="margin-top:8px">' + esc(it.desc) + "</div>" : '<div class="ic-note" style="margin-top:8px">—（UP 主未填写简介）</div>') +
            '<div class="v-status-row" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px"><span class="seg" id="vseg">' + ["未看","已看","已报名"].map(function(s){ return '<button type="button" class="' + (it.status === s ? "on" : "") + '" data-status="' + s + '">' + s + "</button>"; }).join("") + "</span>" +
            '<button type="button" class="text-btn" id="vtotodo">转为今日事项</button>' +
            '<button type="button" class="text-btn" id="vdel">删除</button></div>' +
            '<div class="mfoot" style="margin-top:14px"><button type="button" class="btn" id="vplay">▶ 播放视频</button>' +
            '<a class="btn ghost" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none">在 B 站打开</a></div>';
        }
        function playerHTML(){
          return '<div class="video-stage" id="videoStage"><div class="video-wrap" id="videoWrap"><iframe src="https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(it.bvid) + '&page=1" scrolling="no" title="B站视频播放器"></iframe><button type="button" class="vfs-back" id="vfsBack" aria-label="退出全屏">‹ 返回</button><button type="button" class="vfs-enter" id="vfsEnter" aria-label="全屏播放">⛶ 全屏</button></div>' +
            '<div style="margin-top:10px;display:flex;gap:16px;align-items:center"><button type="button" class="text-btn" id="vback">‹ 返回详情</button><button type="button" class="text-btn" id="vfs">全屏播放</button></div></div>';
        }
        function bindDetail(){
          var cv = document.getElementById("videoCover");
          if(cv){
            cv.addEventListener("click", showPlayer);
            cv.addEventListener("keydown", function(e){ if(e.key === "Enter" || e.key === " "){ e.preventDefault(); showPlayer(); } });
            var cimg = cv.querySelector("img");
            if(cimg) cimg.addEventListener("error", function(){ cimg.style.display = "none"; });
          }
          var pb = document.getElementById("vplay");
          if(pb) pb.addEventListener("click", showPlayer);
          var seg = document.getElementById("vseg");
          if(seg){ seg.querySelectorAll("button").forEach(function(b){ b.addEventListener("click", function(){
            var inf = findItem("infos", it.id); if(!inf) return;
            inf.status = b.getAttribute("data-status"); save(); render();
            seg.querySelectorAll("button").forEach(function(x){ x.classList.toggle("on", x.getAttribute("data-status") === inf.status); });
          }); }); }
          var td = document.getElementById("vtotodo");
          if(td){ td.addEventListener("click", function(){
            DB.todos.push({ id: uid(), title: it.title, period: currentPeriod(), priority: "普通", date: todayStr(), done: false, createdAt: Date.now() });
            save(); toast("已加到今日计划，去「今日计划」里就能看到");
          }); }
          var dl = document.getElementById("vdel");
          if(dl){ dl.addEventListener("click", function(){ doSoftDelete("info-del", it.id); closeModal(); }); }
        }
        function showPlayer(){
          var box = document.getElementById("videoDetail");
          if(!box) return;
          box.innerHTML = playerHTML();
          var back = document.getElementById("vback");
          if(back) back.addEventListener("click", function(){
            var box2 = document.getElementById("videoDetail");
            if(!box2) return;
            box2.innerHTML = detailHTML();
            bindDetail();
          });
          bindVideoFullscreen();
        }
        modalBox.innerHTML = '<div class="mhead"><h3 style="line-height:1.4">' + esc(it.title) + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<div id="videoDetail">' + detailHTML() + "</div>" +
          '<p style="margin-top:10px">播放器是点封面或「播放视频」那一刻才加载的；如果这里播不了，点「在 B 站打开」去 B 站看。</p>' +
          '<div class="mfoot"><button type="button" class="btn ghost" id="mcancel">关闭</button></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
        bindDetail();
      }
      function renderInfo(){
        var missing = missingSeedCount();
        var total = liveList("infos").length;
        var now = new Date();
        var upd = dataVersion() + " " + pad(now.getHours()) + ":" + pad(now.getMinutes());
        var headBtns = '<span style="display:inline-flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn" data-action="info-add">＋ 添加信息</button>' +
          (missing ? '<button type="button" class="btn ghost" data-action="info-restore-seeds">恢复内置信息（缺 ' + missing + " 条）</button>" : "") + "</span>";
        return headHTML("信息搜集平台", "竞赛、考研、视频。",
          headBtns) + introHTML("info") +
          titleCardHTML("info", "radar", "信息搜集平台", "已收录 " + total + " 条 · 来源已核实 · 截止时间以官网为准") +
          '<div class="update-bar"><span class="daily-badge">每日更新</span><span style="font-size:12px">最后更新：' + upd + '</span>' +
          '<button type="button" class="btn refresh" data-action="info-refresh">刷新</button>' +
          '<button type="button" class="btn ghost sm" data-action="info-check-update">更新说明</button>' +
          '<span class="update-note">内容每日更新，个人数据只存本机</span><span id="refreshResult" style="font-size:12px;font-weight:650">' + esc(ui.updateMsg || "") + '</span></div>' +
          (ui.infoChecking ? skeletonHTML() : "") +
          '<section class="up-hero">' +
            '<div class="up-top"><span class="up-avatar" aria-hidden="true">框</span><div>' +
            '<div class="up-kicker">B 站 UP 主 · 视频库入口</div>' +
            '<div class="up-name" style="font-size:20px">取景框看世界</div>' +
            '<div class="up-lines">复旦博士 / B 站大学辅导员</div>' +
            '</div></div>' +
            '<div class="up-stats">' +
              '<div class="up-stat"><b>406.4 万</b><span>粉丝</span></div>' +
              '<div class="up-stat"><b>2023</b><span>百大 UP 主</span></div>' +
              '<div class="up-stat"><b>153 条</b><span>视频总数</span></div>' +
            '</div>' +
            '<button type="button" class="up-enter" data-action="info-enter-videos">进入视频库 →</button>' +
          '</section>' +
          '<section class="up-hero">' +
            '<div class="up-top"><span class="up-avatar" aria-hidden="true">依</span><div>' +
            '<div class="up-kicker">B 站 UP 主 · 视频库入口</div>' +
            '<div class="up-name" style="font-size:20px">依问三不知</div>' +
            '<div class="up-lines">浙大控制 · 竺院创业强化班</div>' +
            '</div></div>' +
            '<div class="up-stats">' +
              '<div class="up-stat"><b>6304</b><span>粉丝</span></div>' +
              '<div class="up-stat"><b>30 条</b><span>视频总数</span></div>' +
            '</div>' +
            '<button type="button" class="up-enter" data-action="info-enter-videos">进入视频库 →</button>' +
          '</section>' +
          '<section class="glass card" style="margin-bottom:14px"><div class="searchbar"><input type="search" id="infoSearch" placeholder="搜索标题、简介或来源…" value="' + esc(ui.infoQ) + '" /></div><p class="hint" data-test="info-search-hint" style="margin:8px 2px 0">搜竞赛、考研信息和 B 站视频。</p></section>' +
          '<div id="infosList">' + infosListHTML() + "</div>";
      }

      /* ================= 学习资料平台 ================= */
      var RES_CATS = ["考研真题","考研电子书","四六级真题","英语学习","名校期中期末试卷","专业试卷","大学资料","考证备考","PPT模板","竞赛活动","求职就业","中学高考","纪录片","效率工具"];
      var __resYearCache = Object.create(null);
      function resYear(r){
        var key = String(r.title || "") + "\n" + String(r.note || "");
        var cached = __resYearCache[key];
        if(cached !== undefined) return cached;
        var y = resYearCompute(r);
        __resYearCache[key] = y;
        return y;
      }
      function resYearCompute(r){
        var note = String(r.note || ""), title = String(r.title || "");
        var m = note.match(/年份：\s*(\d{4})/);
        if(m){ var y0 = parseInt(m[1], 10); if(y0 >= 1900 && y0 <= 2030) return y0; }
        var text = title + " " + note;
        var re = /(?:^|\D)(\d{4})(?!\d)/g, mm;
        while((mm = re.exec(text)) !== null){
          var yy = parseInt(mm[1], 10);
          if(yy >= 1900 && yy <= 2030) return yy;
        }
        return 0;
      }
      function resListHTML(){
        var q = ui.resQ.toLowerCase();
        var list = DB.resources.filter(function(r){
          if(r.deleted_at) return false;
          if(ui.resCat !== "全部" && r.category !== ui.resCat) return false;
          if(q && (r.title + " " + (r.note||"") + " " + (r.source||"")).toLowerCase().indexOf(q) < 0) return false;
          return true;
        }).sort(function(a,b){
          var ca = RES_CATS.indexOf(a.category); if(ca < 0) ca = RES_CATS.length;
          var cb = RES_CATS.indexOf(b.category); if(cb < 0) cb = RES_CATS.length;
          if(ca !== cb) return ca - cb;
          var ya = resYear(a), yb = resYear(b);
          if(ya !== yb) return yb - ya;
          return b.createdAt - a.createdAt;
        });
        if(!list.length) return liveList("resources").length ? emptyHTML("没有符合条件的资料，换个分类或关键词试试。") : emptyActionHTML("还没有资料，添加第一条考研或四六级资料吧。", "＋ 添加资料", "res-add");
        /* J 折叠分组：分类选「全部」且无搜索时按分类分组，默认只展开第一组，其余点开合（箭头＋条数角标）；选了具体分类或搜索时保持平铺列表 */
        if(ui.resCat !== "全部" || q){
          var showAllFlat = !!(ui.resMore && ui.resMore.flat);
          var orderedFlat = list.filter(function(r){ return !r.seed; }).concat(list.filter(function(r){ return !!r.seed; }));
          var shownFlat = showAllFlat ? orderedFlat : orderedFlat.slice(0, 12);
          var fh = shownFlat.map(resRowHTML).join("");
          if(list.length > 12) fh += '<div class="more-row"><button type="button" class="btn ghost sm" data-action="res-flat-more">' + (showAllFlat ? "收起" : "展开全部 " + list.length + " 条") + "</button></div>";
          return fh;
        }
        return resGroupsHTML(list);
      }
      function resRowHTML(r){
        return '<div class="row-item" data-swipe="res-del" data-sid="' + r.id + '"><div class="main"><div class="title">' + esc(r.title) + "</div>" +
          '<div class="meta"><span class="tag blue">' + esc(r.category) + "</span>" +
          (r.fmt ? ' <span class="tag">' + esc(r.fmt) + "</span>" : "") +
          (r.source ? " 来源：" + esc(r.source) : "") +
          (r.note ? '<div style="margin-top:4px">' + esc(r.note) + "</div>" : "") +
          (r.link ? '<div style="margin-top:3px">' + linkHTML(r.link) + "</div>" : "") + "</div></div>" +
          (r.link ? '<a class="btn ghost sm" href="' + esc(hrefOf(r.link)) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none">下载</a>' : "") +
          '<button type="button" class="icon-btn" data-action="res-del" data-id="' + r.id + '" aria-label="删除资料">×</button></div>';
      }
      function resGroupOpen(key, defaultOpen){
        if(ui.resOpen[key] !== undefined) return ui.resOpen[key];
        return !!defaultOpen;
      }
      function resGroupsHTML(list){
        var groups = {};
        list.forEach(function(r){ (groups[r.category] = groups[r.category] || []).push(r); });
        var order = RES_CATS.slice();
        Object.keys(groups).forEach(function(c){ if(order.indexOf(c) < 0) order.push(c); });
        var h = "", first = true;
        order.forEach(function(cat){
          var gitems = groups[cat];
          if(!gitems || !gitems.length) return;
          var key = "res-" + cat;
          var open = resGroupOpen(key, first);
          first = false;
          h += '<section class="glass info-group" id="resgroup-' + esc(key) + '"><button type="button" class="fold-head" data-action="res-group-toggle" data-gkey="' + esc(key) + '" aria-expanded="' + open + '"><span class="fh-title">' + esc(cat) + '</span><span class="tag">' + gitems.length + ' 条</span><span class="fold-arrow">' + (open ? "▾" : "▸") + "</span></button>";
          if(open){
            var showAll = !!(ui.resMore && ui.resMore[key]);
            var shown = showAll ? gitems : gitems.slice(0, 6);
            h += '<div class="fold-body">' + shown.map(resRowHTML).join("");
            if(gitems.length > 6) h += '<div class="more-row"><button type="button" class="btn ghost sm" data-action="res-group-more" data-gkey="' + esc(key) + '">' + (showAll ? "收起" : "展开全部 " + gitems.length + " 条") + "</button></div>";
            h += "</div>";
          }
          h += "</section>";
        });
        return h;
      }
      /* v22：分类切换只刷新列表（不整页 render、不重播 pageIn、不丢搜索框焦点） */
      function refreshResList(){
        var list = document.getElementById("resList");
        if(list) list.innerHTML = resListHTML();
        var chips = document.querySelectorAll(".chips .chip[data-action=\"res-cat\"]");
        chips.forEach(function(c){ c.classList.toggle("active", c.getAttribute("data-cat") === ui.resCat); });
      }
      function renderResource(){
        var cats = ["全部"].concat(RES_CATS);
        var total = liveList("resources").length;
        var counts = {};
        liveList("resources").forEach(function(r){ counts[r.category] = (counts[r.category] || 0) + 1; });
        var missingRes = (typeof SEED_RESOURCES === "undefined" ? 0 : SEED_RESOURCES.length) - liveList("resources").filter(function(r){ return r.seed; }).length;
        return headHTML("学习资料平台", "154 条已核实资料。",
          '<span style="display:inline-flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn" data-action="res-add">＋ 添加资料</button>' +
          (missingRes > 0 ? '<button type="button" class="btn ghost" data-action="res-restore-seeds">恢复内置资料（缺 ' + missingRes + " 条）</button>" : "") + "</span>") + introHTML("resource") +
          titleCardHTML("resource", "cap", "学习资料平台", "共 " + total + " 条 · 本地保存") +
          '<section class="glass card"><div class="searchbar"><input type="search" id="resSearch" placeholder="搜索标题、科目、备注或来源…" value="' + esc(ui.resQ) + '" />' +
          '<div class="chips">' + cats.map(function(c){
            return '<button type="button" class="chip' + (ui.resCat === c ? " active" : "") + '" data-action="res-cat" data-cat="' + esc(c) + '">' + esc(c) + (c !== "全部" && counts[c] ? " " + counts[c] : "") + "</button>";
          }).join("") + "</div></div>" +
          '<div id="resList" style="margin-top:8px">' + resListHTML() + "</div></section>";
      }

      /* ================= 数据与设置（Phase 4） ================= */
      var COLLECTIONS = [
        { key:"todos", label:"今日计划", title:function(x){ return x.title || ""; } },
        { key:"memos", label:"快速备忘", title:function(x){ return x.text || ""; } },
        { key:"workouts", label:"健身计划", title:function(x){ return (x.type || "") + " · " + (x.date || ""); } },
        { key:"meals", label:"饮食计划", title:function(x){ return (x.meal || "") + " · " + (x.content || ""); } },
        { key:"calLogs", label:"饮食热量", title:function(x){ return (x.name || "") + " · 约 " + (+x.totalKcal || 0) + " 千卡"; } },
        { key:"focusLogs", label:"专注记录", title:function(x){ return (+x.minutes || 0) + " 分钟专注 · " + (x.date || ""); } },
        { key:"moodLogs", label:"心情打卡", title:function(x){ return (x.date || "") + " · 心情 " + (+x.mood || 0) + " · 能量 " + (+x.energy || 0); } },
        { key:"games", label:"游戏娱乐", title:function(x){ return x.name || ""; } },
        { key:"notes", label:"学习资料汇总", title:function(x){ return x.title || ""; } },
        { key:"infos", label:"信息搜集平台", title:function(x){ return x.title || ""; } },
        { key:"resources", label:"学习资料平台", title:function(x){ return x.title || ""; } },
        { key:"habits", label:"习惯打卡", title:function(x){ return x.name || ""; } },
        { key:"photos", label:"成就照片墙", title:function(x){ return (x.note || "照片") + " · " + (x.date || ""); } }
      ];
      function trashEntries(){
        var out = [];
        COLLECTIONS.forEach(function(c){
          DB[c.key].forEach(function(x){ if(x.deleted_at) out.push({ key: c.key, label: c.label, title: c.title(x), item: x }); });
        });
        return out.sort(function(a,b){ return b.item.deleted_at - a.item.deleted_at; });
      }
      function renderSettings(){
        var counts = [
          ["今日计划（全部待办）", liveList("todos").length + " 条"],
          ["快速备忘", liveList("memos").length + " 条"],
          ["运动记录", liveList("workouts").length + " 条"],
          ["饮食记录", liveList("meals").length + " 条"],
          ["饮食热量", liveList("calLogs").length + " 条"],
          ["习惯打卡", liveList("habits").length + " 个"],
          ["专注记录", liveList("focusLogs").length + " 条"],
          ["心情打卡", liveList("moodLogs").length + " 条"],
          ["游戏", liveList("games").length + " 个"],
          ["学习资料汇总", liveList("notes").length + " 条"],
          ["搜集的信息", liveList("infos").length + " 条"],
          ["学习资料平台", liveList("resources").length + " 条"],
          ["备份快照", SNAPS.length + " 份"],
          ["回收站", trashEntries().length + " 条"]
        ];
        var theme = (DB.settings && DB.settings.theme) || "sky";
        /* 壁纸预览色不写死渐变：圆点按 data-theme 在 token 块里重定义 --g1..g4，行内渐变只写 var(--…) */
        var themes = [
          ["sky", "晨雾蓝"],
          ["peach", "蜜桃粉"],
          ["mint", "薄荷绿"]
        ];
        var lb = DB.settings && DB.settings.lastBackupAt;
        var trash = trashEntries();
        var mode = modeSetting(), darkNow = isDark();
        var modeCard = '<section class="glass card mode-card"><h2>深夜模式</h2><p class="hint">晚上看不刺眼，只换外观。</p>' +
          '<div class="mode-row"><button type="button" class="switch" role="switch" aria-checked="' + (darkNow ? "true" : "false") + '" aria-label="深夜模式开关" data-action="mode-toggle"><span class="knob">' + ICONS[darkNow ? "moon" : "sun"] + '</span></button>' +
          '<div class="mode-state"><div class="ms1">' + (darkNow ? "深夜模式已开" : "当前是日间模式") + '</div>' +
          '<div class="ms2">' + (mode === "auto" ? "正在跟随系统：系统现在是" + (systemDark() ? "深色" : "浅色") + "，系统变了这里会自动跟着变。点开关可以手动固定。" : "已手动固定为" + (darkNow ? "深夜" : "日间") + "模式，不再跟随系统。") + '</div></div>' +
          (mode !== "auto" ? '<button type="button" class="btn ghost sm" data-action="mode-auto">改回跟随系统</button>' : '<span class="tag blue">跟随系统中</span>') +
          '</div></section>';
        var styleCur = styleSetting();
        var styleCard = '<section class="glass card"><h2>外观主题</h2><p class="hint">点一下立即生效，关掉重开还是这一版。</p>' +
          '<div class="appear-grid">' +
          [["glass","玻璃","苹果毛玻璃 · 半透明磨砂"],["tech","科技","深色霓虹 · 硬朗线条"],["cartoon","卡通","暖色圆润 · 活泼可爱"],["mono","简约黑白","纯黑白灰 · 扁平极简"],["autonight","日夜","跟随系统 · 自动切换"]].map(function(t){
            var on = styleCur === t[0];
            return '<button type="button" class="appear-card ap-' + t[0] + (on ? " on" : "") + '" data-action="style-set" data-style-val="' + t[0] + '" aria-pressed="' + on + '">' + themePrevHTML("pv-" + t[0], on, true) + '<span class="ap-name"><span aria-hidden="true">' + (STYLE_DECO[t[0]] || "") + "</span>" + t[1] + (on ? '<span class="ap-on">使用中</span>' : "") + '</span><span class="ap-desc">' + t[2] + "</span></button>";
          }).join("") + "</div></section>";
        var reduceOn = !!(DB.settings && DB.settings.reduceMotion);
        var reduceCard = '<section class="glass card"><h2>减动效 / 省电</h2><p class="hint">打开后动效全关，老手机更流畅。</p>' +
          '<div class="mode-row"><button type="button" class="switch" role="switch" aria-checked="' + (reduceOn ? "true" : "false") + '" aria-label="减动效开关" data-action="reduce-toggle"><span class="knob"></span></button>' +
          '<div class="mode-state"><div class="ms1">' + (reduceOn ? "减动效已开" : "减动效未开") + '</div><div class="ms2">只改外观和动效，不动任何数据。</div></div></div></section>';
        var netCard = '<section class="glass card"><h2>内容更新与数据存放</h2>' +
          '<div class="kv"><span>内容文件：联网时自动更新，拉不到用内置数据</span></div>' +
          '<div class="kv"><span>个人数据：只存本机浏览器，不上传</span></div>' +
          '<p class="hint" style="margin-top:10px">竞赛、考研保研、视频和学习资料属于内容文件；待办、健身、饮食、游戏、备忘和心情只存本机。</p>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><button type="button" class="btn ghost sm" data-action="hard-refresh">清除缓存并重载</button><span style="font-size:12.5px;color:var(--text2)">新版迟迟不显示时点一下：会注销旧缓存、重新拉最新版，本地记录不受影响。</span></div></section>';
        /* token 表里的色值一律从当前 token 实测读取（getComputedStyle），JS 源码不写死十六进制；
           原始色板中只有已有变量承载的 4 色能实测（蜂蜜黄/冷蓝/炭黑/深夜底），其余 8 色只存在于
           色板层说明与各 rgba token 的基色里、没有独立变量，只列色名不写值。 */
        function tokVal(n){ try { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); } catch(e){ return ""; } }
        var palLine = [["暖米", ""], ["蜂蜜黄", "--honey"], ["蜂蜜棕", ""], ["蓝绿", ""], ["亮蓝绿", ""], ["珊红", ""], ["墨字", ""], ["纸白", ""], ["冷蓝", "--c-neon"], ["炭黑", "--c-ink"], ["暖灰线", ""], ["深夜底", "--c-autodk"]].map(function(p){
          var v = p[1] ? tokVal(p[1]) : "";
          return p[0] + (v ? " " + v : "");
        }).join(" · ");
        var tokenCard = foldSectionHTML("set-tokens", "主题 token 表", "备查",
          '<p class="token-table">三层结构：原始色板 12 色 → 语义角色约 31 个 → 组件变量约 20 个，合计 65 个以内，组件样式全部走 var(--…)。<br>' +
          '原始色板：' + palLine + '<br>' +
          '语义角色：--g1~g4 背景 · --card · --card-strong · --glass-clear · --glass-regular · --stroke · --text · --text2 · --text3 · --accent · --accent-ink · --accent-soft · --honey · --honey-deep · --sel-bg · --sel-fg · --danger · --danger-bg · --warn · --warn-bg · --ok · --ok-bg · --input · --hover · --note-bg · --icon-bg · --shadow · --shadow-sm · --bar<br>' +
          '组件变量：--r-card · --r-panel · --gap-card · --pad-card · --btn-h · --input-h · --nav-h 等，随 data-style 切换。</p>', "");
        return headHTML("数据与设置", "备份、恢复、回收站、清空和外观设置都在这里。") + introHTML("settings") +
          '<div class="stack">' + modeCard + styleCard + reduceCard + netCard + tokenCard +
          '<section class="glass card"><h2>备份与恢复</h2><p class="hint">导出成一个文件；换设备或清了数据，用导入恢复。</p>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button type="button" class="btn big" data-action="export">导出备份</button>' +
            '<button type="button" class="btn ghost" data-action="import">导入备份恢复</button></div>' +
            '<div class="kv" style="margin-top:10px"><span>最近一次备份</span><b>' + (lb ? esc(fmtTime(lb)) : "还没有备份过") + '</b></div></section>' +
          foldSectionHTML("set-snaps", "自动备份快照", SNAPS.length + " 份", '<p class="hint">每天自动存一份，留最近 30 份。</p>' +
            (SNAPS.length ? SNAPS.map(function(s){
              return '<div class="row-item"><div class="main"><div class="title">' + esc(fmtTime(s.at)) +
                (s.label ? ' <span class="tag blue">' + esc(s.label) + "</span>" : "") +
                (s.keep ? ' <span class="tag green">长期保留</span>' : "") +
                '</div><div class="meta">恢复后，数据会回到这份快照保存时的样子</div></div>' +
                '<button type="button" class="btn ghost sm" data-action="snap-keep" data-id="' + s.id + '">' + (s.keep ? "取消长期保留" : "长期保留") + '</button>' +
                '<button type="button" class="btn sm" data-action="snap-restore" data-id="' + s.id + '">恢复</button>' +
                '<button type="button" class="icon-btn" data-action="snap-del" data-id="' + s.id + '" aria-label="删除快照">×</button></div>';
            }).join("") : '<div class="empty">还没有快照，下次打开时会自动生成一份。</div>'), "") +
          foldSectionHTML("set-trash", "回收站", trash.length + " 条", '<p class="hint">点「恢复」找回，「永久删除」不可逆。</p>' +
            (trash.length ? trash.map(function(t){
              return '<div class="row-item"><div class="main"><div class="title">' + esc(t.title) + '</div><div class="meta"><span class="tag">' + esc(t.label) + "</span> 删除于 " + esc(fmtTime(t.item.deleted_at)) + "</div></div>" +
                '<button type="button" class="btn sm" data-action="trash-restore" data-key="' + t.key + '" data-id="' + t.item.id + '">恢复</button>' +
                '<button type="button" class="btn ghost sm" data-action="trash-perm" data-key="' + t.key + '" data-id="' + t.item.id + '">永久删除</button></div>';
            }).join("") : '<div class="empty">回收站是空的。</div>'), "") +
          foldSectionHTML("set-guide", "离线使用说明", "", '<p class="hint">不用登录、不用联网，数据只保存在当前设备上。</p>' +
            '<ul class="guide-list">' + offlineGuideListHTML() + '</ul>' +
            '<div style="margin-top:14px">' + storageStatusHTML() + '</div>' +
            '<div class="kv" style="margin-top:8px"><span>本地存储状态</span><b>' + (STORAGE_OK ? "可用" : "不可用") + '</b></div>', "") +
          foldSectionHTML("set-overview", "数据概览", "", '<p class="hint">本机存了这些（不含回收站）。</p>' +
            counts.map(function(c){ return '<div class="kv"><span>' + esc(c[0]) + "</span><b>" + esc(c[1]) + "</b></div>"; }).join(""), "") +
          '<section class="glass card"><h2>背景色调</h2><p class="hint">换个底色，卡片跟着变。</p><div class="theme-row">' +
            themes.map(function(t){
              return '<span style="text-align:center"><button type="button" class="theme-dot' + (theme === t[0] ? " on" : "") + '" data-action="theme" data-theme="' + t[0] + '" style="background:linear-gradient(125deg,var(--g1),var(--g2),var(--g3))" aria-label="' + t[1] + '"></button><div style="font-size:12.5px;color:var(--text2);margin-top:5px">' + t[1] + "</div></span>";
            }).join("") + "</div></section>" +
          '<section class="glass card danger-zone"><h2>清空全部数据</h2><p class="hint">清光全部数据，先导出备份。</p>' +
            '<button type="button" class="btn danger" data-action="clear">清空全部数据</button></section>' +
          "</div>";
      }

      /* ================= 手机组合页：资料 / 我的 ================= */
      function hubTabsHTML(tabs, cur, action){
        return '<div class="hub-tabs">' + tabs.map(function(t){
          return '<button type="button" class="' + (cur === t[0] ? "on" : "") + '" data-action="' + action + '" data-tab="' + t[0] + '">' + t[1] + "</button>";
        }).join("") + "</div>";
      }
      function renderHub(){
        return hubTabsHTML([["game","游戏娱乐"],["info","信息搜集"],["resource","学习资料平台"]], ui.hubTab, "hub-tab") + RENDER[ui.hubTab]();
      }
      function renderMine(){
        return hubTabsHTML([["settings","数据与设置"]], ui.mineTab, "mine-tab") + RENDER[ui.mineTab]();
      }

      var RENDER = {
        home: renderHome, plan: renderPlan, health: renderHealth,
        game: renderGame, info: renderInfo, resource: renderResource,
        settings: renderSettings, datahub: renderHub, mine: renderMine
      };
      var AFTER = {
        notes: function(){
          var s = document.getElementById("noteSearch");
          if(s) s.addEventListener("input", function(){
            ui.noteQ = s.value;
            document.getElementById("notesList").innerHTML = notesListHTML();
          });
        },
        info: function(){
          var s = document.getElementById("infoSearch");
          if(s) s.addEventListener("input", function(){
            ui.infoQ = s.value;
            refreshInfosList();
          });
          observeCovers();
        },
        resource: function(){
          var s = document.getElementById("resSearch");
          if(s) s.addEventListener("input", function(){
            ui.resQ = s.value;
            document.getElementById("resList").innerHTML = resListHTML();
          });
        },
        health: function(){
          var d = document.getElementById("mealDateInput");
          if(d) d.addEventListener("change", function(){
            if(d.value){ ui.mealDate = d.value; render(); }
          });
          var cd = document.getElementById("calDateInput");
          if(cd) cd.addEventListener("change", function(){
            if(cd.value){ ui.calDate = cd.value; render(); }
          });
          var inp = document.getElementById("qa-chat-input");
          if(inp){
            inp.addEventListener("keydown", function(e){
              if(e.key === "Enter"){ e.preventDefault(); qaSend(inp.value); }
            });
            inp.addEventListener("input", function(){ ui.qaInput = inp.value; });
          }
          scrollChatBottom();
        },
        home: function(){
          var m = document.getElementById("memoInput");
          if(m) m.addEventListener("keydown", function(e){
            if(e.key === "Enter"){ e.preventDefault(); addMemo(); }
          });
        },
        datahub: function(){ var a = AFTER[ui.hubTab]; if(a) a(); },
        mine: function(){ var a = AFTER[ui.mineTab]; if(a) a(); }
      };

      /* v45 记一餐热量：自定义弹窗（选食物＋份量，或手动填；可拍照存图）。 */
      function openCalForm(existing, opts){ opts = opts || {};
        var isEdit = !!existing;
        var st = {
          food: existing ? foodById(existing.foodId) : null,
          custom: !!(existing && !existing.foodId),
          name: existing ? (existing.name || "") : "",
          kcal: existing ? (+existing.kcal || 0) : 0,
          unit: existing ? (existing.unit || "100克") : "100克",
          amount: existing ? String(existing.amount) : "",
          photo: existing ? (existing.photo || "") : "",
          cat: "全部", q: ""
        };
        var mealVal = existing ? existing.meal : (function(){ var h = new Date().getHours(); return h < 10 ? "早餐" : (h < 14 ? "午餐" : (h < 20 ? "晚餐" : "加餐")); })();
        function foodListHTML(){
          var q = st.q.trim();
          var rows = FOOD_LIB.filter(function(f){
            if(st.cat !== "全部" && f.cat !== st.cat) return false;
            if(q && f.name.indexOf(q) < 0) return false;
            return true;
          });
          if(!rows.length) return '<div class="empty">没有找到“' + esc(q || st.cat) + '”，可以点下面手动填。</div>';
          return rows.map(function(f){
            var on = st.food && st.food.id === f.id;
            return '<button type="button" class="cal-food' + (on ? " on" : "") + '" data-cal-food="' + f.id + '"><span>' + esc(f.name) + '</span><span class="kcal">每' + esc(f.unit) + " " + f.kcal + " 千卡</span></button>";
          }).join("");
        }
        function sumText(){
          var amt = parseFloat(st.amount);
          if(st.custom){
            if(!st.name.trim() || !(+st.kcal > 0) || !(amt > 0)) return "填好食物、热量和份量，这里会算出合计。";
            return "合计约 " + calTotalKcal(+st.kcal, st.unit, amt) + " 千卡（每" + st.unit + " " + (+st.kcal) + " 千卡 × " + amt + " " + (st.unit === "100克" ? "克" : "份") + "）";
          }
          if(!st.food || !(amt > 0)) return "选一种食物、填份量，这里会算出合计。";
          return "合计约 " + calTotalKcal(st.food.kcal, st.food.unit, amt) + " 千卡（每" + st.food.unit + " " + st.food.kcal + " 千卡 × " + amt + " " + (st.food.unit === "100克" ? "克" : "份") + "）";
        }
        function portionHTML(){
          var unit = st.custom ? st.unit : (st.food ? st.food.unit : "100克");
          if(unit === "份") return [0.5, 1, 1.5, 2].map(function(v){ return '<button type="button" data-cal-portion="' + v + '">' + (v === 0.5 ? "半份" : v === 1 ? "一份" : v === 1.5 ? "大份" : "两份") + "</button>"; }).join("");
          return [50, 100, 200, 300].map(function(v){ return '<button type="button" data-cal-portion="' + v + '">' + v + "克</button>"; }).join("") +
            '<input type="range" id="cal-amount-range" min="25" max="500" step="25" value="' + (parseFloat(st.amount) || 200) + '" aria-label="份量滑杆（克）" />';
        }
        function refreshSum(){
          var pEl = document.getElementById("cal-portion");
          if(pEl && pEl.getAttribute("data-unit") !== (st.custom ? st.unit : (st.food ? st.food.unit : "100克"))){
            pEl.innerHTML = portionHTML();
            pEl.setAttribute("data-unit", st.custom ? st.unit : (st.food ? st.food.unit : "100克"));
            var rg = document.getElementById("cal-amount-range");
            if(rg) rg.addEventListener("input", function(e){ st.amount = e.target.value; var ai = document.getElementById("cal-amount"); if(ai) ai.value = st.amount; refreshSum(); });
          }
          var sumEl = document.getElementById("cal-sum");
          if(sumEl) sumEl.textContent = sumText();
          var unitLab = document.getElementById("cal-unit-lab");
          if(unitLab) unitLab.textContent = st.custom ? (st.unit === "100克" ? "克" : "份") : (st.food ? (st.food.unit === "100克" ? "克" : "份") : "克");
        }
        function refresh(){
          var listEl = document.getElementById("cal-foods");
          if(listEl) listEl.innerHTML = foodListHTML();
          refreshSum();
          var cust = document.getElementById("cal-custom");
          if(cust) cust.hidden = !st.custom;
          var tog = document.getElementById("cal-custom-toggle");
          if(tog) tog.textContent = st.custom ? "← 回到食物库里选" : "不在库里？手动填食物";
          var prev = document.getElementById("cal-photo-prev");
          if(prev) prev.innerHTML = st.photo ? '<img src="' + st.photo + '" alt="已拍的照片" /><div><button type="button" class="btn ghost sm" id="cal-photo-remove">去掉照片</button></div>' : "";
          var rm = document.getElementById("cal-photo-remove");
          if(rm) rm.addEventListener("click", function(){ st.photo = ""; var fi = document.getElementById("cal-photo"); if(fi) fi.value = ""; refresh(); });
        }
        modalBox.innerHTML = '<div class="mhead"><h3>' + (isEdit ? "编辑热量记录" : (opts.photoFirst ? "拍一下，记热量" : "记一餐热量")) + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<form id="mform" novalidate>' +
          '<div class="field"><label for="cal-meal">餐别</label><select id="cal-meal">' + ["早餐","午餐","晚餐","加餐"].map(function(m){ return '<option value="' + m + '"' + (m === mealVal ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select></div>" +
          (calFreqFoods().length ? '<div class="field"><label>常吃（点一下选）</label><div class="chips" id="cal-freq">' + calFreqFoods().map(function(f){ return '<button type="button" class="chip" data-cal-freq="' + f.id + '">' + esc(f.name) + "</button>"; }).join("") + "</div></div>" : "") +
          '<div class="field"><label for="cal-q">搜食物（食物库 65 种）</label><input type="search" id="cal-q" placeholder="比如：米饭、鸡胸肉…" value="" /></div>' +
          '<div class="chips" id="cal-cats">' + FOOD_CATS.map(function(c){ return '<button type="button" class="chip' + (c === "全部" ? " active" : "") + '" data-cal-cat="' + c + '">' + c + "</button>"; }).join("") + "</div>" +
          '<div class="cal-food-list" id="cal-foods"></div>' +
          '<div style="margin:10px 0"><button type="button" class="btn ghost sm" id="cal-custom-toggle">不在库里？手动填食物</button></div>' +
          '<div id="cal-custom" hidden>' +
          '<div class="field"><label for="cal-cname">食物名</label><input type="text" id="cal-cname" placeholder="比如：食堂的麻辣烫" /></div>' +
          '<div class="field"><label for="cal-ckcal">热量（每 100 克 / 每份，千卡）</label><input type="number" id="cal-ckcal" min="0" step="any" placeholder="比如 150" /></div>' +
          '<div class="field"><label for="cal-cunit">按什么算</label><select id="cal-cunit"><option value="100克">按 100 克算</option><option value="份">按份算</option></select></div>' +
          "</div>" +
          '<div class="field"><label for="cal-amount">份量</label><div style="display:flex;gap:8px;align-items:center"><input type="number" id="cal-amount" min="0" step="any" placeholder="比如 200" style="flex:1" /><span id="cal-unit-lab">克</span></div>' +
          '<div class="cal-portion" id="cal-portion"></div></div>' +
          '<div class="cal-sum" id="cal-sum"></div>' +
          '<div class="field"><label for="cal-photo">拍照存图（可选，只存本机）</label><input type="file" id="cal-photo" accept="image/*" capture="environment" /><div class="cal-photo-prev" id="cal-photo-prev"></div><p class="hint" style="margin-top:6px">照片压缩后存本机，最多 20 张。</p>' +
          '<label style="display:flex;gap:8px;align-items:center;font-size:14px;font-weight:700;margin-top:4px"><input type="checkbox" id="cal-to-wall" /> 同步到成就照片墙「吃」</label></div>' +
          '<div class="mfoot"><button type="button" class="btn ghost" id="mcancel">取消</button><button type="submit" class="btn">保存</button></div></form>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
        if(isEdit){
          if(st.custom){
            var cn = document.getElementById("cal-cname"); if(cn) cn.value = st.name;
            var ck = document.getElementById("cal-ckcal"); if(ck) ck.value = String(st.kcal);
            var cu = document.getElementById("cal-cunit"); if(cu) cu.value = st.unit;
          }
          var am = document.getElementById("cal-amount"); if(am) am.value = st.amount;
        }
        refresh();
        document.getElementById("cal-q").addEventListener("input", function(e){ st.q = e.target.value; refresh(); });
        var freqEl = document.getElementById("cal-freq");
        if(freqEl) freqEl.addEventListener("click", function(e){
          var b = e.target.closest("[data-cal-freq]"); if(!b) return;
          st.food = foodById(b.getAttribute("data-cal-freq")); st.custom = false;
          st.name = st.food.name; st.kcal = st.food.kcal; st.unit = st.food.unit;
          if(!st.amount) st.amount = st.food.unit === "份" ? "1" : "200";
          var ai2 = document.getElementById("cal-amount"); if(ai2) ai2.value = st.amount;
          refresh();
        });
        var portionEl = document.getElementById("cal-portion");
        if(portionEl) portionEl.addEventListener("click", function(e){
          var b = e.target.closest("[data-cal-portion]"); if(!b) return;
          st.amount = b.getAttribute("data-cal-portion");
          var ai3 = document.getElementById("cal-amount"); if(ai3) ai3.value = st.amount;
          var rg2 = document.getElementById("cal-amount-range"); if(rg2) rg2.value = st.amount;
          refreshSum();
        });
        if(opts.photoFirst){
          var pf = document.getElementById("cal-photo");
          if(pf) setTimeout(function(){ try{ pf.click(); }catch(e){} }, 60);
        }
        document.getElementById("cal-cats").addEventListener("click", function(e){
          var b = e.target.closest("[data-cal-cat]"); if(!b) return;
          st.cat = b.getAttribute("data-cal-cat");
          modalBox.querySelectorAll("[data-cal-cat]").forEach(function(x){ x.classList.toggle("active", x === b); });
          refresh();
        });
        document.getElementById("cal-foods").addEventListener("click", function(e){
          var b = e.target.closest("[data-cal-food]"); if(!b) return;
          st.food = foodById(b.getAttribute("data-cal-food")); st.custom = false;
          st.name = st.food.name; st.kcal = st.food.kcal; st.unit = st.food.unit;
          if(!st.amount){ st.amount = st.food.unit === "份" ? "1" : "200"; var ai4 = document.getElementById("cal-amount"); if(ai4) ai4.value = st.amount; }
          refresh();
        });
        document.getElementById("cal-custom-toggle").addEventListener("click", function(){
          st.custom = !st.custom;
          if(st.custom){ st.food = null; }
          refresh();
        });
        document.getElementById("cal-amount").addEventListener("input", function(e){ st.amount = e.target.value; refreshSum(); });
        var cnameEl = document.getElementById("cal-cname");
        if(cnameEl) cnameEl.addEventListener("input", function(e){ st.name = e.target.value; refreshSum(); });
        var ckcalEl = document.getElementById("cal-ckcal");
        if(ckcalEl) ckcalEl.addEventListener("input", function(e){ st.kcal = parseFloat(e.target.value) || 0; refreshSum(); });
        var cunitEl = document.getElementById("cal-cunit");
        if(cunitEl) cunitEl.addEventListener("change", function(e){ st.unit = e.target.value; refreshSum(); });
        document.getElementById("cal-photo").addEventListener("change", function(e){
          var f = e.target.files && e.target.files[0];
          if(!f) return;
          if(!st.photo && calPhotoCount() >= CAL_PHOTO_MAX){ toast("照片已存满 " + CAL_PHOTO_MAX + " 张，删掉旧照片再拍"); e.target.value = ""; return; }
          compressCalPhoto(f, function(dataUrl, err){
            if(!dataUrl){ toast(err === "tooBig" ? "这张照片压完还是太大，没存上，换一张试试" : "这张照片读不出来，换一张试试"); e.target.value = ""; return; }
            st.photo = dataUrl; refresh();
          });
        });
        document.getElementById("mform").addEventListener("submit", function(e){
          e.preventDefault();
          var meal = document.getElementById("cal-meal").value;
          var amt = parseFloat(st.amount);
          if(!(amt > 0)){ toast("没存上：填一下份量"); return; }
          var entry;
          if(st.custom){
            if(!st.name.trim()){ toast("没存上：手动填要写食物名"); return; }
            if(!(st.kcal > 0)){ toast("没存上：手动填要写热量"); return; }
            entry = { foodId: "", name: st.name.trim(), kcal: +st.kcal, unit: st.unit };
          } else {
            if(!st.food){ toast("没存上：先在上面选一种食物"); return; }
            entry = { foodId: st.food.id, name: st.food.name, kcal: st.food.kcal, unit: st.food.unit };
          }
          var total = calTotalKcal(entry.kcal, entry.unit, amt);
          var macro = calMacroOf({ foodId: entry.foodId, unit: entry.unit, amount: amt, totalKcal: total });
          if(isEdit){
            existing.date = ui.calDate; existing.meal = meal;
            existing.foodId = entry.foodId; existing.name = entry.name; existing.kcal = entry.kcal; existing.unit = entry.unit;
            existing.amount = amt; existing.totalKcal = total; existing.photo = st.photo;
            existing.p = Math.round(macro.p * 10) / 10; existing.f = Math.round(macro.f * 10) / 10; existing.c = Math.round(macro.c * 10) / 10;
            save(); render(); closeModal(); toast("已改成约 " + total + " 千卡");
          } else {
            DB.calLogs = DB.calLogs || [];
            DB.calLogs.push({ id: uid(), date: ui.calDate, meal: meal, foodId: entry.foodId, name: entry.name, kcal: entry.kcal, unit: entry.unit, amount: amt, totalKcal: total, photo: st.photo, p: Math.round(macro.p * 10) / 10, f: Math.round(macro.f * 10) / 10, c: Math.round(macro.c * 10) / 10, createdAt: Date.now() });
            var toWall = document.getElementById("cal-to-wall");
            if(st.photo && toWall && toWall.checked && livePhotos().length < PHOTO_MAX){
              DB.photos = DB.photos || [];
              DB.photos.push({ id: uid(), cat: "eat", img: st.photo, note: entry.name + " · 约 " + total + " 千卡", date: ui.calDate, createdAt: Date.now() });
            }
            save(); render(); closeModal(); toast("已记录约 " + total + " 千卡");
          }
        });
      }
      function viewCalPhoto(id){
        var c = findItem("calLogs", id);
        if(!c || !c.photo) return;
        modalBox.innerHTML = '<div class="mhead"><h3>' + esc(c.name) + ' · 约 ' + (+c.totalKcal || 0) + ' 千卡</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<img src="' + c.photo + '" alt="饮食照片" style="width:100%;border-radius:12px" />' +
          '<div class="mfoot"><button type="button" class="btn" id="mcancel">知道了</button></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mclose").addEventListener("click", closeModal);
      }
      /* ================= 操作 ================= */
      function currentPeriod(){
        var h = new Date().getHours();
        return h < 12 ? "上午" : (h < 18 ? "下午" : "晚上");
      }
      function doSoftDelete(action, id){
        var map = { "todo-del":"todos", "memo-del":"memos", "workout-del":"workouts", "meal-del":"meals", "cal-del":"calLogs", "focus-del":"focusLogs", "mood-del":"moodLogs", "sleep-del":"sleeps", "game-del":"games", "note-del":"notes", "info-del":"infos", "res-del":"resources", "habit-del":"habits", "photo-del":"photos" };
        var key = map[action];
        if(!key) return;
        var it = findItem(key, id);
        if(it){ it.deleted_at = Date.now(); save(); render(); toast("已移到回收站，可在「数据与设置」恢复"); }
      }
      function setRowHTML(s, i, total){
        return '<div class="set-row"><span class="set-lab">第 ' + (i + 1) + ' 组</span>' +
          '<span class="stepper"><button type="button" data-step="reps:-1" data-i="' + i + '" aria-label="次数减一">−</button><input type="number" min="0" data-set="reps" data-i="' + i + '" value="' + (s.reps || 0) + '"><span class="unit">次</span><button type="button" data-step="reps:1" data-i="' + i + '" aria-label="次数加一">＋</button></span>' +
          '<span class="stepper"><button type="button" data-step="weight:-2.5" data-i="' + i + '" aria-label="重量减小">−</button><input type="number" min="0" step="0.5" data-set="weight" data-i="' + i + '" value="' + (s.weight || 0) + '"><span class="unit">kg</span><button type="button" data-step="weight:2.5" data-i="' + i + '" aria-label="重量加大">＋</button></span>' +
          (total > 1 ? '<button type="button" class="icon-btn" data-delset="' + i + '" aria-label="删除这一组">×</button>' : "") + "</div>";
      }
      function openWorkoutForm(w, onSave){
        var sets = (w.sets && w.sets.length ? w.sets : [{ reps: 10, weight: 0 }]).map(function(s){ return { reps: +s.reps || 0, weight: +s.weight || 0 }; });
        var isEdit = !!w.id;
        var qProjects = ["跑步","快走","游泳","力量训练","瑜伽","骑行","篮球","羽毛球","跳绳"];
        var moreInner = fieldHTML({ name:"date", label:"日期", type:"date", value: w.date || todayStr(), required:true }) +
          fieldHTML({ name:"iconKey", label:"选个图标（点一下就行）", type:"workouticon", value: w.iconKey || "" }) +
          '<div class="field"><label>每组次数 / 重量（力量训练用，可不填）</label><div id="setsBox"></div>' +
          '<button type="button" class="btn ghost sm" id="addSet" style="margin-top:8px">＋ 加一组</button></div>' +
          fieldHTML({ name:"note", label:"备注（可选）", value: w.note || "", placeholder:"比如：5 公里" });
        modalBox.innerHTML = '<div class="mhead"><h3>' + (isEdit ? "编辑运动记录" : "添加运动记录") + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          '<form id="mform" novalidate>' +
          fieldHTML({ name:"type", label:"运动项目", value: w.type || "", required:true, placeholder:"比如：跑步", list:qProjects }) +
          '<div class="qchips">' + qProjects.map(function(p){ return '<button type="button" class="chip' + (w.type === p ? " on" : "") + '" data-qtype="' + p + '">' + p + "</button>"; }).join("") + "</div>" +
          fieldHTML({ name:"duration", label:"时长（分钟）", type:"number", min:0, value: isEdit ? ((w.duration != null && w.duration !== "") ? w.duration : "") : 30, placeholder:"30" }) +
          (isEdit ? moreInner : '<details class="more-fields"><summary>更多选项</summary>' + moreInner + "</details>") +
          '<div class="mfoot"><button type="button" class="btn ghost" id="mcancel">取消</button><button type="submit" class="btn">保存</button></div></form>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        bindGameIconPicker();
        document.getElementById("mform").addEventListener("click", function(e){
          var c = e.target.closest("[data-qtype]");
          if(!c) return;
          var nm = c.getAttribute("data-qtype");
          var tEl = document.getElementById("mf-type");
          if(tEl) tEl.value = nm;
          var p = workoutPresetByName(nm);
          var ik = document.getElementById("mf-iconKey");
          if(ik && p) ik.value = p.key;
          modalBox.querySelectorAll("[data-qtype]").forEach(function(x){ x.classList.toggle("on", x === c); });
          modalBox.querySelectorAll(".gi-tile").forEach(function(t){ t.classList.toggle("on", !!p && t.getAttribute("data-gi-key") === p.key); });
        });
        if(w.iconBg){
          var wbg = document.getElementById("mf-iconBg");
          if(wbg) wbg.value = w.iconBg;
          var wcb = document.getElementById("giCustomBox");
          if(wcb) wcb.style.background = w.iconBg;
        }
        var setsBox = document.getElementById("setsBox");
        function drawSets(){
          setsBox.innerHTML = sets.map(function(s, i){ return setRowHTML(s, i, sets.length); }).join("");
        }
        drawSets();
        setsBox.addEventListener("click", function(e){
          var st = e.target.closest("[data-step]");
          var del = e.target.closest("[data-delset]");
          if(st){
            var parts = st.getAttribute("data-step").split(":");
            var i = +st.getAttribute("data-i");
            sets[i][parts[0]] = Math.max(0, Math.round(((+sets[i][parts[0]] || 0) + parseFloat(parts[1])) * 10) / 10);
            drawSets();
          } else if(del){
            sets.splice(+del.getAttribute("data-delset"), 1);
            if(!sets.length) sets.push({ reps: 10, weight: 0 });
            drawSets();
          }
        });
        setsBox.addEventListener("change", function(e){
          var inp = e.target.closest("[data-set]");
          if(!inp) return;
          sets[+inp.getAttribute("data-i")][inp.getAttribute("data-set")] = Math.max(0, +inp.value || 0);
        });
        document.getElementById("addSet").addEventListener("click", function(){
          var last = sets[sets.length - 1] || { reps: 10, weight: 0 };
          sets.push({ reps: last.reps, weight: last.weight });
          drawSets();
        });
        document.getElementById("mclose").addEventListener("click", closeModal);
        document.getElementById("mcancel").addEventListener("click", closeModal);
        document.getElementById("mform").addEventListener("submit", function(e){
          e.preventDefault();
          var typeEl = document.getElementById("mf-type");
          var type = typeEl.value.trim();
          var typeWrap = modalBox.querySelector('[data-field="type"]');
          if(typeWrap) typeWrap.classList.toggle("invalid", !type);
          if(!type){ typeEl.focus(); setSaveStatus("error"); toast("没存上：必填项还没填，点一下重试"); return; }
          var keptSets = sets.filter(function(s){ return s.reps > 0 || s.weight > 0; });
          var ikEl = document.getElementById("mf-iconKey");
          var ibEl = document.getElementById("mf-iconBg");
          var ikVal = ikEl ? ikEl.value : "";
          onSave({
            date: document.getElementById("mf-date").value || todayStr(),
            type: type,
            duration: +document.getElementById("mf-duration").value || 0,
            note: document.getElementById("mf-note").value.trim(),
            sets: keptSets,
            iconKey: ikVal,
            iconBg: ikVal === "custom" ? (ibEl ? ibEl.value : "") : ""
          });
          closeModal();
        });
      }
      function addMemo(){
        var input = document.getElementById("memoInput");
        var text = input ? input.value.trim() : "";
        if(!text){ toast("先写点什么再记下"); return; }
        DB.memos.push({ id: uid(), text: text, createdAt: Date.now() });
        save(); render(); toast("已记下");
      }
      function shiftMealDate(days){
        var d = parseD(ui.mealDate); d.setDate(d.getDate() + days);
        ui.mealDate = dateStr(d); render();
      }
      function shiftCalDate(days){
        var d = parseD(ui.calDate); d.setDate(d.getDate() + days);
        ui.calDate = dateStr(d); render();
      }
      function exportBackup(){
        var payload = JSON.stringify({ app: "worklife", version: 1, exportedAt: new Date().toISOString(), data: DB }, null, 2);
        var blob = new Blob([payload], { type: "application/json" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "worklife-backup-" + todayStr() + ".json";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 2000);
        toast("备份已下载");
        DB.settings = DB.settings || { theme: "sky", hideGuide: false, lastBackupAt: 0 };
        DB.settings.lastBackupAt = Date.now();
        save();
        if(current === "settings" || current === "mine") render();
      }
      function doClear(){
        DB = blankData();
        document.documentElement.setAttribute("data-theme", "sky");
        applyAppearance();
        seedInfosIfNeeded(); seedResourcesIfNeeded();
        save(); render(); toast("已清空全部数据（内置信息和视频已自动保留）");
      }

      function parseImport(text){
        var parsed;
        try{ parsed = JSON.parse(text); }catch(e){ return null; }
        if(!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
        var data = (parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)) ? parsed.data : parsed;
        var keys = ["todos","memos","workouts","templates","meals","calLogs","focusLogs","moodLogs","sleeps","games","notes","infos","resources","qaChat","focusBreaks","habits","todoGroups","photos"];
        var b = blankData(), found = 0;
        for(var i = 0; i < keys.length; i++){
          var k = keys[i];
          if(data[k] !== undefined){
            if(!Array.isArray(data[k])) return null;
            b[k] = data[k]; found++;
          }
        }
        if(data.moods && typeof data.moods === "object" && !Array.isArray(data.moods)) b.moods = data.moods;
        if(typeof data.qaAvatar === "number") b.qaAvatar = data.qaAvatar;
        if(!found) return null;
        if(data.settings !== undefined){
          if(!data.settings || typeof data.settings !== "object" || Array.isArray(data.settings)) return null;
          b.settings = normalizeData({ settings: data.settings }).settings;
        }
        /* 条目 id 会被拼进 HTML 属性：导入时只接受本 App 的 id 字符集（字母/数字/连字符/下划线），
           其余一律换成新 id，防止别人制作的备份文件借 id 注入属性、执行脚本 */
        var idOk = /^[A-Za-z0-9_-]+$/;
        keys.forEach(function(k){
          (b[k] || []).forEach(function(it){
            if(it && typeof it === "object" && (typeof it.id !== "string" || !idOk.test(it.id))) it.id = uid();
          });
        });
        return b;
      }
      var importInput = document.getElementById("importFile");
      importInput.addEventListener("change", function(){
        var f = importInput.files && importInput.files[0];
        importInput.value = "";
        if(!f) return;
        var reader = new FileReader();
        reader.onload = function(){
          var b = parseImport(reader.result);
          if(!b){
            toast("备份文件损坏或格式不对，已拒绝导入，现有数据没有被改动");
            return;
          }
          confirmModal("导入备份", "导入会用备份文件覆盖当前全部数据。导入前会先把当前数据另存一份快照，确定继续吗？", "确认导入", false, function(){
            makeSnapshot("导入前安全备份");
            DB = b; seedInfosIfNeeded(); seedResourcesIfNeeded(); save();
            document.documentElement.setAttribute("data-theme", (DB.settings && DB.settings.theme) || "sky");
            applyAppearance();
            go("home"); toast("数据恢复完成");
          });
        };
        reader.onerror = function(){ toast("文件读取失败，现有数据没有被改动"); };
        reader.readAsText(f);
      });

      content.addEventListener("click", function(e){
        var el = e.target.closest("[data-action]");
        if(!el) return;
        var action = el.getAttribute("data-action");
        var id = el.getAttribute("data-id");

        if(action === "goto"){ go(el.getAttribute("data-page")); return; }
        if(action === "reduce-toggle"){
          DB.settings = DB.settings || {};
          DB.settings.reduceMotion = !DB.settings.reduceMotion;
          applyReduce(); save(); render();
          toast(DB.settings.reduceMotion ? "减动效已开：卡片改纯色底、动效关闭" : "减动效已关");
          return;
        }
        if(action === "mode-toggle"){
          DB.settings = DB.settings || {};
          DB.settings.mode = isDark() ? "light" : "dark";
          applyAppearance(); save(); render();
          toast(DB.settings.mode === "dark" ? "深夜模式已开" : "已切回日间模式");
          return;
        }
        if(action === "mode-auto"){
          DB.settings = DB.settings || {};
          DB.settings.mode = "auto";
          applyAppearance(); save(); render();
          toast("已改回跟随系统");
          return;
        }
        if(action === "hub-tab"){ ui.hubTab = el.getAttribute("data-tab"); render(); return; }
        if(action === "mine-tab"){ ui.mineTab = el.getAttribute("data-tab"); render(); return; }
        if(action === "quick-memo"){
          var mi = document.getElementById("memoInput");
          if(mi){ mi.scrollIntoView({ block: "center" }); mi.focus(); }
          return;
        }

        if(action === "mood-set"){
          DB.moods = DB.moods || {};
          DB.moods[todayStr()] = el.getAttribute("data-mood");
          save(); render(); return;
        }
        if(action === "guide-close"){
          DB.settings = DB.settings || { theme: "sky" };
          DB.settings.hideGuide = true;
          save(); render(); toast("已关闭说明，可在「数据与设置」里随时查看");
          return;
        }

        if(action === "todo-toggle"){
          var t = DB.todos.filter(function(x){ return x.id === id; })[0];
          var wasCkT = checkinDoneToday();
          if(t){ t.done = !t.done; save(); render(); if(t.done) toastAfterRecord(wasCkT, "完成一条 ✓"); }
          return;
        }
        if(action === "todo-del"){ doSoftDelete("todo-del", id); return; }
        if(action === "todo-tomorrow"){
          var tt = findItem("todos", id);
          if(tt){
            var tm1 = new Date(); tm1.setDate(tm1.getDate() + 1);
            tt.date = dateStr(tm1);
            save(); render(); toast("已移到明天");
          }
          return;
        }
        if(action === "todo-add"){
          formModal("添加待办", [
            { name:"title", label:"要做什么", required:true, placeholder:"比如：复习高数第三章" },
            { name:"date", label:"日期", type:"date", value: ui.planSel || todayStr(), required:true },
            { name:"period", label:"时间段（选填）", type:"select", options:PERIODS, value: currentPeriod() },
            { name:"priority", label:"优先级（选填）", type:"select", options:["P4","P3","P2","P1"], value:"P4" },
            { name:"estPomo", label:"预计几个番茄（选填）", type:"select", options:["不设","1","2","3","4","5","6","7","8"], value:"不设" },
            { name:"group", label:"分组（选填）", type:"select", options:["未分组"].concat(todoGroupsLive().map(function(g){ return g.name; })), value:"未分组" }
          ], "添加", function(d){
            if(!d.title) return;
            var grp = todoGroupsLive().filter(function(g){ return g.name === d.group; })[0];
            DB.todos.push({ id: uid(), title: d.title, period: d.period, priority: d.priority || "普通", date: d.date || todayStr(), done:false, estPomo: Math.max(0, Math.min(8, parseInt(d.estPomo, 10) || 0)), groupId: grp ? grp.id : "", createdAt: Date.now() });
            save(); render(); toast("已添加");
          });
          return;
        }

        if(action === "todo-pomo-set"){
          var pt = findItem("todos", id); if(!pt) return;
          var curEst = Math.max(0, Math.min(8, +pt.estPomo || 0));
          formModal("预计番茄数", [
            { name:"estPomo", label:"这件事预计几个番茄", type:"select", options:["不设","1","2","3","4","5","6","7","8"], value: curEst ? String(curEst) : "不设" }
          ], "保存", function(d){
            pt.estPomo = Math.max(0, Math.min(8, parseInt(d.estPomo, 10) || 0));
            save(); render(); toast(pt.estPomo ? "已设预计 " + pt.estPomo + " 个番茄" : "已取消预计番茄");
          });
          return;
        }

        if(action === "habit-add"){ openHabitForm(null); return; }
        if(action === "habit-edit"){ var hb0 = findItem("habits", id); if(hb0) openHabitForm(hb0); return; }
        if(action === "habit-check"){
          var hb1 = findItem("habits", id); if(!hb1) return;
          hb1.logs = hb1.logs || {};
          var td1 = todayStr();
          var cur1 = habitCountOn(hb1, td1);
          if(cur1 >= (hb1.target || 1)){ toast("今天「" + hb1.name + "」已经达标啦"); return; }
          hb1.logs[td1] = cur1 + 1;
          save(); render();
          toast(hb1.logs[td1] >= (hb1.target || 1) ? "「" + hb1.name + "」今日达标，连续 " + habitStreak(hb1) + (hb1.period === "week" ? " 周" : " 天") : "「" + hb1.name + "」" + hb1.logs[td1] + "/" + (hb1.target || 1));
          return;
        }
        if(action === "habit-undo"){
          var hb2 = findItem("habits", id); if(!hb2) return;
          hb2.logs = hb2.logs || {};
          var td2 = todayStr();
          if(habitCountOn(hb2, td2) > 0){ hb2.logs[td2] = habitCountOn(hb2, td2) - 1; if(!hb2.logs[td2]) delete hb2.logs[td2]; save(); render(); }
          return;
        }
        if(action === "habit-del"){ doSoftDelete("habit-del", id); return; }
        if(action === "todo-group-add"){
          formModal("新建待办分组", [{ name: "name", label: "分组名", type: "text", placeholder: "比如：学习 / 生活 / 竞赛", required: true }], "新建", function(v){
            DB.todoGroups = DB.todoGroups || [];
            if(DB.todoGroups.some(function(g){ return g.name === v.name.trim(); })){ toast("已经有这个分组了"); return; }
            DB.todoGroups.push({ id: uid(), name: v.name.trim(), createdAt: Date.now() });
            save(); render(); toast("分组「" + v.name.trim() + "」建好了，待办上点分组标签就能挪进去");
          });
          return;
        }
        if(action === "todo-group-fold"){
          var fk = "tg-" + id;
          ui.folds[fk] = ui.folds[fk] === false ? true : false;
          render(); return;
        }
        if(action === "todo-group-del"){
          var g0 = (DB.todoGroups || []).filter(function(g){ return g.id === id; })[0];
          if(!g0) return;
          confirmModal("删掉分组「" + g0.name + "」？", "组里的待办不会删，会回到「未分组」。", "删掉分组", true, function(){
            DB.todoGroups = (DB.todoGroups || []).filter(function(g){ return g.id !== id; });
            (DB.todos || []).forEach(function(t){ if(t.groupId === id) t.groupId = ""; });
            save(); render(); toast("分组已删，待办回到未分组");
          });
          return;
        }
        if(action === "todo-group-set"){
          var t0 = findItem("todos", id); if(!t0) return;
          var opts = ["未分组"].concat((DB.todoGroups || []).map(function(g){ return g.name; }));
          formModal("把待办挪到哪个分组", [{ name: "g", label: "分组", type: "select", options: opts, value: groupNameOf(t0) || "未分组" }], "挪过去", function(v){
            var g1 = (DB.todoGroups || []).filter(function(g){ return g.name === v.g; })[0];
            t0.groupId = g1 ? g1.id : "";
            save(); render(); toast(g1 ? "已挪到「" + g1.name + "」" : "已回到未分组");
          });
          return;
        }
        if(action === "noise-set"){ noisePick(el.getAttribute("data-noise") || "off"); return; }
        if(action === "cal-snap"){ openCalForm(null, { photoFirst: true }); return; }
        if(action === "cal-goal"){
          formModal("每日热量目标", [{ name: "goal", label: "目标（千卡/天）", type: "number", value: String(calGoal()), required: true, placeholder: "一般男生约 2200、女生约 1800" }], "保存目标", function(v){
            var g = Math.round(+v.goal);
            if(!(g >= 800 && g <= 6000)){ toast("没存上：目标填 800–6000 之间的数"); return; }
            DB.settings.calGoal = g; save(); render(); toast("热量目标已设为 " + g + " 千卡/天");
          });
          return;
        }
        if(action === "quote-next"){ ui.quoteOff = (ui.quoteOff || 0) + 1; render(); return; }
        if(action === "memo-add"){ addMemo(); return; }
        if(action === "memo-del"){ doSoftDelete("memo-del", id); return; }

        if(action === "workout-add"){
          var wasCkW = checkinDoneToday();
          openWorkoutForm({}, function(d){
            DB.workouts.push({ id: uid(), date: d.date, type: d.type, duration: d.duration, note: d.note, sets: d.sets, iconKey: d.iconKey || "", iconBg: d.iconBg || "", createdAt: Date.now() });
            save(); render(); toastAfterRecord(wasCkW, "已记录");
          });
          return;
        }
        if(action === "workout-quick"){
          var qnm = el.getAttribute("data-type") || "跑步";
          var wasCkQ = checkinDoneToday();
          var qp = workoutPresetByName(qnm);
          DB.workouts.push({ id: uid(), date: todayStr(), type: qnm, duration: 30, note: "", sets: [{ reps: 10, weight: 0 }, { reps: 10, weight: 0 }, { reps: 10, weight: 0 }], iconKey: qp ? qp.key : "", iconBg: "", createdAt: Date.now() });
          save(); render(); toastAfterRecord(wasCkQ, "已记" + qnm + " 30 分钟");
          return;
        }
        if(action === "workout-edit"){
          var w0 = findItem("workouts", id);
          if(!w0) return;
          openWorkoutForm(w0, function(d){
            w0.date = d.date; w0.type = d.type; w0.duration = d.duration; w0.note = d.note; w0.sets = d.sets; w0.iconKey = d.iconKey || ""; w0.iconBg = d.iconBg || "";
            save(); render(); toast("已保存：" + d.type + (d.duration ? " " + d.duration + " 分钟" : ""));
          });
          return;
        }
        if(action === "workout-del"){ doSoftDelete("workout-del", id); return; }
        if(action === "template-add"){
          formModal("新建运动模板", [
            { name:"iconKey", label:"选个图标（点一下就行）", type:"workouticon" },
            { name:"name", label:"模板名（运动项目）", required:true, placeholder:"比如：跑步 / 胸肌训练", list:["跑步","快走","游泳","力量训练","瑜伽","骑行"] },
            { name:"duration", label:"默认时长（分钟）", type:"number", min:0, placeholder:"30" }
          ], "保存模板", function(d){
            if(!d.name) return;
            var tbg = document.getElementById("mf-iconBg");
            DB.templates = DB.templates || [];
            DB.templates.push({ id: uid(), name: d.name, duration: +d.duration || 0, iconKey: d.iconKey || "", iconBg: d.iconKey === "custom" ? (tbg ? tbg.value : "") : "", createdAt: Date.now() });
            save(); render(); toast("模板已保存");
          });
          return;
        }
        if(action === "template-start"){
          var tp = (DB.templates || []).filter(function(x){ return x.id === id; })[0];
          var wasCkT2 = checkinDoneToday();
          if(!tp) return;
          var past = liveList("workouts").filter(function(x){ return x.type === tp.name; })
            .sort(function(a,b){ return b.createdAt - a.createdAt; })[0];
          var tsets = past && past.sets && past.sets.length
            ? past.sets.map(function(s){ return { reps: +s.reps || 0, weight: +s.weight || 0 }; })
            : [{ reps: 10, weight: 0 }, { reps: 10, weight: 0 }, { reps: 10, weight: 0 }];
          DB.workouts.push({ id: uid(), date: todayStr(), type: tp.name, duration: past ? (+past.duration || 0) : (+tp.duration || 0), note: "", sets: tsets, iconKey: tp.iconKey || "", iconBg: tp.iconBg || "", createdAt: Date.now() });
          save(); render(); toastAfterRecord(wasCkT2, "已按「" + tp.name + "」生成今天的记录，点编辑可改次数和重量");
          return;
        }
        if(action === "template-del"){
          DB.templates = (DB.templates || []).filter(function(x){ return x.id !== id; });
          save(); render(); toast("模板已删除"); return;
        }

        if(action === "meal-add" || action === "meal-add-slot" || action === "quick-meal"){
          var presetMeal = el.getAttribute("data-meal") || "午餐";
          if(action === "quick-meal") ui.mealDate = todayStr();
          var wasCkM = checkinDoneToday();
          formModal("记录一餐", [
            { name:"date", label:"日期", type:"date", value: ui.mealDate, required:true, more:true },
            { name:"meal", label:"餐别", type:"select", options:["早餐","午餐","晚餐","加餐"], value: presetMeal },
            { name:"content", label:"吃了什么 / 打算吃什么", required:true, placeholder:"比如：食堂二楼牛肉面" }
          ], "保存", function(d){
            if(!d.content) return;
            DB.meals.push({ id: uid(), date: d.date || ui.mealDate, meal: d.meal, content: d.content, eaten: (d.date || ui.mealDate) < todayStr(), createdAt: Date.now() });
            ui.mealDate = d.date || ui.mealDate;
            save(); render(); toastAfterRecord(wasCkM, "已记录");
          });
          return;
        }
        if(action === "meal-toggle"){
          var m = DB.meals.filter(function(x){ return x.id === id; })[0];
          if(m){ m.eaten = !m.eaten; save(); render(); }
          return;
        }
        if(action === "meal-del"){ doSoftDelete("meal-del", id); return; }
        if(action === "meal-prev"){ shiftMealDate(-1); return; }
        if(action === "meal-next"){ shiftMealDate(1); return; }
        if(action === "meal-today"){ ui.mealDate = todayStr(); render(); return; }
        if(action === "meal-copy-yesterday"){
          var yd = new Date(); yd.setDate(yd.getDate() - 1);
          var src = mealsFor(dateStr(yd));
          if(!src.length){ toast("昨天没有饮食记录可复制"); return; }
          var have = {};
          mealsFor(todayStr()).forEach(function(m){ have[m.meal] = 1; });
          var added = 0;
          src.forEach(function(m){
            if(have[m.meal]) return;
            DB.meals.push({ id: uid(), date: todayStr(), meal: m.meal, content: m.content, eaten: false, createdAt: Date.now() });
            have[m.meal] = 1; added++;
          });
          ui.mealDate = todayStr();
          save(); render();
          toast(added ? "已把昨天的 " + added + " 餐复制到今天" : "今天这几餐都已经记过了");
          return;
        }

        if(action === "cal-add"){ openCalForm(null); return; }
        if(action === "cal-edit"){ var c0 = findItem("calLogs", id); if(c0) openCalForm(c0); return; }
        if(action === "cal-del"){ doSoftDelete("cal-del", id); return; }
        if(action === "cal-prev"){ shiftCalDate(-1); return; }
        if(action === "cal-next"){ shiftCalDate(1); return; }
        if(action === "cal-today"){ ui.calDate = todayStr(); render(); return; }
        if(action === "cal-view-photo"){ viewCalPhoto(id); return; }
        if(action === "pomo-preset"){ pomoSetPreset(+el.getAttribute("data-i") || 0); return; }
        if(action === "pomo-start"){ pomoStart(); immOpen(); return; }
        if(action === "pomo-immersive"){ immOpen(); return; }
        if(action === "wheel-toggle"){
          if(wheel.spinning) return;
          var wk = el.getAttribute("data-key");
          if(wheel.off[wk]) delete wheel.off[wk]; else wheel.off[wk] = true;
          wheel.resultKey = ""; wheel.resultName = ""; render(); return;
        }
        if(action === "wheel-spin"){ wheelSpin(); return; }
        if(action === "wheel-play"){ wheelPlay(el.getAttribute("data-key")); return; }
        if(action === "heat-cell"){
          heatSel = el.getAttribute("data-date") || "";
          document.querySelectorAll(".heat-cell.sel").forEach(function(c){ c.classList.remove("sel"); });
          el.classList.add("sel");
          var det = document.querySelector('[data-test="heat-detail"]');
          if(det) det.textContent = heatDetailText(heatSel);
          return;
        }
        if(action === "portrait-save"){ portraitSave(); return; }
        if(action === "goal-save"){ goalSave(); return; }
        if(action === "badge-detail"){ badgeSel = el.getAttribute("data-badge") || ""; render(); return; }
        if(action === "pomo-pause"){ pomoPause(); return; }
        if(action === "pomo-reset"){ pomoReset(); return; }
        if(action === "pomo-skip-rest"){
          noiseStop();
          pomoStopLoop(); pomo.phase = "idle"; pomo.running = false; pomo.endAt = 0; pomo.round += 1;
          pomo.totalMs = pomoPreset().focus * 60000; pomo.remainMs = pomo.totalMs; pomoSaveState();
          if(current === "plan") render();
          return;
        }
        if(action === "focus-del"){ doSoftDelete("focus-del", id); return; }
        if(action === "mood-pick" || action === "energy-pick"){
          moodDraftSync();
          var noteEl0 = document.getElementById("moodNote");
          if(noteEl0) moodDraft.note = noteEl0.value;
          if(action === "mood-pick") moodDraft.mood = +el.getAttribute("data-v") || 0;
          else moodDraft.energy = +el.getAttribute("data-v") || 0;
          moodPaint();
          return;
        }
        if(action === "mood-save"){ moodSave(); return; }
        if(action === "mood-del"){
          moodDraft.date = "";
          doSoftDelete("mood-del", id);
          return;
        }


        if(action === "sleep-add"){
          var wasCkS = checkinDoneToday();
          formModal("记录睡眠", [
            { name:"date", label:"日期（起床那天）", type:"date", value: todayStr(), required:true },
            { name:"bedtime", label:"就寝时间", type:"time", value:"23:00" },
            { name:"wakeTime", label:"起床时间", type:"time", value:"07:00" },
            { name:"durationHours", label:"睡眠时长（小时，0.5 一档）", type:"number", min:0, max:24, step:0.5, placeholder:"比如 7.5，不填就按上面时间算" },
            { name:"quality", label:"睡得怎么样", type:"picker", options:["很好","一般","不好"], value:"很好" }
          ], "保存", function(d){
            var mins = null;
            var dh = parseFloat(d.durationHours);
            if(!isNaN(dh)){
              dh = Math.max(0, Math.min(24, Math.round(dh * 2) / 2));
              mins = Math.round(dh * 60);
            } else if(d.bedtime && d.wakeTime){
              mins = sleepMins(d.bedtime, d.wakeTime);
            }
            if(mins === null){ toast("没存上：填一下就寝和起床时间，或者直接填睡眠时长"); return; }
            DB.sleeps = DB.sleeps || [];
            DB.sleeps.push({ id: uid(), date: d.date || todayStr(), bedtime: d.bedtime || "", wakeTime: d.wakeTime || "", durationMin: mins, quality: d.quality || "一般", createdAt: Date.now() });
            save(); render(); toastAfterRecord(wasCkS, "已记录睡眠 " + fmtSleepMins(mins));
          });
          /* 就寝/起床填了就自动算时长填进去；手动改过时长后不再自动覆盖 */
          (function(){
            var bedEl = document.getElementById("mf-bedtime"), wakeEl = document.getElementById("mf-wakeTime"), durEl = document.getElementById("mf-durationHours");
            if(!bedEl || !wakeEl || !durEl) return;
            var touched = false;
            durEl.addEventListener("input", function(){ touched = true; });
            function autoFill(){
              if(touched) return;
              if(!bedEl.value || !wakeEl.value) return;
              var m = sleepMins(bedEl.value, wakeEl.value);
              var h = Math.round(m / 30) / 2;
              durEl.value = String(h);
            }
            bedEl.addEventListener("change", autoFill);
            wakeEl.addEventListener("change", autoFill);
            autoFill();
          })();
          return;
        }
        if(action === "sleep-del"){ doSoftDelete("sleep-del", id); return; }
        if(action === "sleep-analyze"){
          qaSend("分析一下我的睡眠");
          var qc = document.querySelector('[data-test="qa-chat"]');
          if(qc) qc.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if(action === "game-fold"){
          var gst = el.getAttribute("data-st");
          ui.gameFolds[gst] = ui.gameFolds[gst] === false ? true : false;
          render(); return;
        }
        if(action === "game-add"){
          formModal("添加游戏", [
            { name:"iconKey", label:"选个图标（点一下就行）", type:"gameicon" },
            { name:"name", label:"游戏名", required:true, placeholder:"比如：塞尔达传说" },
            { name:"status", label:"状态", type:"select", options:["想玩","在玩","已玩"], value:"想玩" }
          ], "添加", function(d){
            if(!d.name) return;
            var bgEl = document.getElementById("mf-iconBg");
            DB.games.push({ id: uid(), name: d.name, status: d.status, iconKey: d.iconKey || "", iconBg: d.iconKey === "custom" ? (bgEl ? bgEl.value : "") : "", totalMinutes: 0, sessions: [], createdAt: Date.now() });
            save(); render(); toast("已添加");
          });
          ensureIcons().then(paintGameIcons);
          return;
        }
        if(action === "game-log"){
          var g = DB.games.filter(function(x){ return x.id === id; })[0];
          if(!g) return;
          var wasCkG = checkinDoneToday();
          formModal("记一次时长 · " + g.name, [
            { name:"date", label:"日期", type:"date", value: todayStr(), required:true },
            { name:"minutes", label:"这次玩了多少分钟", type:"number", min:1, required:true, placeholder:"60" }
          ], "记下", function(d){
            var mins = +d.minutes;
            if(!(mins > 0)){ toast("时长要大于 0"); return; }
            g.sessions = g.sessions || [];
            g.sessions.push({ date: d.date || todayStr(), minutes: mins });
            g.totalMinutes = (g.totalMinutes || 0) + mins;
            if(g.status === "想玩") g.status = "在玩";
            save(); render(); toastAfterRecord(wasCkG, "已记下 " + mins + " 分钟");
          });
          return;
        }
        if(action === "game-del"){ doSoftDelete("game-del", id); return; }

        if(action === "note-add"){
          formModal("添加学习资料", [
            { name:"title", label:"标题", required:true, placeholder:"比如：高数期末复习提纲" },
            { name:"link", label:"链接（可选）", placeholder:"https://…" },
            { name:"category", label:"分类（科目或主题）", placeholder:"比如：高等数学", list: noteCats() },
            { name:"tags", label:"标签（可选，逗号分开）", placeholder:"期末, 重点" },
            { name:"note", label:"笔记（可选）", type:"textarea", placeholder:"这份资料讲什么、哪部分最有用" }
          ], "添加", function(d){
            if(!d.title) return;
            DB.notes.push({ id: uid(), title: d.title, link: d.link, category: d.category, tags: d.tags, note: d.note, createdAt: Date.now() });
            save(); render(); toast("已添加");
          });
          return;
        }
        if(action === "note-del"){ doSoftDelete("note-del", id); return; }
        if(action === "note-cat"){
          ui.noteCat = el.getAttribute("data-cat");
          var chips = document.querySelectorAll("#noteChips .chip");
          chips.forEach(function(c){ c.classList.toggle("active", c.getAttribute("data-cat") === ui.noteCat); });
          document.getElementById("notesList").innerHTML = notesListHTML();
          return;
        }

        if(action === "info-add"){
          formModal("添加信息", [
            { name:"title", label:"标题", required:true, placeholder:"比如：全国大学生数学建模竞赛报名" },
            { name:"category", label:"类别", type:"select", options:INFO_CATS, value:"竞赛" },
            { name:"deadline", label:"截止日期（可选）", type:"date" },
            { name:"source", label:"来源网站（可选）", placeholder:"比如：竞赛官网" },
            { name:"link", label:"链接（可选）", placeholder:"https://…" },
            { name:"note", label:"备注（可选）", type:"textarea", placeholder:"报名要求、要准备的材料等" }
          ], "添加", function(d){
            if(!d.title) return;
            DB.infos.push({ id: uid(), title: d.title, category: d.category, deadline: d.deadline, source: d.source, link: d.link, note: d.note, status:"未看", createdAt: Date.now() });
            save(); render(); toast("已添加");
          });
          return;
        }
        if(action === "video-add-custom"){
          formModal("添加自定义视频", [
            { name:"title", label:"视频标题", required:true, placeholder:"比如：考研英语长难句精讲" },
            { name:"bv", label:"B 站链接或 BV 号", required:true, placeholder:"比如：BV1wQ1ezvEkv 或 https://www.bilibili.com/video/BV1wQ1ezvEkv" }
          ], "添加", function(d){
            if(!d.title) return;
            var m = String(d.bv || "").match(/(BV[0-9A-Za-z]{10})/);
            if(!m){ toast("没找到 BV 号，粘贴 B 站视频链接或 BV 号再试"); return; }
            var bv = m[1];
            DB.infos.push({ id: uid(), video:true, bvid: bv, title: d.title, category:"我的收藏", deadline:"", source:"自己添加 · B站", link:"https://www.bilibili.com/video/" + bv, note:"", pubdate:"", dur:"", plays:"", desc:"", cover:"", status:"未看", createdAt: Date.now() });
            save(); render(); toast("已添加，去视频库「我的收藏」里就能看到");
          });
          return;
        }
        if(action === "info-del"){ doSoftDelete("info-del", id); return; }
        if(action === "info-status"){
          var inf = DB.infos.filter(function(x){ return x.id === id; })[0];
          if(inf){ inf.status = el.getAttribute("data-status"); save(); render(); }
          return;
        }
        if(action === "info-play"){ openInfoVideo(id); return; }
        if(action === "info-to-todo"){
          var inf2 = findItem("infos", id);
          if(inf2){
            DB.todos.push({ id: uid(), title: inf2.title, period: currentPeriod(), priority: "普通", date: todayStr(), done: false, createdAt: Date.now() });
            save(); toast("已加到今日计划，去「今日计划」里就能看到");
          }
          return;
        }
        if(action === "info-cat"){
          ui.infoCat = el.getAttribute("data-cat"); render(); return;
        }
        if(action === "cal-nav"){
          var cb = ui.planMonth ? parseD(ui.planMonth) : new Date();
          cb.setDate(1); cb.setMonth(cb.getMonth() + (+el.getAttribute("data-d") || 0));
          ui.planMonth = dateStr(cb); render(); return;
        }
        if(action === "cal-day"){
          ui.planSel = el.getAttribute("data-date");
          var cd = parseD(ui.planSel); ui.planMonth = cd.getFullYear() + "-" + pad(cd.getMonth()+1) + "-01";
          render(); return;
        }
        /* M 打卡日历：上下月、点某天筛选当天记录、清除筛选 */
        if(action === "fit-cal-nav"){
          var fb = ui.fitMonth ? parseD(ui.fitMonth) : new Date();
          fb.setDate(1); fb.setMonth(fb.getMonth() + (+el.getAttribute("data-d") || 0));
          ui.fitMonth = dateStr(fb); render(); return;
        }
        if(action === "fit-cal-day"){
          ui.fitSel = el.getAttribute("data-date");
          var fd = parseD(ui.fitSel); ui.fitMonth = fd.getFullYear() + "-" + pad(fd.getMonth()+1) + "-01";
          render(); return;
        }
        if(action === "fit-cal-all"){ ui.fitSel = null; render(); return; }
        if(action === "qa-emoji-toggle"){
          ui.qaEmojiOpen = !ui.qaEmojiOpen; render();
          var qiEm = document.getElementById("qa-chat-input");
          if(qiEm){ qiEm.scrollIntoView({ block:"center" }); qiEm.focus(); }
          return;
        }
        if(action === "qa-emoji"){
          qaSendSticker(el.getAttribute("data-e") || "");
          return;
        }
        if(action === "qa-send"){
          var qinp = document.getElementById("qa-chat-input");
          qaSend(qinp ? qinp.value : ui.qaInput); return;
        }
        if(action === "qa-chip" || action === "qa-follow"){
          qaSend(el.getAttribute("data-q")); return;
        }
        if(action === "qa-clear"){
          DB.qaChat = []; save(); render(); toast("对话已清空"); return;
        }
        if(action === "qa-avatar-toggle"){
          ui.qaAvatarOpen = !ui.qaAvatarOpen; render(); return;
        }
        if(action === "qa-avatar-pick"){
          DB.qaAvatar = parseInt(el.getAttribute("data-i"), 10) || 0;
          ui.qaAvatarOpen = false; save(); render(); return;
        }
        if(action === "qa-hero-greet"){
          if(ui.qaHeroGreet == null){
            ui.qaHeroGreet = (ui.qaHeroGreetIdx || 0);
            ui.qaHeroGreetIdx = (ui.qaHeroGreet + 1) % QA_HERO_GREETS.length;
          } else { ui.qaHeroGreet = null; }
          render();
          if(ui.qaHeroGreet != null){
            var tk = (ui.qaHeroTimer = (ui.qaHeroTimer || 0) + 1);
            setTimeout(function(){
              if(tk === ui.qaHeroTimer && ui.qaHeroGreet != null){ ui.qaHeroGreet = null; if(current === "health") render(); }
            }, 4500);
          }
          return;
        }
        if(action === "qa-hero-chat"){
          ui.qaHeroGreet = null; render();
          var card = document.querySelector('[data-test="qa-chat"]');
          if(card) card.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if(action === "qa-expand"){
          if(!ui.qaExpanded) ui.qaExpanded = {};
          var ets = +el.getAttribute("data-ts");
          ui.qaExpanded[ets] = !ui.qaExpanded[ets];
          render(); return;
        }
        if(action === "news-toggle"){
          ui.newsOpen = !ui.newsOpen; render(); return;
        }
        if(action === "news-open"){
          openNewsItem(el.getAttribute("data-id")); return;
        }
        if(action === "fold-toggle"){
          var fid = el.getAttribute("data-fold");
          ui.folds[fid] = !ui.folds[fid];
          render(); return;
        }
        if(action === "info-group-toggle"){
          var gkey = el.getAttribute("data-gkey");
          ui.infoOpen[gkey] = !(el.getAttribute("aria-expanded") === "true");
          refreshInfosList(); return;
        }
        if(action === "info-page"){
          var pkey = el.getAttribute("data-gkey");
          ui.infoPages[pkey] = Math.max(1, parseInt(el.getAttribute("data-page"), 10) || 1);
          refreshInfosList();
          var grp = document.getElementById("infogroup-" + pkey);
          if(grp) grp.scrollIntoView();
          return;
        }
        if(action === "info-enter-videos"){
          var vCats = {};
          DB.infos.forEach(function(i){ if(!i.deleted_at && i.bvid) vCats[i.category] = true; });
          Object.keys(vCats).forEach(function(c){ ui.infoOpen["v-" + c] = true; });
          refreshInfosList();
          var vt = document.getElementById("videoLib");
          if(vt) vt.scrollIntoView();
          return;
        }
        if(action === "style-set"){
          setStyle(el.getAttribute("data-style-val"));
          return;
        }
        if(action === "info-expand"){
          ui.expanded[id] = !ui.expanded[id];
          refreshInfosList(); return;
        }
        if(action === "info-refresh"){
          /* E18/E31/E35 + L：先给即时反馈——按钮立刻变「检查中…」并禁用防重复点，再拉数据；拉不到用内置种子并提示结果 */
          if(ui.infoChecking) return;
          el.disabled = true;
          el.textContent = "检查中…";
          var rr = document.getElementById("refreshResult");
          if(rr) rr.textContent = "检查中…";
          var il = document.getElementById("infosList");
          if(il) il.innerHTML = skeletonHTML();
          ui.infoChecking = true;
          fetchRemoteData().then(function(n){
            ui.infoChecking = false;
            ui.updateMsg = n > 0 ? "已更新 " + n + " 条" : "已是最新";
            ensureSeeds().then(function(){ seedInfosIfNeeded(); seedResourcesIfNeeded(); save(); render(); });
            var rr2 = document.getElementById("refreshResult");
            if(rr2) rr2.textContent = ui.updateMsg;
          });
          return;
        }
        if(action === "info-check-update"){
          modalBox.innerHTML = '<div class="mhead"><h3>检查更新</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
            '<p>当前数据版本：<b>' + dataVersion() + '</b>，共 36 条竞赛 / 考研 / 保研信息 + 183 条 B 站视频（取景框看世界 153 条＋依问三不知 30 条）+ 154 条学习资料，每条都标了更新日期。</p>' +
            '<p>联网时 App 打开会自动拉同目录的更新数据文件，拉不到就用内置数据；顶部「刷新」按钮可以手动再检查一次。个人数据（待办、健身、饮食、游戏、备忘）只存本机浏览器，不上传。</p>' +
            '<div class="mfoot"><button type="button" class="btn ghost" id="mcancel">关闭</button>' +
            '<button type="button" class="btn" id="mrefresh">刷新页面</button></div>';
          overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
          document.getElementById("mcancel").addEventListener("click", closeModal);
          document.getElementById("mclose").addEventListener("click", closeModal);
          document.getElementById("mrefresh").addEventListener("click", function(){ location.reload(); });
          return;
        }
        if(action === "info-restore-seeds"){
          DB.settings = DB.settings || {};
          DB.settings.seedInfoDismissed = [];
          DB.infos.forEach(function(i){ if(i.seed) delete i.deleted_at; });
          ensureSeeds().then(function(){ seedInfosIfNeeded(); seedResourcesIfNeeded();
          ui.infoCat = "全部"; ui.infoQ = ""; ui.infoOpen = {}; ui.infoPages = {};
          save(); render(); toast("内置信息已全部恢复（竞赛 / 考研 / 保研 + 两位 UP 主视频）"); });
          return;
        }

        if(action === "res-add"){
          formModal("添加学习资料", [
            { name:"title", label:"标题", required:true, placeholder:"比如：考研英语真题 2010–2025" },
            { name:"category", label:"类别", type:"select", options:RES_CATS, value:"考研真题" },
            { name:"source", label:"来源（可选）", placeholder:"比如：研招网 / 学长分享" },
            { name:"link", label:"链接（可选）", placeholder:"https://…" },
            { name:"note", label:"备注（可选）", type:"textarea", placeholder:"包含哪些内容、怎么用" }
          ], "添加", function(d){
            if(!d.title) return;
            DB.resources.push({ id: uid(), title: d.title, category: d.category, source: d.source, link: d.link, note: d.note, createdAt: Date.now() });
            save(); render(); toast("已添加");
          });
          return;
        }
        if(action === "res-restore-seeds"){
          DB.settings = DB.settings || {};
          DB.settings.seedResDismissed = [];
          DB.resources.forEach(function(r){ if(r.seed) delete r.deleted_at; });
          ensureSeeds().then(function(){ seedResourcesIfNeeded();
          save(); render(); toast("内置学习资料已全部恢复（154 条）"); });
          return;
        }
        if(action === "res-del"){ doSoftDelete("res-del", id); return; }
        if(action === "res-group-toggle"){
          var rkey = el.getAttribute("data-gkey");
          ui.resOpen[rkey] = !(el.getAttribute("aria-expanded") === "true");
          document.getElementById("resList").innerHTML = resListHTML();
          return;
        }
        if(action === "photo-add"){ openPhotoForm(); return; }
        if(action === "photo-cat"){ ui.photoCat = el.getAttribute("data-cat"); ui.photoAll = false; render(); return; }
        if(action === "photo-more"){ ui.photoAll = !ui.photoAll; render(); return; }
        if(action === "photo-view"){ viewPhoto(id); return; }
        if(action === "res-group-more"){
          ui.resMore = ui.resMore || {};
          var mk = el.getAttribute("data-gkey");
          ui.resMore[mk] = !ui.resMore[mk];
          document.getElementById("resList").innerHTML = resListHTML();
          return;
        }
        if(action === "res-flat-more"){
          ui.resMore = ui.resMore || {};
          ui.resMore.flat = !ui.resMore.flat;
          document.getElementById("resList").innerHTML = resListHTML();
          return;
        }
        if(action === "res-cat"){
          ui.resCat = el.getAttribute("data-cat"); refreshResList(); window.scrollTo(0, 0); return;
        }

        if(action === "trash-restore"){
          var ti = findItem(el.getAttribute("data-key"), id);
          if(ti){
            delete ti.deleted_at;
            if(el.getAttribute("data-key") === "infos" && ti.seed && DB.settings && Array.isArray(DB.settings.seedInfoDismissed)){
              DB.settings.seedInfoDismissed = DB.settings.seedInfoDismissed.filter(function(x){ return x !== id; });
            }
            save(); render(); toast("已恢复");
          }
          return;
        }
        if(action === "trash-perm"){
          var pkey = el.getAttribute("data-key");
          confirmModal("永久删除", "这条记录会被彻底删掉，没法再恢复。确定吗？", "永久删除", true, function(){
            var pit = findItem(pkey, id);
            if(pkey === "resources" && pit && pit.seed){
              DB.settings = DB.settings || {};
              var disr = Array.isArray(DB.settings.seedResDismissed) ? DB.settings.seedResDismissed : [];
              if(disr.indexOf(id) < 0) disr.push(id);
              DB.settings.seedResDismissed = disr;
            }
            if(pkey === "infos" && pit && pit.seed){
              DB.settings = DB.settings || {};
              var dis = Array.isArray(DB.settings.seedInfoDismissed) ? DB.settings.seedInfoDismissed : [];
              if(dis.indexOf(id) < 0) dis.push(id);
              DB.settings.seedInfoDismissed = dis;
            }
            DB[pkey] = DB[pkey].filter(function(x){ return x.id !== id; });
            save(); render(); toast("已永久删除");
          });
          return;
        }
        if(action === "snap-keep"){
          var sk = SNAPS.filter(function(x){ return x.id === id; })[0];
          if(sk){ sk.keep = !sk.keep; saveSnaps(); render(); toast(sk.keep ? "已标为长期保留" : "已取消长期保留"); }
          return;
        }
        if(action === "snap-del"){
          SNAPS = SNAPS.filter(function(x){ return x.id !== id; });
          saveSnaps(); render(); toast("快照已删除"); return;
        }
        if(action === "snap-restore"){
          var sr = SNAPS.filter(function(x){ return x.id === id; })[0];
          if(!sr) return;
          confirmModal("恢复这份快照？", "数据会回到 " + fmtTime(sr.at) + " 保存时的样子。恢复前会先把当前数据另存一份「恢复前安全备份」，不会丢。", "恢复", false, function(){
            makeSnapshot("恢复前安全备份");
            DB = normalizeData(JSON.parse(JSON.stringify(sr.data)));
            seedInfosIfNeeded(); seedResourcesIfNeeded();
            document.documentElement.setAttribute("data-theme", (DB.settings && DB.settings.theme) || "sky");
            applyAppearance();
            save(); render(); toast("已恢复到这份快照");
          });
          return;
        }

        if(action === "export"){ exportBackup(); return; }
        if(action === "hard-refresh"){ hardRefresh(); return; }
        if(action === "import"){ importInput.click(); return; }
        if(action === "theme"){
          DB.settings = DB.settings || {};
          DB.settings.theme = el.getAttribute("data-theme");
          document.documentElement.setAttribute("data-theme", DB.settings.theme);
          save(); render(); toast("已换色调"); return;
        }
        if(action === "clear"){
          confirmModal("清空全部数据", "7 个模块的数据会被一次清光，而且没法撤销。建议先导出一份备份。确定要清空吗？", "继续", true, function(){
            confirmModal("再确认一次", "这是最后一次确认：点下面按钮后，全部数据立刻清空。", "确认清空全部", true, function(){ doClear(); });
          });
          return;
        }
      });

      content.addEventListener("change", function(e){
        var el = e.target.closest("[data-change]");
        if(!el) return;
        if(el.getAttribute("data-change") === "game-status"){
          var g = DB.games.filter(function(x){ return x.id === el.getAttribute("data-id"); })[0];
          if(g){ g.status = el.value; save(); render(); toast("状态已改为「" + el.value + "」"); }
        }
        if(el.getAttribute("data-change") === "pomo-task"){
          pomo.taskId = el.value || "";
          var pt = DB.todos.filter(function(x){ return x.id === pomo.taskId; })[0];
          pomo.taskTitle = pt ? pt.title : "";
          pomoSaveState();
          pomoPaint();
        }
      });

      /* ================= 按压涟漪 ================= */
      document.addEventListener("pointerdown", function(e){
        if(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        var el = e.target.closest(".btn, .sum-card, .quick-btn, .attn-row, .chip, .sq-card, .nav button, .tabbar button, .hub-tabs button");
        if(!el || el.disabled) return;
        var rect = el.getBoundingClientRect();
        if(!rect.width) return;
        var size = Math.max(rect.width, rect.height) * 2.1;
        var s = document.createElement("span");
        s.className = "ripple";
        s.style.width = s.style.height = size + "px";
        s.style.left = (e.clientX - rect.left - size / 2) + "px";
        s.style.top = (e.clientY - rect.top - size / 2) + "px";
        el.appendChild(s);
        setTimeout(function(){ s.remove(); }, 600);
      });

      /* ================= 左滑删除（手机） ================= */
      var swipeStart = null;
      content.addEventListener("touchstart", function(e){
        var el = e.target.closest("[data-swipe]");
        if(!el || e.touches.length !== 1){ swipeStart = null; return; }
        swipeStart = { el: el, x: e.touches[0].clientX, y: e.touches[0].clientY };
      }, { passive: true });
      content.addEventListener("touchend", function(e){
        if(!swipeStart) return;
        var t = e.changedTouches[0];
        var dx = t.clientX - swipeStart.x, dy = t.clientY - swipeStart.y;
        var el = swipeStart.el;
        swipeStart = null;
        if(!window.__gameDragMoved && dx < -70 && Math.abs(dy) < 45) doSoftDelete(el.getAttribute("data-swipe"), el.getAttribute("data-sid"));
      });

      /* ================= 游戏拖拽（2026-12-05）：可选区 / 卡片图标 → 想玩 / 在玩 / 已玩 =================
         不用 HTML5 原生拖拽（手机触屏上不好使），用 pointer 事件实现：
         按住图标拖动 → 浮层图标跟手走 → 经过目标区时该区高亮 → 松手落入该区改状态。
         拖完要压住两件事：左滑删除（touchend 里看 window.__gameDragMoved）和松手后的那次 click
         （document 捕获阶段看 window.__gameDragClickBlock）。点选、弹窗、记时长都不动。 */
      var gameDrag = null;
      function gameDragFindGame(src){
        if(src.id){
          var g = DB.games.filter(function(x){ return x.id === src.id && !x.deleted_at; })[0];
          if(g) return g;
        }
        if(src.key){
          return DB.games.filter(function(x){ return !x.deleted_at && (x.iconKey === src.key || (gamePresetByName(x.name) && gamePresetByName(x.name).key === src.key)); })[0] || null;
        }
        return null;
      }
      function gameDragDrop(src, zone){
        var ex = gameDragFindGame(src);
        if(ex){
          if(ex.status === zone){ toast("「" + ex.name + "」已经在「" + zone + "」了"); return; }
          ex.status = zone;
          ui.gameFolds[zone] = true;
          save(); render(); toast("已把「" + ex.name + "」移到「" + zone + "」");
          return;
        }
        DB.games.push({ id: uid(), name: src.name, status: zone, iconKey: src.key || "", iconBg: "", totalMinutes: 0, sessions: [], createdAt: Date.now() });
        ui.gameFolds[zone] = true;
        save(); render(); toast("已把「" + src.name + "」加到「" + zone + "」");
      }
      function gameDragZoneAt(x, y){
        var el = document.elementFromPoint(x, y);
        if(!el || !el.closest) return null;
        var b = el.closest("[data-dropbar]");
        if(b) return b.getAttribute("data-dropbar");
        var z = el.closest("[data-dropzone]");
        return z ? z.getAttribute("data-dropzone") : null;
      }
      /* 游戏拖拽 v14：自动滚动——滚动容器是 window（#content 无 overflow，body 正常流）。
         手指靠近视口上沿 90px / 下沿 120px 内开始滚，越靠近滚越快（480~1440px/秒）；
         rAF 循环让手指停住不动也继续滚，直到松手或手指离开边缘区。
         滚速按时间差换算、与帧率无关：60Hz 与 120Hz 屏上速度一样，帧率抖动也不影响。 */
      var gameDragScroll = { raf: 0, speed: 0, last: 0 };
      function gameDragScrollStep(now){
        gameDragScroll.raf = 0;
        if(!gameDrag) return;
        var dt = gameDragScroll.last ? Math.min((now - gameDragScroll.last) / 1000, 0.05) : 0.016;
        gameDragScroll.last = now;
        if(gameDragScroll.speed) window.scrollBy(0, gameDragScroll.speed * dt);
        gameDragScroll.raf = requestAnimationFrame(gameDragScrollStep);
      }
      function gameDragScrollUpdate(y){
        var vh = window.innerHeight || 844, speed = 0;
        if(y < 90) speed = -(480 + (90 - y) / 90 * 960);
        else if(y > vh - 120) speed = 480 + (y - (vh - 120)) / 120 * 960;
        gameDragScroll.speed = speed;
        if(speed && !gameDragScroll.raf){ gameDragScroll.last = 0; gameDragScroll.raf = requestAnimationFrame(gameDragScrollStep); }
        if(!speed && gameDragScroll.raf){ cancelAnimationFrame(gameDragScroll.raf); gameDragScroll.raf = 0; }
      }
      function gameDragScrollStop(){
        gameDragScroll.speed = 0;
        if(gameDragScroll.raf){ cancelAnimationFrame(gameDragScroll.raf); gameDragScroll.raf = 0; }
      }
      function gameDragCleanup(){
        if(gameDrag && gameDrag.ghost) gameDrag.ghost.remove();
        document.querySelectorAll(".game-grid section.drop-on").forEach(function(s){ s.classList.remove("drop-on"); });
        document.querySelectorAll("#gameDropbar [data-dropbar]").forEach(function(b){ b.classList.remove("drop-on-bar"); });
        var bar = document.getElementById("gameDropbar");
        if(bar) bar.setAttribute("aria-hidden", "true");
        gameDragScrollStop();
        document.body.classList.remove("dragging-game");
        gameDrag = null;
      }
      content.addEventListener("pointerdown", function(e){
        if(e.button != null && e.button !== 0) return;
        var handle = (e.target && e.target.closest) ? e.target.closest("[data-drag]") : null;
        if(!handle || !content.contains(handle)) return;
        gameDrag = { handle: handle, src: { kind: handle.getAttribute("data-drag"), key: handle.getAttribute("data-key") || "", id: handle.getAttribute("data-id") || "", name: handle.getAttribute("data-name") || "" }, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, ghost: null, overZone: null };
      });
      document.addEventListener("pointermove", function(e){
        if(!gameDrag || e.pointerId !== gameDrag.pointerId) return;
        var dx = e.clientX - gameDrag.startX, dy = e.clientY - gameDrag.startY;
        if(!gameDrag.moved){
          if(Math.abs(dx) + Math.abs(dy) < 10) return;
          gameDrag.moved = true;
          window.__gameDragMoved = true;
          document.body.classList.add("dragging-game");
          var bar0 = document.getElementById("gameDropbar");
          if(bar0) bar0.setAttribute("aria-hidden", "false");
          var gh = document.createElement("div");
          gh.className = "drag-ghost";
          var iconNode = gameDrag.handle.querySelector(".gi-box, .gic");
          var box = document.createElement("div");
          box.className = "gi-box";
          if(iconNode){
            var im = iconNode.tagName === "IMG" ? iconNode : iconNode.querySelector("img");
            if(im){ var c = document.createElement("img"); c.src = im.src; c.alt = ""; box.appendChild(c); }
            else { box.textContent = (iconNode.textContent || "").trim(); box.style.background = getComputedStyle(iconNode).backgroundColor; }
          }
          gh.appendChild(box);
          var nm = document.createElement("span");
          nm.className = "drag-ghost-name";
          nm.textContent = gameDrag.src.name;
          gh.appendChild(nm);
          document.body.appendChild(gh);
          gameDrag.ghost = gh;
        }
        if(gameDrag.ghost){
          gameDrag.ghost.style.left = e.clientX + "px";
          gameDrag.ghost.style.top = e.clientY + "px";
        }
        var zone = gameDragZoneAt(e.clientX, e.clientY);
        /* 悬在悬浮投放条上时不滚动：投放条贴着视口底部，本就在自动滚动触发区内，
           滚了反而让手指够不着条上的目标；条是 fixed 的，页面滚不滚都不影响落条。 */
        var _overBar = (function(){ var el = document.elementFromPoint(e.clientX, e.clientY); return !!(el && el.closest && el.closest("[data-dropbar]")); })();
        gameDragScrollUpdate(_overBar ? (window.innerHeight / 2) : e.clientY);
        if(zone !== gameDrag.overZone){
          gameDrag.overZone = zone;
          document.querySelectorAll(".game-grid section").forEach(function(s){
            s.classList.toggle("drop-on", s.getAttribute("data-dropzone") === zone);
          });
          document.querySelectorAll("#gameDropbar [data-dropbar]").forEach(function(b){
            b.classList.toggle("drop-on-bar", b.getAttribute("data-dropbar") === zone);
          });
        }
        if(e.cancelable) e.preventDefault();
      });
      document.addEventListener("pointerup", function(e){
        if(!gameDrag || e.pointerId !== gameDrag.pointerId) return;
        var wasMoved = gameDrag.moved, src = gameDrag.src, zone = gameDrag.overZone;
        gameDragCleanup();
        if(wasMoved){
          window.__gameDragClickBlock = true;
          setTimeout(function(){ window.__gameDragClickBlock = false; }, 250);
          setTimeout(function(){ window.__gameDragMoved = false; }, 200);
          if(zone) gameDragDrop(src, zone);
        }
      });
      document.addEventListener("pointercancel", function(e){
        if(!gameDrag || e.pointerId !== gameDrag.pointerId) return;
        gameDragCleanup();
        setTimeout(function(){ window.__gameDragMoved = false; }, 200);
      });
      document.addEventListener("pointerdown", function(){
        if(noise.playing && noise.ctx && noise.ctx.state === "suspended") noise.ctx.resume();
      }, true);
      document.addEventListener("input", function(e){
        if(e.target && e.target.id === "noiseVol") noiseSetVol(e.target.value);
      });
      document.addEventListener("click", function(e){
        if(window.__gameDragClickBlock){ e.stopPropagation(); e.preventDefault(); }
      }, true);
      /* ================= 游戏点选兜底（2026-12-05 v14）：点一下可选区图标，弹框选区加入，完全不用拖 ================= */
      function gamePickShow(src){
        var ex = gameDragFindGame(src);
        var cur = ex ? ex.status : "";
        modalBox.innerHTML = '<div class="mhead"><h3>把「' + esc(src.name) + '」加到…</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
          (cur ? '<p>现在在「' + esc(cur) + '」。点一下就挪过去。</p>' : '<p>点一下就加进去，不用拖。</p>') +
          '<div class="game-pick-list">' + ["想玩","在玩","已玩"].map(function(z){
            return '<button type="button" class="btn' + (cur === z ? " ghost" : "") + '" data-pick="' + z + '">' + (cur === z ? "✓ " : "") + "加入" + z + "</button>";
          }).join("") + '</div><div class="mfoot"><button type="button" class="btn ghost" id="mcancel">再想想</button></div>';
        overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
        document.getElementById("mclose").addEventListener("click", closeModal);
        document.getElementById("mcancel").addEventListener("click", closeModal);
        modalBox.querySelectorAll("[data-pick]").forEach(function(b){
          b.addEventListener("click", function(){ var z = b.getAttribute("data-pick"); closeModal(); gameDragDrop(src, z); });
        });
      }
      content.addEventListener("click", function(e){
        if(window.__gameDragClickBlock || window.__gameDragMoved) return;
        var tile = (e.target && e.target.closest) ? e.target.closest(".game-pool-item") : null;
        if(!tile || !content.contains(tile)) return;
        gamePickShow({ kind: "pool", key: tile.getAttribute("data-key") || "", id: tile.getAttribute("data-id") || "", name: tile.getAttribute("data-name") || "" });
      });

      /* ================= 信息平台种子数据（助手搜集，2026-12-04 核实） =================
         规则：36 条文字信息（seed-info-序号）+ 183 条 B 站视频（取景框看世界 153 条＋依问三不知 30 条，seed-video-序号）
         都是内置参考内容，按固定 id 管理，共用同一套自动补齐 / 永久删除不复活机制。
         每次打开、清空数据、导入备份、恢复快照后都会自动补齐缺失的内置条目，
         不再用一次性标记拦截——旧逻辑只要标记被写上、数据却被清空/导入/恢复弄丢，
         内容就永远回不来，这正是「竞赛信息平台内容丢失」的原因。
         用户自己添加的条目永远不动；用户明确永久删除的内置条目会记入
         settings.seedInfoDismissed，不自动复活，信息页有「恢复内置信息」可一键找回。
         所有条目截止时间一律留空，时间只写在简介里并注明以官网通知为准。 */
      /* SEED_INFOS 已拆到 seeds.js（懒加载） */
      /* 「取景框看世界」视频种子（B站 UID 40427625，2026-12-03 逐条核实为本人投稿，共 151 条；2026-12-11 追加 1 条（BV1yPCJzWEcv，view 接口核对作者），共 152 条；2026-12-12 该条被 UP 主设为仅自见，已移除，共 151 条；2026-12-15 追加 1 条（BV1ZRCQzBEsw，搜索接口核对作者 mid），共 152 条；2026-12-24 追加 1 条（BV1K6UDzfEc7，搜索接口核对作者 mid），共 153 条；
         c=分类 t=标题 bv=BV号 d=发布日期 dur=时长 p=播放量 desc=简介（截前120字，空=UP主未填） cover=封面图地址。
         前 45 条保持旧版顺序不变（老用户已有条目不错位），其余 106 条按搜集文件顺序追加在后。） */
      /* 「依问三不知」视频种子（B站 mid 286115614，2026-12-11 空间接口逐条核对作者，共 29 条，2026-12-14 追加 1 条（BV1UFCyzAELS，view 接口核对作者），共 30 条；与取景框 153 条放一起、按分类分组；种子条目带 src 字段，合并时来源写“依问三不知 · B站”。） */
      /* SEED_VIDEOS 已拆到 seeds.js（懒加载） */
      /* 数据版本：种子内容（36 条文字信息 + 183 条视频）的发布日期，随每日重新发布一起更新 */
      /* 学习资料平台种子：154 条资料（考研真题 21 / 考研电子书 1 / 四六级真题 32 / 英语学习 4 / 名校期中期末试卷 22 / 专业试卷 48 / 大学资料 2 / 考证备考 6 / PPT模板 4 / 竞赛活动 3 / 求职就业 2 / 中学高考 3 / 纪录片 1 / 效率工具 5；PDF 直链 110、网页版 6、仓库/目录入口 3、网站 5、Word 直链 4、网盘 26），2026-12-04 逐条核实；夸克 26 条 2026-12-06 真机浏览器逐条验活 */
      /* SEED_RESOURCES 已拆到 seeds.js（懒加载） */
      /* 数据版本 已拆到 seeds.js（懒加载） */

      /* ---- 种子懒加载（seeds.js 只有 data.json 拉不到且本地库缺种子时才加载） ---- */
      var SEED_EXPECTED = { infos: 36, videos: 183, resources: 154 }; /* 内置种子条数；种子增减时同步改 */
      function seedsNeeded(){
        var cI = 0, cV = 0, cR = 0, cN = 0;
        (DB.infos || []).forEach(function(i){
          if(i.seed && !i.deleted_at){
            if(i.id.indexOf("seed-info-") === 0) cI++;
            else if(i.id.indexOf("seed-video-") === 0) cV++;
          }
        });
        (DB.resources || []).forEach(function(r){ if(r.seed && !r.deleted_at) cR++; });
        (DB.news || []).forEach(function(n){ if(n.id && n.id.indexOf("news-") === 0) cN++; });
        return cI < SEED_EXPECTED.infos || cV < SEED_EXPECTED.videos || cR < SEED_EXPECTED.resources || cN < 6; /* v25：种子快讯 6 条 */
      }
      var __seedsPromise = null;
      function ensureSeeds(){
        if(typeof SEED_INFOS !== "undefined" && typeof SEED_VIDEOS !== "undefined" && typeof SEED_RESOURCES !== "undefined") return Promise.resolve(true);
        if(!seedsNeeded()) return Promise.resolve(false);
        if(__seedsPromise) return __seedsPromise;
        __seedsPromise = new Promise(function(res){
          var sc = document.createElement("script"); sc.src = "seeds.js";
          sc.onload = function(){ res(true); }; sc.onerror = function(){ res(false); };
          document.head.appendChild(sc);
        });
        return __seedsPromise;
      }
      function seedResourcesIfNeeded(){
        if(typeof SEED_RESOURCES === "undefined") return 0;
        DB.settings = DB.settings || { theme: "sky", hideGuide: false, lastBackupAt: 0 };
        if(!Array.isArray(DB.resources)) DB.resources = [];
        var dismissed = Array.isArray(DB.settings.seedResDismissed) ? DB.settings.seedResDismissed : [];
        var existing = {};
        DB.resources.forEach(function(r){ existing[r.id] = true; });
        var base = 1796227200000, added = 0;
        SEED_RESOURCES.forEach(function(s, idx){
          var id = "seed-res-" + (idx + 1);
          if(existing[id] || dismissed.indexOf(id) >= 0) return;
          DB.resources.push({ id: id, seed: true, title: s.title, category: s.category, source: s.source, link: s.link, fmt: s.fmt, note: s.note, createdAt: base - 200000 - idx * 1000 });
          added++;
        });
        return added;
      }
      function seedInfosIfNeeded(){
        if(typeof SEED_INFOS === "undefined" || typeof SEED_VIDEOS === "undefined" || typeof DATA_VERSION === "undefined") return 0;
        DB.settings = DB.settings || { theme: "sky", hideGuide: false, lastBackupAt: 0 };
        DB.settings.dataVersion = dataVersion();
        if(!Array.isArray(DB.infos)) DB.infos = [];
        var dismissed = Array.isArray(DB.settings.seedInfoDismissed) ? DB.settings.seedInfoDismissed : [];
        var existing = {};
        DB.infos.forEach(function(i){ existing[i.id] = true; });
        var base = 1796227200000;
        var added = 0;
        SEED_INFOS.forEach(function(s, idx){
          var id = "seed-info-" + (idx + 1);
          if(existing[id] || dismissed.indexOf(id) >= 0) return;
          DB.infos.push({
            id: id, seed: true,
            title: s.title, category: s.category, deadline: s.deadline || "",
            source: "助手搜集 · " + s.source, link: s.link, note: s.note,
            status: "未看", createdAt: base - idx * 1000, updated: dataVersion()
          });
          added++;
        });
        var existingBv = {};
        DB.infos.forEach(function(i){ if(i.bvid) existingBv[i.bvid] = true; });
        SEED_VIDEOS.forEach(function(s, idx){
          var id = "seed-video-" + (idx + 1);
          if(existing[id] || existingBv[s.bv] || dismissed.indexOf(id) >= 0) return;
          DB.infos.push({
            id: id, seed: true, video: true, bvid: s.bv,
            title: s.t, category: s.c, deadline: "",
            source: (s.src ? s.src + " · B站" : "取景框看世界 · B站"),
            link: "https://www.bilibili.com/video/" + s.bv,
            note: "", pubdate: s.d, dur: s.dur, plays: s.p,
            desc: s.desc, cover: s.cover,
            status: "未看", createdAt: base - 100000 - idx * 1000, updated: dataVersion()
          });
          added++;
        });
        /* v50 老用户种子资讯对齐 deadline（蓝桥杯截止倒计时，离线也生效） */
        var dlByTitle = {};
        SEED_INFOS.forEach(function(s){ if(s.deadline) dlByTitle[s.title] = s.deadline; });
        DB.infos.forEach(function(i){ if(i.seed && !i.video && dlByTitle[i.title]) i.deadline = dlByTitle[i.title]; });
        /* 老用户已有的种子条目：按 BV 号对齐新版字段（补封面、简介、更新日期），不动状态和删除标记 */
        var byBv = {};
        SEED_VIDEOS.forEach(function(s){ byBv[s.bv] = s; });
        DB.infos.forEach(function(i){
          if(!i.seed) return;
          if(i.video && i.bvid && byBv[i.bvid]){
            var s = byBv[i.bvid];
            i.title = s.t; i.category = s.c; i.pubdate = s.d; i.dur = s.dur; i.plays = s.p;
            i.desc = s.desc; i.cover = s.cover;
          }
          if(!i.updated) i.updated = dataVersion();
        });
        DB.settings.infoSeeded = true;
        save();
        return added;
      }
      function seedNewsIfNeeded(){
        if(typeof SEED_NEWS === "undefined") return 0;
        if(!Array.isArray(DB.news)) DB.news = [];
        var existing = {};
        DB.news.forEach(function(n){ existing[n.id] = true; });
        var added = 0;
        SEED_NEWS.forEach(function(s){
          if(existing[s.id]) return;
          var nn = { id: s.id, date: s.date, title: s.title, source: s.source, summary: s.summary };
          if(s.video) nn.video = s.video;
          DB.news.push(nn);
          added++;
        });
        return added;
      }
      function missingSeedCount(){
        if(typeof SEED_INFOS === "undefined" || typeof SEED_VIDEOS === "undefined") return 0;
        var live = {};
        var liveBv = {};
        (DB.infos || []).forEach(function(i){ if(!i.deleted_at){ live[i.id] = true; if(i.bvid) liveBv[i.bvid] = true; } });
        var n = 0;
        SEED_INFOS.forEach(function(s, idx){ if(!live["seed-info-" + (idx + 1)]) n++; });
        SEED_VIDEOS.forEach(function(s){ if(!liveBv[s.bv]) n++; });
        return n;
      }

      /* E31/E35 内容联网自动更新：App 打开时先看联网状态，联网就自动拉同目录的定时更新数据文件
         work-life-app-data.json（不用用户手动点刷新），用最新内容更新信息平台四类内容
         （竞赛 / 考研保研 / 学习资料 / 视频）；离线（navigator.onLine 为假）、拉取失败、超时（6 秒）
         或文件不存在时，静默用内置种子数据，不报错、不空白、不弹失败提示。
         不直调 B 站接口（会被风控/CORS 挡）。个人数据仍只存本机 localStorage，不登录、不上云。
         数据文件期望格式（每日更新任务按此生成）：
         {
           "version": "2026-12-05",              // 可选，数据版本日期字符串
           "infos": [                            // 竞赛 / 考研 / 保研等文字信息
             { "id": "remote-info-1", "title": "标题", "category": "竞赛",
               "source": "来源名称", "link": "https://…", "note": "简介",
               "deadline": "", "updated": "2026-12-05" }
           ],
           "videos": [                           // 视频（取景框看世界等）
             { "id": "remote-video-1", "bvid": "BV…", "title": "标题", "category": "分类",
               "pubdate": "2026-12-01", "dur": "12:34", "plays": "10万",
               "desc": "简介", "cover": "https://…封面图", "updated": "2026-12-05" }
           ],
           "resources": [                        // 学习资料
             { "id": "remote-res-1", "title": "标题", "category": "考研真题",
               "source": "来源名称", "link": "https://…", "fmt": "PDF", "note": "简介" }
           ]
         }
         合并规则：按 id 对齐；本机没有的条目新增；已有的种子条目（seed:true）字段有变化时就地更新；
         用户自己加的条目、用户的状态（未看/已看）和删除标记永不覆盖、永不复活。返回值＝本次新增＋更新的条数。 */
      function fetchRemoteData(){
        if(typeof fetch !== "function") return Promise.resolve(0);
        if(typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve(0);
        var ctrl = (typeof AbortController === "function") ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 6000) : null;
        var opts = { cache: "no-store" };
        if(ctrl) opts.signal = ctrl.signal;
        var storedEtag = null, storedPayload = null;
        try{ storedEtag = localStorage.getItem("worklife.data.etag"); storedPayload = localStorage.getItem("worklife.data.payload"); }catch(e){}
        if(storedEtag) opts.headers = { "If-None-Match": storedEtag };
        function done(){ if(timer) clearTimeout(timer); }
        return fetch("work-life-app-data.json", opts).then(function(r){
          done();
          if(r.status === 304 && storedPayload){ try{ return JSON.parse(storedPayload); }catch(e){ return null; } }
          if(!r.ok) return null;
          return r.json().then(function(data){
            try{
              var et = r.headers.get("ETag");
              if(et) localStorage.setItem("worklife.data.etag", et);
              var raw = JSON.stringify(data);
              if(raw.length < 1000000) localStorage.setItem("worklife.data.payload", raw);
            }catch(e){}
            return data;
          });
        }).then(function(data){
          if(!data || typeof data !== "object") return 0;
          var changed = 0;
          var idOk = /^[A-Za-z0-9_-]+$/;
          var dis = Array.isArray(DB.settings.seedInfoDismissed) ? DB.settings.seedInfoDismissed : [];
          var disR = Array.isArray(DB.settings.seedResDismissed) ? DB.settings.seedResDismissed : [];
          function findById(list, id){
            for(var i = 0; i < list.length; i++){ if(list[i].id === id) return list[i]; }
            return null;
          }
          function setIfDiff(obj, key, val){
            if(val != null && String(obj[key] == null ? "" : obj[key]) !== String(val)){ obj[key] = String(val); return 1; }
            return 0;
          }
          function upsertInfo(x, isVideo){
            if(!x || typeof x.id !== "string" || !idOk.test(x.id) || !x.title) return;
            if(dis.indexOf(x.id) >= 0) return;
            var ex = findById(DB.infos, x.id);
            if(ex && ex.deleted_at) return;
            if(!ex){
              var item = { id: x.id, seed: true, title: String(x.title), category: String(x.category || "其他"), deadline: String(x.deadline || ""), source: String(x.source || ""), link: String(x.link || ""), note: String(x.note || ""), status: "未看", createdAt: Date.now(), updated: String(x.updated || dataVersion()) };
              if(isVideo){
                item.video = true; item.bvid = String(x.bvid || "");
                item.source = String(x.source || "取景框看世界 · B站");
                if(!item.link && item.bvid) item.link = "https://www.bilibili.com/video/" + item.bvid;
                item.pubdate = String(x.pubdate || ""); item.dur = String(x.dur || "");
                item.plays = String(x.plays || ""); item.desc = String(x.desc || ""); item.cover = String(x.cover || "");
                item.note = "";
              }
              DB.infos.push(item); changed++;
              return;
            }
            if(!ex.seed) return;
            var n = 0;
            n += setIfDiff(ex, "title", x.title);
            n += setIfDiff(ex, "category", x.category);
            n += setIfDiff(ex, "source", x.source);
            n += setIfDiff(ex, "link", x.link);
            n += setIfDiff(ex, "note", x.note);
            n += setIfDiff(ex, "deadline", x.deadline);
            if(isVideo){
              n += setIfDiff(ex, "bvid", x.bvid);
              n += setIfDiff(ex, "pubdate", x.pubdate);
              n += setIfDiff(ex, "dur", x.dur);
              n += setIfDiff(ex, "plays", x.plays);
              n += setIfDiff(ex, "desc", x.desc);
              n += setIfDiff(ex, "cover", x.cover);
            }
            if(x.updated) n += setIfDiff(ex, "updated", x.updated);
            if(n > 0) changed++;
          }
          if(Array.isArray(data.infos)) data.infos.forEach(function(x){ upsertInfo(x, !!(x && (x.video || x.bvid))); });
          if(Array.isArray(data.videos)) data.videos.forEach(function(x){ upsertInfo(x, true); });
          if(Array.isArray(data.resources)){
            data.resources.forEach(function(x){
              if(!x || typeof x.id !== "string" || !idOk.test(x.id) || !x.title) return;
              if(disR.indexOf(x.id) >= 0) return;
              var ex = findById(DB.resources, x.id);
              if(ex && ex.deleted_at) return;
              if(!ex){
                DB.resources.push({ id: x.id, seed: true, title: String(x.title), category: String(x.category || "其他"), source: String(x.source || ""), link: String(x.link || ""), fmt: String(x.fmt || "PDF"), note: String(x.note || ""), createdAt: Date.now() });
                changed++;
                return;
              }
              if(!ex.seed) return;
              var n = 0;
              n += setIfDiff(ex, "title", x.title);
              n += setIfDiff(ex, "category", x.category);
              n += setIfDiff(ex, "source", x.source);
              n += setIfDiff(ex, "link", x.link);
              n += setIfDiff(ex, "fmt", x.fmt);
              n += setIfDiff(ex, "note", x.note);
              if(n > 0) changed++;
            });
          }
          /* v46 剪掉发布方已撤下的种子条目：合并只增改不删时，被设为私密移除的视频
             会在老用户本地残留，总数比 data.json 多（2026-12-12 实测 217 vs 216）。
             data.json 是每日真源，按 id 集合对齐；只剪 seed-* 的活条目，用户自己加的、
             回收站里的不动；载荷明显不全时不剪，防坏数据误伤。 */
          if(Array.isArray(data.infos) && data.infos.length >= 10 && Array.isArray(data.videos) && data.videos.length >= 50){
            var remoteIds = {};
            data.infos.forEach(function(x){ if(x && typeof x.id === "string") remoteIds[x.id] = true; });
            data.videos.forEach(function(x){ if(x && typeof x.id === "string") remoteIds[x.id] = true; });
            var beforeInfos = DB.infos.length;
            DB.infos = DB.infos.filter(function(i){
              if(!i.seed || i.deleted_at) return true;
              if(i.id.indexOf("seed-info-") !== 0 && i.id.indexOf("seed-video-") !== 0) return true;
              return !!remoteIds[i.id];
            });
            changed += beforeInfos - DB.infos.length;
          }
          if(Array.isArray(data.resources) && data.resources.length >= 50){
            var remoteResIds = {};
            data.resources.forEach(function(x){ if(x && typeof x.id === "string") remoteResIds[x.id] = true; });
            var beforeRes = DB.resources.length;
            DB.resources = DB.resources.filter(function(r){
              if(!r.seed || r.deleted_at) return true;
              if(r.id.indexOf("seed-res-") !== 0) return true;
              return !!remoteResIds[r.id];
            });
            changed += beforeRes - DB.resources.length;
          }
          /* v25 每日快讯：data.json 的 news 数组整批替换 DB.news（快讯无用户状态，可整批换；空数组不覆盖，避免坏数据清空快讯） */
          if(Array.isArray(data.news) && data.news.length){
            var news = data.news.filter(function(x){ return x && typeof x.id === "string" && idOk.test(x.id) && x.title && x.date; })
              .map(function(x){ var o = { id: String(x.id), date: String(x.date), title: String(x.title), source: String(x.source || ""), summary: String(x.summary || "") }; if(x.video) o.video = x.video; return o; });
            if(news.length && JSON.stringify(DB.news || []) !== JSON.stringify(news)){ DB.news = news; changed++; }
          }
          return changed;
        }).catch(function(){ done(); return 0; });
      }
      /* E28 加载骨架线（1.5s 微光动画见 .skl）：信息平台检查更新期间显示 */
      function skeletonHTML(){
        return '<div class="glass card" style="margin-bottom:16px" aria-hidden="true"><div class="skl"></div><div class="skl" style="width:82%"></div><div class="skl" style="width:64%"></div></div>';
      }
      /* E30 减动效 / 省电 */
      function applyReduce(){
        var on = !!(DB.settings && DB.settings.reduceMotion);
        document.documentElement.setAttribute("data-reduce", on ? "1" : "0");
      }

      /* ================= 初始化 ================= */
      (function init(){
        var now = new Date();
        document.getElementById("sideDate").textContent = (now.getMonth()+1) + "月" + now.getDate() + "日";
        document.getElementById("sideWeek").textContent = now.getFullYear() + "年 · 星期" + WEEK_CN[now.getDay()];
        document.documentElement.setAttribute("data-theme", (DB.settings && DB.settings.theme) || "sky");
        applyAppearance();
        applyStyle();
        applyReduce();
        /* E35 联网自动更新：打开时联网就自动拉更新数据文件，不用手动刷新；
           离线或拉不到时静默用内置种子，信息平台顶部只显示「已是最新」 */
        var __fetchP = null;
        var __bootRendered = false;
        if(typeof fetch === "function" && (typeof navigator === "undefined" || navigator.onLine !== false)){
          ui.infoChecking = true;
          __fetchP = fetchRemoteData().then(function(n){
            ui.infoChecking = false;
            ui.updateMsg = n > 0 ? "已更新 " + n + " 条" : "已是最新";
            if(n > 0){ ensureSeeds().then(function(){ seedInfosIfNeeded(); seedResourcesIfNeeded(); seedNewsIfNeeded(); save(); if(__bootRendered) render(); }); }
            else if(current === "info") render();
          });
        } else {
          ui.updateMsg = "已是最新";
        }
        if(window.matchMedia){
          var mqDark = window.matchMedia("(prefers-color-scheme: dark)");
          var onSysChange = function(){ if(modeSetting() === "auto"){ applyAppearance(); render(); } };
          if(mqDark.addEventListener) mqDark.addEventListener("change", onSysChange);
          else if(mqDark.addListener) mqDark.addListener(onSysChange);
        }
        var retry = document.getElementById("saveRetry");
        if(retry) retry.addEventListener("click", function(){
          STORAGE_OK = checkStorage();
          save();
          showStorageAlert();
          if(STORAGE_OK) toast("已重新保存");
          if(current === "settings" || current === "mine") render();
        });
      /* v49 滚动时暂停装饰动画：is-scrolling 只停光晕漂移/星星等装饰无限动画，不再开关毛玻璃；
         恢复只在真正停下时——scrollend 为主，400ms 无滚动事件兜底为辅；监听 rAF 节流 */
      (function(){
        var t = null, raf = 0;
        function onScroll(){
          if(raf) return;
          raf = requestAnimationFrame(function(){
            raf = 0;
            var h = document.documentElement;
            if(!h.classList.contains("is-scrolling")) h.classList.add("is-scrolling");
            if(t) clearTimeout(t);
            t = setTimeout(function(){ h.classList.remove("is-scrolling"); t = null; }, 400);
          });
        }
        function onScrollEnd(){
          if(t){ clearTimeout(t); t = null; }
          document.documentElement.classList.remove("is-scrolling");
        }
        window.addEventListener("scroll", onScroll, { passive: true });
        document.addEventListener("scroll", onScroll, { capture: true, passive: true });
        window.addEventListener("scrollend", onScrollEnd, { passive: true });
        document.addEventListener("scrollend", onScrollEnd, { capture: true, passive: true });
      })();
        /* 首屏渲染时机：本地已有完整数据就立即渲染；否则等种子或 data.json 任一就绪（最多等 800ms），先画首页再后台更新 */
        var __ready;
        if(!seedsNeeded()){
          __ready = Promise.resolve(0);
        } else {
          __ready = new Promise(function(res){
            var done = false;
            function fin(){ if(!done){ done = true; res(0); } }
            ensureSeeds().then(function(){ var a = seedInfosIfNeeded(), b = seedResourcesIfNeeded(), c = seedNewsIfNeeded(); if(a + b + c > 0){ save(); if(__bootRendered) render(); } fin(); });
            if(__fetchP) __fetchP.then(function(){ fin(); });
            setTimeout(fin, 800);
          });
        }
        __ready.then(function(){
          if(STORAGE_OK){
            var hasToday = SNAPS.some(function(s){ return dateStr(new Date(s.at)) === todayStr(); });
            if(!hasToday){ makeSnapshot("每日自动备份"); save(); }
          }
          setSaveStatus(STORAGE_OK ? "saved" : "error");
          showStorageAlert();
          if(current === "home") go("home"); else render();
          maybeOnboardModal();
          __bootRendered = true;
        });
      })();
window.__appBooted = true;
