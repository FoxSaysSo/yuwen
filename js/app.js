/* ===== 交互：搜索建议 / 动态滚动 / 菜单 / 登录浮层 ===== */
(function () {
  "use strict";

  /* ---------- 卷库索引（来自真题数据，供全站搜索） ---------- */
  var PAPERS = (window.TIKU_INDEX || []).map(function (x) {
    return { id: x.id, year: x.year, name: x.label, provinces: x.provinces || [] };
  });
  var PROVINCE_OF = {};
  PAPERS.forEach(function (p) {
    if (!PROVINCE_OF[p.name]) PROVINCE_OF[p.name] = p.provinces.join("/");
  });

  /* ---------- 全局搜索 ---------- */
  var input = document.getElementById("searchInput");
  var panel = document.getElementById("searchPanel");
  var selIdx = -1;

  function match(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    return PAPERS.filter(function (p) {
      var hay = (p.year + " " + p.name + " " + p.provinces.join(" ")).toLowerCase();
      return hay.indexOf(q) > -1;
    }).slice(0, 8);
  }

  function render(items) {
    if (!items.length) {
      panel.innerHTML = '<div class="search-empty">未找到相关试卷，试试"2025"或"北京"</div>';
    } else {
      panel.innerHTML = items.map(function (p, i) {
        return '<a href="#" data-i="' + i + '"><span class="sp-year">' + p.year +
          '</span><span>' + p.name + '</span><span class="dd-note">查看真题 →</span></a>';
      }).join("");
    }
    panel.classList.add("open");
    selIdx = -1;
  }

  if (input && panel) {
  input.addEventListener("input", function () { render(match(input.value)); });
  input.addEventListener("focus", function () { if (input.value) render(match(input.value)); });
  input.addEventListener("keydown", function (e) {
    var links = panel.querySelectorAll("a");
    if (!links.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); selIdx = (selIdx + 1) % links.length; }
    else if (e.key === "ArrowUp") { e.preventDefault(); selIdx = (selIdx - 1 + links.length) % links.length; }
    else if (e.key === "Enter" && selIdx > -1) { e.preventDefault(); links[selIdx].click(); return; }
    else return;
    links.forEach(function (a, i) { a.classList.toggle("sel", i === selIdx); });
  });
  panel.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (!a) return;
    e.preventDefault();
    var p = match(input.value)[+a.dataset.i];
    if (p) location.href = "tiku.html?paper=" + encodeURIComponent(p.id);
    panel.classList.remove("open");
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest("#search")) panel.classList.remove("open");
  });
  }
  /* ---------- 左侧动态循环滚动 ---------- */
  var list = document.getElementById("feedList");
  if (list) {
    /* 模拟学友昵称池：中文/字母/数字/符号混合，长短不一 */
    var NAME_POOL = [
      "清欢", "子衿", "阿狐", "望舒", "知远",
      "晚风轻拾", "雾岛听风", "半盏清茶", "南山拾秋", "柠檬不酸",
      "云边小卖部", "纸飞机航线", "爱吃鱼的狐", "江南烟雨客", "熬夜冠军",
      "FoxyReader", "MoonRiver", "StudyingFox", "NightOwl", "RainCheck",
      "Ahu2026", "NJ0618", "sugar_95", "Koala_88", "W2028冲鸭",
      "阿泽_zz", "小满_2027", "喵呜_Miao", "V哥不改名", "栗子酱",
      "夜航星✨", "*QingFeng*", "🐟咸鱼翻身", "打工人·小北", "无笔画-灵犀",
      "一只在书页里迷路的狐狸", "每天都在背《逍遥游》的同学", "北纬三十九度半的月亮"
    ];
    var FEED_ACTS = [
      function(t){ return "完成了《" + t + "》"; },
      function(t){ return "完成了《" + t + "》"; },
      function(t){ return "累计完成 " + (3+Math.floor(Math.random()*20)) + " 套，进入前 " + (50+Math.floor(Math.random()*450)); },
      function(t){ return "累计完成 " + (3+Math.floor(Math.random()*20)) + " 套，排名上升 " + (10+Math.floor(Math.random()*80)) + " 位"; },
      function(t){ return "获得福利：作文精批 " + (1+Math.floor(Math.random()*2)) + " 次"; },
      function(t){ return "获得福利：模考诊断 " + (1+Math.floor(Math.random()*2)) + " 次"; },
      function(t){ return "获得福利：公开课旁听券 " + (1+Math.floor(Math.random()*2)) + " 张"; },
      function(t){ return "连续打卡 " + (7+Math.floor(Math.random()*30)) + " 天"; }
    ];
    var FEED_PAPERS = ["2026 · 新课标Ⅰ卷", "2026 · 新课标Ⅱ卷", "2025 · 新课标Ⅰ卷", "2025 · 北京卷",
      "2024 · 北京卷", "2024 · 上海卷", "2024 · 天津卷", "2023 · 全国甲卷", "2023 · 北京卷",
      "2023 · 上海春考", "2022 · 浙江卷", "2022 · 新高考Ⅰ卷"];
    /* 隐私脱敏：默认只露出前2个字符和后2个字符；短昵称各露1个 */
    function maskName(n) {
      var len = n.length;
      if (len <= 3) return n.charAt(0) + "****";
      if (len === 4) return n.slice(0,1) + "****" + n.slice(3);
      return n.slice(0,2) + "****" + n.slice(-2);
    }
    /* 随机抽 12 条，不重复 */
    var pool = NAME_POOL.slice();
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    var picks = pool.slice(0, 12);
    var html = "";
    picks.forEach(function(name) {
      var act;
      if (name.indexOf("完成") > -1 || Math.random() < 0.5) {
        act = FEED_ACTS[Math.floor(Math.random()*2)](FEED_PAPERS[Math.floor(Math.random()*FEED_PAPERS.length)]);
      } else {
        act = FEED_ACTS[2 + Math.floor(Math.random()*(FEED_ACTS.length-2))](name);
      }
      html += "<li><b>" + maskName(name) + "</b> " + act + "</li>";
    });
    list.innerHTML = html + html; // 复制一份实现无缝循环
    list.classList.add("animate");
  }

  /* ---------- 移动端菜单 ---------- */
  var toggle = document.getElementById("menuToggle");
  var menu = document.getElementById("menu");
  if (toggle && menu) toggle.addEventListener("click", function () { menu.classList.toggle("open"); });

  /* ---------- 登录浮层 ---------- */
  var mask = document.getElementById("loginModal");
  var loginBtn = document.getElementById("loginBtn");
  var loginClose = document.getElementById("loginClose");
  if (mask && loginBtn && loginClose) {
    loginBtn.addEventListener("click", function () { mask.hidden = false; });
    loginClose.addEventListener("click", function () { mask.hidden = true; });
    mask.addEventListener("click", function (e) { if (e.target === mask) mask.hidden = true; });
  }
  /* ---------- 门主文章：复制链接 ---------- */
  var toast = document.getElementById("toast");
  var toastTimer = null;
  document.querySelectorAll(".copy-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var link = btn.getAttribute("data-link");
      function done() {
        toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toast.classList.remove("show"); }, 1800);
        var old = btn.textContent;
        btn.textContent = "已复制";
        setTimeout(function () { btn.textContent = old; }, 1500);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(done, done);
      } else {
        var ta = document.createElement("textarea");
        ta.value = link; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta); done();
      }
    });
  });
  /* ---------- 轮播 banner：自动跳转 + 左右箭头 + 小圆点 ---------- */
  document.querySelectorAll(".carousel").forEach(function (car) {
    var track = car.querySelector(".slides");
    var n = track.children.length;
    var dotsBox = car.querySelector(".car-dots");
    var idx = 0, timer = null;

    for (var i = 0; i < n; i++) {
      var d = document.createElement("button");
      d.className = "car-dot" + (i === 0 ? " on" : "");
      d.setAttribute("aria-label", "第 " + (i + 1) + " 张");
      (function (k) { d.addEventListener("click", function () { go(k); reset(); }); })(i);
      dotsBox.appendChild(d);
    }

    function go(i) {
      idx = (i + n) % n;
      track.style.transform = "translateX(-" + idx * 100 + "%)";
      dotsBox.querySelectorAll(".car-dot").forEach(function (dot, k) {
        dot.classList.toggle("on", k === idx);
      });
    }
    function reset() {
      clearInterval(timer);
      timer = setInterval(function () { go(idx + 1); }, 5000);
    }

    car.querySelector(".car-prev").addEventListener("click", function () { go(idx - 1); reset(); });
    car.querySelector(".car-next").addEventListener("click", function () { go(idx + 1); reset(); });
    car.addEventListener("mouseenter", function () { clearInterval(timer); });
    car.addEventListener("mouseleave", reset);

    /* 触屏左右滑动 */
    var sx = null;
    car.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    car.addEventListener("touchend", function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) { go(idx + (dx < 0 ? 1 : -1)); reset(); }
      sx = null;
    }, { passive: true });

    reset();
  });
})();
