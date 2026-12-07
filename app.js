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
          todos: [], memos: [], workouts: [], templates: [], meals: [], games: [],
          notes: [], infos: [], resources: [], moods: {},
          news: [], sleeps: [],
          qaChat: [], qaAvatar: 0,
          settings: { theme: "sky", hideGuide: false, lastBackupAt: 0, mode: "auto" }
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
      function setSaveStatus(state){
        var box = document.getElementById("saveStatus");
        if(!box) return;
        var txt = document.getElementById("saveStatusText");
        var retry = document.getElementById("saveRetry");
        box.classList.remove("saving", "error");
        if(state === "saving"){ box.classList.add("saving"); txt.textContent = "保存中…"; retry.hidden = true; }
        else if(state === "error"){ box.classList.add("error"); txt.textContent = "没存上，点一下重试"; retry.hidden = false; }
        else { txt.textContent = "已保存 ✓"; retry.hidden = true; }
      }
      function save(){
        setSaveStatus("saving");
        if(!STORAGE_OK){
          setSaveStatus("error");
          showStorageAlert();
          toast("当前浏览器无法保存数据，请到「数据与设置」导出备份");
          return;
        }
        try{ localStorage.setItem(KEY, JSON.stringify(DB)); setSaveStatus("saved"); }
        catch(e){
          STORAGE_OK = false;
          setSaveStatus("error");
          showStorageAlert();
          toast("保存失败：当前浏览器无法保存，请导出备份留存");
          if(current === "settings" || current === "mine") render();
        }
      }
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
      function closeModal(){ overlay.classList.remove("open"); document.documentElement.classList.remove("modal-open"); modalBox.innerHTML = ""; }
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
        if(ic.img) inner = '<img class="gic' + (small ? " gic-sm" : "") + '" src="' + ic.img + '" alt="' + esc((g && g.name) || "") + '图标" />';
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
      function modeToggleBtnHTML(){
        var dark = isDark();
        return '<button type="button" class="btn ghost mode-toggle-btn" data-action="mode-toggle" aria-label="切换深夜模式">' +
          ICONS[dark ? "sun" : "moon"] + "<span>" + (dark ? "日间模式" : "深夜模式") + "</span></button>";
      }
      var PAGES = [
        { id:"home",     name:"首页总览",     icon:"home" },
        { id:"info",     name:"信息搜集平台", icon:"radar" },
        { id:"plan",     name:"今日计划",     icon:"plan" },
        { id:"health",   name:"健身与饮食",   icon:"fit" },
        { id:"game",     name:"游戏娱乐",     icon:"game" },
        { id:"resource", name:"学习资料平台", icon:"cap" },
        { id:"settings", name:"数据与设置",   icon:"gear" }
      ];
      var current = "home";
      var ui = { mealDate: todayStr(), noteCat: "全部", noteQ: "", infoCat: "全部", infoQ: "", resCat: "全部", resQ: "", resOpen: {}, fitMonth: null, fitSel: null, hubTab: "game", mineTab: "settings", infoOpen: {}, infoPages: {}, folds: {}, gameFolds: {}, planSel: todayStr(), planMonth: null, expanded: {}, fitAll: false, infoChecking: false, updateMsg: "", qaOpen: {}, qaQ: {}, qaAns: {}, newsOpen: false };

      var navEl = document.getElementById("nav");
      navEl.innerHTML = PAGES.map(function(p){
        return '<button type="button" data-nav="' + p.id + '" data-mc="' + p.id + '">' + ICONS[p.icon] + "<span>" + p.name + "</span></button>";
      }).join("");
      navEl.addEventListener("click", function(e){
        var b = e.target.closest("[data-nav]");
        if(b) go(b.getAttribute("data-nav"));
      });
      function go(page){
        current = page;
        var btns = navEl.querySelectorAll("[data-nav]");
        btns.forEach(function(b){ b.classList.toggle("active", b.getAttribute("data-nav") === page); });
        render();
        window.scrollTo({ top: 0 });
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
        if(t === "data") go("datahub");
        else if(t === "mine") go("mine");
        else go(t);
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
          '<span class="prio" style="color:var(--mc)">' + pr.label + "</span>";
        if(overdue) h += '<span class="tag red">已过期</span>';
        if(!t.done) h += '<button type="button" class="btn ghost sm" data-action="todo-tomorrow" data-id="' + t.id + '">移到明天</button>';
        h += '<button type="button" class="icon-btn" data-action="todo-del" data-id="' + t.id + '" aria-label="删除">×</button></div>';
        return h;
      }
      function todosFor(date){ return DB.todos.filter(function(t){ return t.date === date && !t.deleted_at; }); }
      function linkHTML(url){
        if(!url) return "";
        var u = url;
        if(!/^https?:\/\//i.test(u)) u = "https://" + u;
        return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">打开链接 ↗</a>';
      }
      function headHTML(title, sub, btnHTML){
        return '<div class="page-head"><div><h1>' + esc(title) + '</h1><div class="sub">' + esc(sub) + "</div></div>" + (btnHTML || "") + "</div>";
      }
      function emptyHTML(text){ return '<div class="empty">' + esc(text) + "</div>"; }
      function emptyActionHTML(text, btnText, action){
        return '<div class="empty">' + esc(text) + '<div><button type="button" class="btn sm" data-action="' + action + '">' + esc(btnText) + "</button></div></div>";
      }
      /* 折叠分组：默认收起，点标题展开/收起，状态记在 ui.folds（仅本次打开期间） */
      function foldSectionHTML(id, title, countText, inner, extraStyle){
        var open = !!ui.folds[id];
        return '<section class="glass card"' + (extraStyle ? ' style="' + extraStyle + '"' : "") + '><button type="button" class="fold-head" data-action="fold-toggle" data-fold="' + id + '" aria-expanded="' + open + '"><span class="fh-title">' + esc(title) + "</span>" +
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
          return dl >= 0 && dl <= 3;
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
        }).join("") : '<div class="empty" style="padding:14px 10px">目前没有紧急事项 ✓</div>';
        return '<section class="glass card" style="margin-bottom:18px"><h2>需要关注</h2><p class="hint">过期的、快截止的、今天还没做的，都在这里。</p>' + inner + "</section>";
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
          '<span class="sc-head">' + ICONS[icon] + esc(label) + "</span>" + inner +
          '<span class="go">去看看 →</span></button>';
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

        var guideHTML = "";
        if(!(DB.settings && DB.settings.hideGuide)){
          var guideOpen = !!ui.folds["home-guide"];
          guideHTML = '<section class="glass offline-guide' + (guideOpen ? "" : " guide-folded") + '" style="margin-bottom:8px" aria-label="离线使用说明">' +
            '<button type="button" class="fold-head" data-action="fold-toggle" data-fold="home-guide" aria-expanded="' + guideOpen + '"><span class="fh-title">离线使用说明</span>' +
            '<span class="fold-arrow">' + (guideOpen ? "▾" : "▸") + '</span></button>' +
            (guideOpen ? '<div class="fold-body">' +
            '<p>这个 App 不用登录、不用联网，下载到手机或电脑上、用浏览器打开就能离线使用。</p>' +
            '<ul>' + offlineGuideListHTML() + '</ul>' +
            '<div class="guide-foot"><button type="button" class="btn ghost sm" data-action="goto" data-page="settings">去数据与设置看存储状态</button>' +
            '<button type="button" class="btn ghost sm" data-action="guide-close">关闭说明</button></div>' +
            '</div>' : "") +
            '</section>';
        }
        /* E20 首页第一行就是问候语；E10 首屏只留胶囊＋心情卡＋今日计划，其余摘要收进「更多」 */
        return '<section class="glass card home-hero"><div class="greet">世界很大，先照顾好自己。</div>' +
          '<div class="hero-date">' + esc(dateLine) + (overdue ? ' <span class="tag red">有 ' + overdue + ' 条待办已过期</span>' : "") + "</div></section>" +
          '<section class="glass card style-hero" data-test="style-hero"><h2>外观主题</h2><p class="hint">点一张卡片换一套风格，马上生效。</p><div class="style-row">' + styleQuickHTML() + modeToggleBtnHTML() + "</div></section>" +
          capsulesHTML() +
          newsHTML() +
          todaySummaryHTML() +
          weekSummaryHTML() +
          quickGridHTML() +
          '<div class="grid2">' +
            '<section class="glass card"><h2 class="card-h-ico"><span class="h-ico" aria-hidden="true">' + ICONS["plan"] + '</span>今日计划</h2><p class="hint">点方框就能打勾。</p><div id="homeTodos">' + homeTodayHTML() + "</div>" +
              '<div style="margin-top:12px"><button type="button" class="btn ghost sm" data-action="goto" data-page="plan">管理今日计划</button></div></section>' +
            '<section class="glass card"><h2 class="card-h-ico"><span class="h-ico" aria-hidden="true">' + ICONS["pen"] + '</span>快速备忘</h2><p class="hint">随手记一句。</p>' +
              '<div class="memo-row"><input id="memoInput" type="text" placeholder="比如：下午去打印资料" maxlength="200" />' +
              '<button type="button" class="btn" data-action="memo-add">记下</button></div>' +
              '<div id="homeMemos" style="margin-top:8px">' + homeMemosHTML() + "</div></section>" +
          "</div>" +
          foldSectionHTML("home-more", "更多", "4 个模块摘要 · 今天的状态",
            '<div class="grid3 home-bento">' +
              sumCard("info", "radar", "最近的竞赛 / 考研信息", infoInner) +
              sumCard("health", "fit", "运动与饮食", healthInner) +
              sumCard("game", "game", "本周游戏时间", gameInner) +
              sumCard("resource", "cap", "最新学习资料", resInner) +
            '</div><div style="margin-top:18px">' + moodCardHTML() + "</div>", "margin-top:6px") +
          '<div style="margin-top:6px">' + attentionHTML() + "</div>" + guideHTML;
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
        var h = headHTML("今日计划", "点日期只看当天，待办可以跨天改期。",
          '<button type="button" class="btn" data-action="todo-add">＋ 添加待办</button>');
        h += '<div class="stack">';
        h += '<section class="glass card">' + calendarHTML() + "</section>";
        h += '<section class="glass card" data-test="fb-todo-card" style="margin-top:18px"><h2>本周反馈</h2><div class="ana-advice" style="margin-top:0" data-test="fb-todo">' + esc(todoFeedback()) + "</div></section>";
        if(overdue.length){
          h += '<section class="glass card"><h2>已过期未完成（置顶）</h2><p class="hint">之前没做完的，先处理或者删掉。</p>' +
            overdue.map(function(t){ return todoRow(t, true); }).join("") + "</section>";
        }
        var sdObj = parseD(sel);
        h += '<section class="glass card"><h2>' + (sel === today ? "今天" : esc(fmtDate(sel))) + " · " + (sdObj.getMonth()+1) + "月" + sdObj.getDate() + "日 · " + tList.length + " 条，已完成 " + doneCount + " 条</h2>";
        if(!tList.length) h += emptyActionHTML(sel === today ? "今天还没有安排，先记一件最重要的事吧。" : "这一天还没有安排。", "记一件", "todo-add");
        PERIODS.forEach(function(p){
          var items = tList.filter(function(t){ return t.period === p; });
          if(!items.length) return;
          h += '<div class="period-label">' + p + "</div>" + items.map(function(t){ return todoRow(t, false); }).join("");
        });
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
        var h = '<section class="glass card" data-test="weekly-summary" style="margin-bottom:18px"><h2>本周总结</h2><p class="hint">' + esc(range) + ' · 周一到周日，只算你记下来的。</p>';
        if(!st.total){
          h += '<div class="empty" style="padding:12px">本周还没有记录</div></section>';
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
        h += '</section>';
        return h;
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
        return '<section class="glass card" style="margin-bottom:18px"><h2>本周运动分析</h2>' +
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
        return '<section class="glass card" style="margin-bottom:18px"><h2>本周饮食分析</h2>' +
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
        return '<section class="glass card" style="margin-bottom:18px"><h2>本周游戏分析</h2>' +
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
         形象：8 个预设 emoji 头像，存在 DB.qaAvatar；对话历史存在 DB.qaChat。 */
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
      var QA_AVATARS = ["🐶","🐱","🐼","🦊","🐰","🐸","🦁","🐷"];
      var QA_AVATAR_NAMES = ["小狗","小猫","熊猫","狐狸","兔子","青蛙","狮子","小猪"];
      function qaAvatar(){
        var i = (DB.qaAvatar == null ? 0 : DB.qaAvatar);
        return QA_AVATARS[((i % QA_AVATARS.length) + QA_AVATARS.length) % QA_AVATARS.length];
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
      function qaSend(text){
        var q = String(text || "").trim();
        if(!q) return;
        if(!Array.isArray(DB.qaChat)) DB.qaChat = [];
        DB.qaChat.push({ role:"user", text:q, ts:Date.now() });
        ui.qaInput = "";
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
        h += '<div class="chat-head"><span class="chat-avatar" aria-hidden="true">' + qaAvatar() + '</span><div style="flex:1 1 auto;min-width:0"><div class="chat-name">小助手</div><div class="chat-sub">只回答健身、饮食和睡眠方面的问题</div></div>' +
          '<button type="button" class="btn ghost sm chat-avatar-btn" style="white-space:nowrap" data-action="qa-avatar-toggle">' + (ui.qaAvatarOpen ? "收起形象" : "换形象") + "</button></div>";
        if(ui.qaAvatarOpen){
          h += '<div class="chat-pick">' + QA_AVATARS.map(function(av, i){
            return '<button type="button" class="' + (qaAvatar() === av ? "on" : "") + '" data-action="qa-avatar-pick" data-i="' + i + '" aria-label="换成' + QA_AVATAR_NAMES[i] + '">' + av + "</button>";
          }).join("") + "</div>";
        }
        var msgs = Array.isArray(DB.qaChat) ? DB.qaChat : [];
        h += '<div class="chat-intro">健身、吃饭、睡觉的事都能问，点下面就能问，不用打字。</div>';
        h += '<div class="chat-chips-top"><div class="chat-chips">' + QA_QUICK.map(function(q){
          return '<button type="button" class="chip" data-action="qa-chip" data-q="' + esc(q) + '">' + esc(q) + "</button>";
        }).join("") + "</div></div>";
        h += '<div class="chat-log" id="chatLog">';
        if(!msgs.length && !ui.qaThinking){
          h += '<div class="chat-row"><span class="chat-avatar sm" aria-hidden="true">' + qaAvatar() + '</span><div class="chat-bubble">你好，健身、吃饭、睡觉的事都可以问我。</div></div>';
        }
        msgs.forEach(function(m){
          if(m.role === "user"){
            h += '<div class="chat-row me"><div class="chat-bubble">' + esc(m.text) + "</div></div>";
          } else {
            var bp = qaShortParts(m.text);
            var expanded = ui.qaExpanded && ui.qaExpanded[m.ts];
            var showText = (expanded || !bp.rest) ? m.text : bp.short;
            h += '<div class="chat-row"><span class="chat-avatar sm" aria-hidden="true">' + qaAvatar() + '</span><div class="chat-bubble">' + esc(showText) + (bp.rest ? ' <button type="button" class="text-btn chat-expand" data-action="qa-expand" data-ts="' + m.ts + '">' + (expanded ? "收起" : "展开") + "</button>" : "") + "</div></div>";
            if(m.follow && m.follow.length){
              h += '<div class="chat-follow">' + m.follow.map(function(f){
                return '<button type="button" class="chip" data-action="qa-follow" data-q="' + esc(f) + '">' + esc(f) + "</button>";
              }).join("") + "</div>";
            }
          }
        });
        if(ui.qaThinking){
          h += '<div class="chat-row thinking"><span class="chat-avatar sm" aria-hidden="true">' + qaAvatar() + '</span><div class="chat-bubble">正在思考…</div></div>';
        }
        h += "</div>";
        h += '<div class="chat-input"><input id="qa-chat-input" type="text" placeholder="问问运动、饮食或睡眠的事…" value="' + esc(ui.qaInput || "") + '" maxlength="100" /><button type="button" class="btn" data-action="qa-send">发送</button></div>';
        h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px"><span class="chat-foot">仅供参考，不是医疗建议。</span><button type="button" class="btn ghost sm" data-action="qa-clear">清空对话</button></div>';
        h += "</section>";
        return h;
      }
            /* ================= 小助手页顶头像（2026-12-06） =================
         放在健身与饮食页顶圈出的空处：页标题行下方、“快捷记一笔”上方。
         显示当前选中的形象（跟“换形象”走）；轻浮动＋偶尔摇摆；点头像打招呼，气泡里“去聊聊”跳到聊天卡片。
         不改问答库、聊天逻辑和范围卡死。
         v21（2026-12-06）：气泡常驻招呼语、头像右上角脉冲角标，提醒别人一眼看到小助手。 */
      var QA_HERO_GREETS = ["你好呀！今天想练什么，还是想吃点啥？","饿了吗？问我吃什么好～","动起来！先记一笔运动吧。","跑步前记得热身，问我怎么热身最合适。","昨晚睡得好吗？问我怎么睡得更香～"];
      var QA_HERO_INVITE = "健身、吃饭、睡觉的事都可以问我。";
      function qaHeroHTML(){
        var g = (ui.qaHeroGreet == null) ? -1 : ui.qaHeroGreet;
        var h = '<div class="qa-hero" data-test="qa-hero">';
        /* v21 常驻招呼：气泡一直显示在头像旁（圈出的空地）；打招呼时换招呼语，4.5 秒后回到招呼语。 */
        if(g >= 0){
          h += '<div class="qa-hero-bubble"><span>' + esc(QA_HERO_GREETS[g]) + '</span><button type="button" class="text-btn qa-hero-chat" data-action="qa-hero-chat">去聊聊 →</button></div>';
        } else {
          h += '<div class="qa-hero-bubble is-invite"><span>' + esc(QA_HERO_INVITE) + '</span><button type="button" class="text-btn qa-hero-chat" data-action="qa-hero-chat">去聊聊 →</button></div>';
        }
        h += '<span class="qa-hero-float"><button type="button" class="qa-hero-avatar" data-action="qa-hero-greet" aria-label="和小助手打招呼" aria-expanded="' + (g >= 0) + '">' + qaAvatar() + '<span class="qa-hero-dot" aria-hidden="true"></span></button></span></div>';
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
          return '<button type="button" class="news-row" data-action="news-open" data-id="' + it.id + '" data-test="news-item"><span class="nc">' + esc(it.source || "晨报") + '</span><span class="nt">' + esc(it.title) + '</span><span class="nd">' + esc(it.date || "") + '</span></button>';
        }).join("") : '<p class="hint" data-test="news-empty">暂无今日重大新闻</p>';
        return '<section class="glass card news-card" data-test="news"><div class="news-head"><h2>每日快讯</h2><span class="tag">当天重大新闻 · 晨报</span>' +
          (items.length > 3 ? '<button type="button" class="text-btn" data-action="news-toggle">' + (open ? "收起 ▴" : "展开全部 ▾") + '</button>' : "") + '</div>' + body + '</section>';
      }
      function openNewsItem(id){
        var n = (DB.news || []).filter(function(x){ return x.id === id; })[0];
        if(n){
          modalBox.innerHTML = '<div class="mhead"><h3 style="line-height:1.4">' + esc(n.title) + '</h3><button type="button" class="modal-x" id="mclose" aria-label="关闭">×</button></div>' +
            '<p style="font-size:13px;color:var(--text2);margin:2px 0 10px">' + esc(n.date || "") + " · 来源：" + esc(n.source || "晨报") + '</p>' +
            (n.summary ? '<p style="line-height:1.7">' + esc(n.summary) + '</p>' : "") +
            '<div class="mfoot" style="margin-top:14px"><button type="button" class="btn" id="mok">知道了</button></div>';
          overlay.classList.add("open"); document.documentElement.classList.add("modal-open");
          document.getElementById("mclose").addEventListener("click", closeModal);
          document.getElementById("mok").addEventListener("click", closeModal);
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
            '<span>睡眠 <b>' + (sl.length ? esc(fmtSleepMins(slMin)) + (sl[0].quality ? " · 睡得" + esc(sl[0].quality) : "") : "—") + '</b></span>' +
            '<span>游戏 <b>' + (gameCnt ? esc(fmtDur(gameMin)) : "—") + '</b></span>';
        }
        h += '<span class="sum-streak" data-test="streak">🔥 连续打卡 <b>' + st + '</b> 天</span>';
        h += '</section>';
        h += '<p class="sum-word" data-test="streak-word">' + esc(st > 0 ? streakWord(st) : "今天记一次运动、饮食或睡眠，就能点亮连续打卡") + '</p>';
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
      /* ================= 健身与饮食 ================= */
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
      /* 快捷记一笔（2026-12-05 简化轮）：模板一键记、常用项目一键记 30 分钟、记一餐 */
      function quickHealthHTML(){
        var tpls = DB.templates || [];
        var h = '<section class="glass card quick-strip" style="margin-top:18px"><div class="qs-label">快捷记一笔</div><div class="qs-row">';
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
          return '<div class="row-item" data-swipe="sleep-del" data-sid="' + s.id + '"><div class="main"><div class="title">' + esc(fmtDate(s.date)) + " · " + (s.bedtime && s.wakeTime ? esc(s.bedtime) + " → " + esc(s.wakeTime) : "直接记时长") + '</div><div class="meta">睡了 ' + esc(fmtSleepMins(s.durationMin || 0)) + (s.quality ? " · 睡得" + esc(s.quality) : "") + "</div></div>" +
            '<button type="button" class="icon-btn" data-action="sleep-del" data-id="' + s.id + '" aria-label="删除睡眠记录">×</button></div>';
        }).join("");
        return h;
      }
      function sleepCardHTML(){
        return '<section class="glass card" style="margin-top:18px" data-test="sleep-card"><h2>睡眠记录</h2><p class="hint">记下昨晚几点睡、几点起，或者直接填睡了几小时；会算进首页每日总结。</p>' +
          '<div style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-action="sleep-add">＋ 记录睡眠</button><button type="button" class="btn ghost" data-action="sleep-analyze">分析一下我的睡眠</button></div>' +
          '<div id="sleepList">' + sleepListHTML() + '</div>' +
          '<div class="ana-advice" data-test="fb-sleep">' + esc(sleepFeedback()) + "</div></section>";
      }
      function renderHealth(){
        var all = liveList("workouts");
        var list = all.slice().sort(function(a,b){
          if(a.date !== b.date) return a.date < b.date ? 1 : -1;
          return b.createdAt - a.createdAt;
        });
        if(ui.fitSel) list = list.filter(function(w){ return w.date === ui.fitSel; });
        var h = headHTML("健身与饮食", "运动和吃饭都记在这里，一周练了几次、吃了几顿一眼看清。",
          '<button type="button" class="btn" data-action="workout-add">＋ 添加运动记录</button>');
        h += qaHeroHTML();
        h += quickHealthHTML();
        h += qaChatHTML();
        h += fitnessAnaHTML(all);
        h += foodAnaHTML();
        h += foldSectionHTML("fitness-calendar", "打卡日历", "", '<p class="hint">点某天只看当天。</p>' + fitnessCalHTML(), "margin-top:18px");
        var tpls = DB.templates || [];
        var tplInner = '<p class="hint">存成模板，下次一键开始。</p>' +
          '<div style="margin-bottom:8px"><button type="button" class="btn ghost sm" data-action="template-add">＋ 新建模板</button></div>';
        tplInner += tpls.length ? tpls.map(function(tp){
          return '<div class="row-item">' + workoutIconHTML(tp, true) + '<div class="main"><div class="title">' + esc(tp.name) + '</div><div class="meta">默认时长 ' + (+tp.duration || 0) + ' 分钟</div></div>' +
            '<button type="button" class="btn sm" data-action="template-start" data-id="' + tp.id + '">开始训练</button>' +
            '<button type="button" class="icon-btn" data-action="template-del" data-id="' + tp.id + '" aria-label="删除模板">×</button></div>';
        }).join("") : emptyActionHTML("还没有模板，常练的运动存一个，下次一键开始。", "＋ 新建模板", "template-add");
        h += foldSectionHTML("fitness-templates", "常用模板", tpls.length + " 个", tplInner, "margin-top:18px");
        h += '<section class="glass card" style="margin-top:18px"><h2>运动记录' + (ui.fitSel ? " · " + esc(fmtDate(ui.fitSel)) : "") + "</h2>";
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
        h += '<section class="glass card" style="margin-top:18px"><h2>饮食记录</h2><p class="hint">一天三餐记下来。</p>' +
          '<div style="margin-bottom:10px"><button type="button" class="btn" data-action="meal-add">＋ 记录一餐</button></div>' +
          '<div class="date-nav" style="margin-bottom:8px">' +
          '<button type="button" class="btn ghost sm" data-action="meal-prev">← 前一天</button>' +
          '<input type="date" id="mealDateInput" value="' + esc(ui.mealDate) + '" />' +
          '<button type="button" class="btn ghost sm" data-action="meal-next">后一天 →</button>' +
          '<button type="button" class="btn ghost sm" data-action="meal-today">回到今天</button>' +
          '<button type="button" class="btn ghost sm" data-action="meal-copy-yesterday">复制昨天</button>' +
          '<span style="font-size:14px;color:var(--text2)">' + esc(fmtDate(ui.mealDate)) + "（" + esc(ui.mealDate) + "）</span></div>" +
          '<div id="mealList">' + mealListHTML() + "</div></section>";
        h += sleepCardHTML();
        if(future.length){
          h += foldSectionHTML("food-future", "已提前安排", future.length + " 餐", future.map(function(m){
            return '<div class="row-item"><div class="main"><div class="title">' + esc(m.meal) + " · " + esc(m.content) + '</div><div class="meta">' + esc(fmtDate(m.date)) + "（" + esc(m.date) + "）" + (m.eaten ? " · 已吃" : "") + "</div></div>" +
              '<button type="button" class="icon-btn" data-action="meal-del" data-id="' + m.id + '" aria-label="删除">×</button></div>';
          }).join(""), "margin-top:18px");
        }
        return h;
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
            var inner = it.img ? '<img src="' + it.img + '" alt="" draggable="false" />' : esc(it.initial);
            return '<div class="gi-tile game-pool-item" data-drag="pool" data-key="' + esc(it.key) + '" data-id="' + esc(it.id) + '" data-name="' + esc(it.name) + '" role="button" tabindex="0" aria-label="拖动' + esc(it.name) + '"><span class="gi-box" style="background:' + it.bg + '">' + inner + '</span><span class="gi-name">' + esc(it.name) + '</span>' +
              (it.status ? '<span class="pool-tag">' + esc(it.status) + '</span>' : "") + "</div>";
          }).join("") + "</div></section>";
      }
      function renderGame(){
        var wr = weekRange(), weekMin = 0;
        liveList("games").forEach(function(g){ (g.sessions || []).forEach(function(s){ var d = parseD(s.date); if(d >= wr.start && d <= wr.end) weekMin += (+s.minutes || 0); }); });
        var h = headHTML("游戏娱乐", "想玩、在玩、已玩分开放，玩了多久随手记一笔。本周已玩 " + fmtDur(weekMin) + "。",
          '<button type="button" class="btn" data-action="game-add">＋ 添加游戏</button>');
        h += gamePoolHTML();
        h += gameAnaHTML();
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
      var INFO_CATS = ["竞赛","考研","保研","考公","期末考试","青年大学习","大学生活","职业与赚钱","专业与选科","学习方法与资源","考研复试","面试","其他"];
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
            (i.cover ? '<img data-src="' + esc(i.cover) + '" alt="" referrerpolicy="no-referrer" />' : "") +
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
      var INFO_GROUP_ORDER = ["竞赛","考研","保研","考公","期末考试","青年大学习","大学生活","职业与赚钱","专业与选科","学习方法与资源","考研复试","面试","其他"];
      var INFO_PAGE_SIZE = 10;
      /* v23 视频列表改横向行：缩略图＋标题＋一行元数据；状态/转事项/删除移到详情弹窗 */
      function videoRowHTML(i){
        var seen = (i.status === "已看" || i.status === "已报名");
        return '<div class="vrow' + (seen ? " seen" : "") + '" data-action="info-play" data-id="' + i.id + '" data-swipe="info-del" data-sid="' + i.id + '" role="button" title="点开看视频详情">' +
          '<div class="vthumb"><span class="vplay" aria-hidden="true">▶</span>' +
          (i.cover ? '<img data-src="' + esc(i.cover) + '" alt="" referrerpolicy="no-referrer" />' : "") +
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
          var open = infoGroupOpen(key, hasSearch, first && firstDefaultOpen);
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
        if(!list.length) return liveList("infos").length ? emptyHTML("没有符合条件的信息，换个关键词试试。") : '<div class="empty">这里暂时是空的。内置的竞赛 / 考研 / 保研信息和「取景框看世界」的视频如果不见了，点下面按钮就能全部找回。<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" data-action="info-restore-seeds">恢复内置信息</button><button type="button" class="btn ghost sm" data-action="info-add">＋ 添加信息</button></div></div>';
        var hasSearch = !!q;
        var videos = list.filter(function(i){ return !!i.bvid; });
        var texts = list.filter(function(i){ return !i.bvid; });
        var h = "";
        if(videos.length){
          h += '<div class="lib-head" id="videoLib"><span class="lib-title">取景框看世界 · 视频库</span><span class="tag">' + videos.length + ' 条视频</span></div>';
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
            (it.cover ? '<img src="' + esc(it.cover) + '" alt="" referrerpolicy="no-referrer" style="opacity:1" />' : "") +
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
          return '<div class="video-stage" id="videoStage"><div class="video-wrap"><iframe src="https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(it.bvid) + '&page=1" allowfullscreen="true" scrolling="no" title="B站视频播放器"></iframe></div>' +
            '<div style="margin-top:10px"><button type="button" class="text-btn" id="vback">‹ 返回详情</button></div></div>';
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
        return headHTML("信息搜集平台", "竞赛、考研、视频都在这里。",
          headBtns) +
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
              '<div class="up-stat"><b>151 条</b><span>视频总数</span></div>' +
            '</div>' +
            '<button type="button" class="up-enter" data-action="info-enter-videos">进入视频库 →</button>' +
          '</section>' +
          '<section class="glass card" style="margin-bottom:20px"><div class="searchbar"><input type="search" id="infoSearch" placeholder="搜索标题、简介或来源…" value="' + esc(ui.infoQ) + '" /></div><p class="hint" data-test="info-search-hint" style="margin:8px 2px 0">在上面输入关键词，就能搜竞赛、考研、保研信息和 B 站视频，结果会以卡片列出来。</p></section>' +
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
        if(ui.resCat !== "全部" || q) return list.map(resRowHTML).join("");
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
          if(open) h += '<div class="fold-body">' + gitems.map(resRowHTML).join("") + "</div>";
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
        return headHTML("学习资料平台", "内置 154 条已核实资料，点分类只看那一类。",
          '<span style="display:inline-flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn" data-action="res-add">＋ 添加资料</button>' +
          (missingRes > 0 ? '<button type="button" class="btn ghost" data-action="res-restore-seeds">恢复内置资料（缺 ' + missingRes + " 条）</button>" : "") + "</span>") +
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
        { key:"games", label:"游戏娱乐", title:function(x){ return x.name || ""; } },
        { key:"notes", label:"学习资料汇总", title:function(x){ return x.title || ""; } },
        { key:"infos", label:"信息搜集平台", title:function(x){ return x.title || ""; } },
        { key:"resources", label:"学习资料平台", title:function(x){ return x.title || ""; } }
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
          '<p class="hint" style="margin-top:10px">竞赛、考研保研、视频和学习资料属于内容文件；待办、健身、饮食、游戏、备忘和心情只存本机。</p></section>';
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
        return headHTML("数据与设置", "备份、恢复、回收站、清空和外观设置都在这里。") +
          '<div class="stack">' + modeCard + styleCard + reduceCard + netCard + tokenCard +
          '<section class="glass card"><h2>备份与恢复</h2><p class="hint">导出成一个文件；换设备或清了数据，用导入恢复。</p>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button type="button" class="btn big" data-action="export">导出备份</button>' +
            '<button type="button" class="btn ghost" data-action="import">导入备份恢复</button></div>' +
            '<div class="kv" style="margin-top:10px"><span>最近一次备份</span><b>' + (lb ? esc(fmtTime(lb)) : "还没有备份过") + '</b></div></section>' +
          foldSectionHTML("set-snaps", "自动备份快照", SNAPS.length + " 份", '<p class="hint">每天第一次打开自动存一份，只留最近 30 份。</p>' +
            (SNAPS.length ? SNAPS.map(function(s){
              return '<div class="row-item"><div class="main"><div class="title">' + esc(fmtTime(s.at)) +
                (s.label ? ' <span class="tag blue">' + esc(s.label) + "</span>" : "") +
                (s.keep ? ' <span class="tag green">长期保留</span>' : "") +
                '</div><div class="meta">恢复后，数据会回到这份快照保存时的样子</div></div>' +
                '<button type="button" class="btn ghost sm" data-action="snap-keep" data-id="' + s.id + '">' + (s.keep ? "取消长期保留" : "长期保留") + '</button>' +
                '<button type="button" class="btn sm" data-action="snap-restore" data-id="' + s.id + '">恢复</button>' +
                '<button type="button" class="icon-btn" data-action="snap-del" data-id="' + s.id + '" aria-label="删除快照">×</button></div>';
            }).join("") : '<div class="empty">还没有快照，下次打开时会自动生成一份。</div>'), "") +
          foldSectionHTML("set-trash", "回收站", trash.length + " 条", '<p class="hint">删掉的东西先放在这里，点「恢复」就能找回来；「永久删除」之后就彻底没了。</p>' +
            (trash.length ? trash.map(function(t){
              return '<div class="row-item"><div class="main"><div class="title">' + esc(t.title) + '</div><div class="meta"><span class="tag">' + esc(t.label) + "</span> 删除于 " + esc(fmtTime(t.item.deleted_at)) + "</div></div>" +
                '<button type="button" class="btn sm" data-action="trash-restore" data-key="' + t.key + '" data-id="' + t.item.id + '">恢复</button>' +
                '<button type="button" class="btn ghost sm" data-action="trash-perm" data-key="' + t.key + '" data-id="' + t.item.id + '">永久删除</button></div>';
            }).join("") : '<div class="empty">回收站是空的。</div>'), "") +
          foldSectionHTML("set-guide", "离线使用说明", "", '<p class="hint">不用登录、不用联网，数据只保存在当前设备上。</p>' +
            '<ul class="guide-list">' + offlineGuideListHTML() + '</ul>' +
            '<div style="margin-top:14px">' + storageStatusHTML() + '</div>' +
            '<div class="kv" style="margin-top:8px"><span>本地存储状态</span><b>' + (STORAGE_OK ? "可用" : "不可用") + '</b></div>', "") +
          foldSectionHTML("set-overview", "数据概览", "", '<p class="hint">现在这台设备上一共存了这些内容（不含回收站里的）。</p>' +
            counts.map(function(c){ return '<div class="kv"><span>' + esc(c[0]) + "</span><b>" + esc(c[1]) + "</b></div>"; }).join(""), "") +
          '<section class="glass card"><h2>背景色调</h2><p class="hint">换个底色，毛玻璃卡片会跟着透出不同的颜色。</p><div class="theme-row">' +
            themes.map(function(t){
              return '<span style="text-align:center"><button type="button" class="theme-dot' + (theme === t[0] ? " on" : "") + '" data-action="theme" data-theme="' + t[0] + '" style="background:linear-gradient(125deg,var(--g1),var(--g2),var(--g3))" aria-label="' + t[1] + '"></button><div style="font-size:12.5px;color:var(--text2);margin-top:5px">' + t[1] + "</div></span>";
            }).join("") + "</div></section>" +
          '<section class="glass card danger-zone"><h2>清空全部数据</h2><p class="hint">会把 7 个模块的数据一次清光，先导出备份更稳妥。</p>' +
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

      /* ================= 操作 ================= */
      function currentPeriod(){
        var h = new Date().getHours();
        return h < 12 ? "上午" : (h < 18 ? "下午" : "晚上");
      }
      function doSoftDelete(action, id){
        var map = { "todo-del":"todos", "memo-del":"memos", "workout-del":"workouts", "meal-del":"meals", "sleep-del":"sleeps", "game-del":"games", "note-del":"notes", "info-del":"infos", "res-del":"resources" };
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
        var keys = ["todos","memos","workouts","templates","meals","games","notes","infos","resources"];
        var b = blankData(), found = 0;
        for(var i = 0; i < keys.length; i++){
          var k = keys[i];
          if(data[k] !== undefined){
            if(!Array.isArray(data[k])) return null;
            b[k] = data[k]; found++;
          }
        }
        if(data.moods && typeof data.moods === "object" && !Array.isArray(data.moods)) b.moods = data.moods;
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
            { name:"priority", label:"优先级（选填）", type:"select", options:["P4","P3","P2","P1"], value:"P4" }
          ], "添加", function(d){
            if(!d.title) return;
            DB.todos.push({ id: uid(), title: d.title, period: d.period, priority: d.priority || "普通", date: d.date || todayStr(), done:false, createdAt: Date.now() });
            save(); render(); toast("已添加");
          });
          return;
        }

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
            save(); render(); toast("已保存");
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

        if(action === "sleep-add"){
          var wasCkS = checkinDoneToday();
          formModal("记录睡眠", [
            { name:"date", label:"日期（起床那天）", type:"date", value: todayStr(), required:true },
            { name:"bedtime", label:"就寝时间", type:"time", value:"23:00" },
            { name:"wakeTime", label:"起床时间", type:"time", value:"07:00" },
            { name:"durationHours", label:"睡眠时长（小时，0.5 一档）", type:"number", min:0, max:24, step:0.5, placeholder:"比如 7.5，不填就按上面时间算" },
            { name:"quality", label:"睡得怎么样", type:"select", options:["很好","一般","不好"], value:"很好" }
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
            '<p>当前数据版本：<b>' + dataVersion() + '</b>，共 36 条竞赛 / 考研 / 保研信息 + 151 条「取景框看世界」视频 + 154 条学习资料，每条都标了更新日期。</p>' +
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
          save(); render(); toast("内置信息已全部恢复（竞赛 / 考研 / 保研 + 取景框看世界视频）"); });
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
         规则：36 条文字信息（seed-info-序号）+ 151 条「取景框看世界」视频（seed-video-序号）
         都是内置参考内容，按固定 id 管理，共用同一套自动补齐 / 永久删除不复活机制。
         每次打开、清空数据、导入备份、恢复快照后都会自动补齐缺失的内置条目，
         不再用一次性标记拦截——旧逻辑只要标记被写上、数据却被清空/导入/恢复弄丢，
         内容就永远回不来，这正是「竞赛信息平台内容丢失」的原因。
         用户自己添加的条目永远不动；用户明确永久删除的内置条目会记入
         settings.seedInfoDismissed，不自动复活，信息页有「恢复内置信息」可一键找回。
         所有条目截止时间一律留空，时间只写在简介里并注明以官网通知为准。 */
      /* SEED_INFOS 已拆到 seeds.js（懒加载） */
      /* 「取景框看世界」视频种子（B站 UID 40427625，2026-12-03 逐条核实为本人投稿，共 151 条；
         c=分类 t=标题 bv=BV号 d=发布日期 dur=时长 p=播放量 desc=简介（截前120字，空=UP主未填） cover=封面图地址。
         前 45 条保持旧版顺序不变（老用户已有条目不错位），其余 106 条按搜集文件顺序追加在后。） */
      /* SEED_VIDEOS 已拆到 seeds.js（懒加载） */
      /* 数据版本：种子内容（36 条文字信息 + 151 条视频）的发布日期，随每日重新发布一起更新 */
      /* 学习资料平台种子：154 条资料（考研真题 21 / 考研电子书 1 / 四六级真题 32 / 英语学习 4 / 名校期中期末试卷 22 / 专业试卷 48 / 大学资料 2 / 考证备考 6 / PPT模板 4 / 竞赛活动 3 / 求职就业 2 / 中学高考 3 / 纪录片 1 / 效率工具 5；PDF 直链 110、网页版 6、仓库/目录入口 3、网站 5、Word 直链 4、网盘 26），2026-12-04 逐条核实；夸克 26 条 2026-12-06 真机浏览器逐条验活 */
      /* SEED_RESOURCES 已拆到 seeds.js（懒加载） */
      /* 数据版本 已拆到 seeds.js（懒加载） */

      /* ---- 种子懒加载（seeds.js 只有 data.json 拉不到且本地库缺种子时才加载） ---- */
      var SEED_EXPECTED = { infos: 36, videos: 151, resources: 154 }; /* 内置种子条数；种子增减时同步改 */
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
            title: s.title, category: s.category, deadline: "",
            source: "助手搜集 · " + s.source, link: s.link, note: s.note,
            status: "未看", createdAt: base - idx * 1000, updated: dataVersion()
          });
          added++;
        });
        SEED_VIDEOS.forEach(function(s, idx){
          var id = "seed-video-" + (idx + 1);
          if(existing[id] || dismissed.indexOf(id) >= 0) return;
          DB.infos.push({
            id: id, seed: true, video: true, bvid: s.bv,
            title: s.t, category: s.c, deadline: "",
            source: "取景框看世界 · B站",
            link: "https://www.bilibili.com/video/" + s.bv,
            note: "", pubdate: s.d, dur: s.dur, plays: s.p,
            desc: s.desc, cover: s.cover,
            status: "未看", createdAt: base - 100000 - idx * 1000, updated: dataVersion()
          });
          added++;
        });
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
          DB.news.push({ id: s.id, date: s.date, title: s.title, source: s.source, summary: s.summary });
          added++;
        });
        return added;
      }
      function missingSeedCount(){
        if(typeof SEED_INFOS === "undefined" || typeof SEED_VIDEOS === "undefined") return 0;
        var live = {};
        (DB.infos || []).forEach(function(i){ if(!i.deleted_at) live[i.id] = true; });
        var n = 0;
        SEED_INFOS.forEach(function(s, idx){ if(!live["seed-info-" + (idx + 1)]) n++; });
        SEED_VIDEOS.forEach(function(s, idx){ if(!live["seed-video-" + (idx + 1)]) n++; });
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
          /* v25 每日快讯：data.json 的 news 数组整批替换 DB.news（快讯无用户状态，可整批换；空数组不覆盖，避免坏数据清空快讯） */
          if(Array.isArray(data.news) && data.news.length){
            var news = data.news.filter(function(x){ return x && typeof x.id === "string" && idOk.test(x.id) && x.title && x.date; })
              .map(function(x){ return { id: String(x.id), date: String(x.date), title: String(x.title), source: String(x.source || ""), summary: String(x.summary || "") }; });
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
          __bootRendered = true;
        });
      })();
window.__appBooted = true;
