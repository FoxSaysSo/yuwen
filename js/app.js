/* ===== 交互：搜索建议 / 动态滚动 / 菜单 / 登录浮层 ===== */
(function () {
  "use strict";

  /* ---------- 虚拟卷库索引（仅用于搜索演示，正式接入时由数据层提供） ---------- */
  var PAPERS = [
    { year: 2026, name: "新课标Ⅰ卷" }, { year: 2026, name: "新课标Ⅱ卷" },
    { year: 2025, name: "新课标Ⅰ卷" }, { year: 2025, name: "新课标Ⅱ卷" }, { year: 2025, name: "北京卷" },
    { year: 2024, name: "新课标Ⅰ卷" }, { year: 2024, name: "新课标Ⅱ卷" }, { year: 2024, name: "北京卷" },
    { year: 2024, name: "上海卷" }, { year: 2024, name: "全国甲卷" },
    { year: 2023, name: "新课标Ⅰ卷" }, { year: 2023, name: "新课标Ⅱ卷" }, { year: 2023, name: "北京卷" },
    { year: 2023, name: "天津卷" }, { year: 2023, name: "上海卷" }, { year: 2023, name: "全国甲卷" },
    { year: 2022, name: "新高考Ⅰ卷" }, { year: 2022, name: "新高考Ⅱ卷" }, { year: 2022, name: "北京卷" },
    { year: 2022, name: "天津卷" }, { year: 2022, name: "上海卷" }, { year: 2022, name: "浙江卷" },
    { year: 2022, name: "全国甲卷" }, { year: 2022, name: "全国乙卷" }
  ];
  var PROVINCE_OF = {
    "新课标Ⅰ卷": "山东/广东/湖南/湖北/河北/江苏/福建/浙江/江西/安徽/河南",
    "新课标Ⅱ卷": "辽宁/重庆/海南/云南/吉林/黑龙江/山西/贵州/广西/甘肃/新疆",
    "北京卷": "北京", "天津卷": "天津", "上海卷": "上海",
    "全国甲卷": "四川/云南/贵州/西藏/广西", "全国乙卷": "河南/陕西/江西/甘肃",
    "新高考Ⅰ卷": "山东/广东/湖南/湖北/河北/江苏/福建", "新高考Ⅱ卷": "辽宁/重庆/海南",
    "浙江卷": "浙江"
  };

  /* ---------- 全局搜索 ---------- */
  var input = document.getElementById("searchInput");
  var panel = document.getElementById("searchPanel");
  var selIdx = -1;

  function match(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    return PAPERS.filter(function (p) {
      var hay = (p.year + " " + p.name + " " + (PROVINCE_OF[p.name] || "")).toLowerCase();
      return hay.indexOf(q) > -1;
    }).slice(0, 6);
  }

  function render(items) {
    if (!items.length) {
      panel.innerHTML = '<div class="search-empty">未找到相关试卷，试试"2025"或"北京"</div>';
    } else {
      panel.innerHTML = items.map(function (p, i) {
        return '<a href="#" data-i="' + i + '"><span class="sp-year">' + p.year +
          '</span><span>' + p.name + '</span><span class="dd-note">' +
          (PROVINCE_OF[p.name] || "").split("/")[0] + '</span></a>';
      }).join("");
    }
    panel.classList.add("open");
    selIdx = -1;
  }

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
    if (p) input.value = p.year + " · " + p.name;
    panel.classList.remove("open");
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest("#search")) panel.classList.remove("open");
  });

  /* ---------- 左侧动态循环滚动 ---------- */
  var list = document.getElementById("feedList");
  list.innerHTML += list.innerHTML; // 复制一份实现无缝循环
  list.classList.add("animate");

  /* ---------- 移动端菜单 ---------- */
  var toggle = document.getElementById("menuToggle");
  var menu = document.getElementById("menu");
  toggle.addEventListener("click", function () { menu.classList.toggle("open"); });

  /* ---------- 登录浮层 ---------- */
  var mask = document.getElementById("loginModal");
  document.getElementById("loginBtn").addEventListener("click", function () { mask.hidden = false; });
  document.getElementById("loginClose").addEventListener("click", function () { mask.hidden = true; });
  mask.addEventListener("click", function (e) { if (e.target === mask) mask.hidden = true; });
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
