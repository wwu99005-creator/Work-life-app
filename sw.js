/* Work-life App Service Worker — 20261206-1341-v23videolist.
   策略：导航（index.html）与 data.json 用 stale-while-revalidate（秒开 + 后台更新）；
   app.js / seeds.js / icons.js 同样 SWR；version.json 永远走网络。
   注意：推送新版后，用户下次打开先看到缓存旧版，version.json 比对会弹“发现新版本”横幅，点刷新即到新版。 */
var SW_VERSION = "20261206-1341-v23videolist";
var CORE_CACHE = "wlapp-core-" + SW_VERSION;
var DATA_CACHE = "wlapp-data-" + SW_VERSION;

self.addEventListener("install", function(e){
  self.skipWaiting();
  /* 预缓存核心文件与 data.json：第一次打开就装好，第二次打开直接走缓存 */
  e.waitUntil(
    caches.open(CORE_CACHE).then(function(cache){
      return Promise.all(["./", "index.html", "app.js", "seeds.js", "icons.js"].map(function(u){
        return cache.add(u).catch(function(){});
      }));
    }).then(function(){
      return caches.open(DATA_CACHE).then(function(cache){
        return cache.add("work-life-app-data.json").catch(function(){});
      });
    })
  );
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){
        return k.indexOf("wlapp-") === 0 && k !== CORE_CACHE && k !== DATA_CACHE;
      }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

function swr(request, cacheName){
  return caches.open(cacheName).then(function(cache){
    return cache.match(request).then(function(cached){
      var net = fetch(request).then(function(res){
        if(res && res.ok) cache.put(request, res.clone());
        return res;
      }).catch(function(){ return cached; });
      return cached || net;
    });
  });
}

self.addEventListener("fetch", function(e){
  var url = new URL(e.request.url);
  if(url.origin !== location.origin) return;
  if(url.pathname.endsWith("version.json")) return; /* 版本号永远走网络 */
  /* 强制刷新时直接走网络，写缓存完成后再返回（供“发现新版本”横幅的刷新按钮用） */
  if(e.request.cache === "reload" || e.request.cache === "no-store"){
    e.respondWith(fetch(e.request).then(function(res){
      if(res && res.ok){
        var copy = res.clone();
        var name = url.pathname.indexOf("work-life-app-data.json") >= 0 ? DATA_CACHE : CORE_CACHE;
        return caches.open(name).then(function(cache){ return cache.put(e.request, copy); }).then(function(){ return res; });
      }
      return res;
    }).catch(function(){ return caches.match(e.request); }));
    return;
  }
  if(e.request.mode === "navigate" || url.pathname.endsWith("index.html")){
    e.respondWith(swr(e.request, CORE_CACHE));
    return;
  }
  if(url.pathname.indexOf("work-life-app-data.json") >= 0){
    e.respondWith(swr(e.request, DATA_CACHE));
    return;
  }
  if(/\.(js|css|png|jpg|jpeg|webp|ico|svg|json)$/.test(url.pathname)){
    e.respondWith(swr(e.request, CORE_CACHE));
    return;
  }
  e.respondWith(fetch(e.request).then(function(res){
    if(res && res.ok){
      var copy = res.clone();
      caches.open(CORE_CACHE).then(function(cache){ cache.put(e.request, copy); });
    }
    return res;
  }).catch(function(){ return caches.match(e.request); }));
});
