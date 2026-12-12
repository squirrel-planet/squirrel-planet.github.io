/* 首屏滚动叙事动效。
   依赖 gsap + ScrollTrigger（本地 vendor 目录，defer 顺序在 app.js 之后）。
   一条 scrub 时间轴：标题缩小并向左上迁移 → 文字内容替换 → 文案组与终端依次展开。 */

(function () {
  if (typeof window.gsap === "undefined" || typeof window.ScrollTrigger === "undefined") {
    return;
  }

  var gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger);
  var ScrollTrigger = window.ScrollTrigger;

  var head = document.getElementById("storyHead");
  var inner = document.querySelector(".story-inner");
  var layerA = document.getElementById("storyA");
  var layerB = document.getElementById("storyB");
  var sub = document.getElementById("storySub");
  var body = document.getElementById("storyBody");
  var terminal = document.getElementById("storyTerminal");
  var cue = document.getElementById("storyCue");
  var homeView = document.getElementById("home-view");

  if (!head || !inner || !layerA || !layerB || !body) {
    return;
  }

  var bodyBits = gsap.utils.toArray("#storyBody > *");
  var LINE_H = 1.02;          // 与 .story-line 的 line-height 一致
  var TITLE_RATIO = 0.58;     // 初始标题宽度占内容宽度的比例
  var END_RATIO = 0.26;       // 缩小后标题宽度占内容宽度的比例

  /* ---------- 按可用宽高动态计算字号 ---------- */
  function fitLines(nodes, maxWidth, maxHeight) {
    var sizes = [];
    var i;

    for (i = 0; i < nodes.length; i++) {
      nodes[i].style.fontSize = "100px";
      var w = nodes[i].offsetWidth || 1; // offsetWidth 不受 transform 影响
      sizes.push(100 * (maxWidth / w));
    }

    // 宽度算完后用高度兜底：整体等比压缩，保证不溢出
    var total = 0;
    for (i = 0; i < sizes.length; i++) {
      total += sizes[i] * LINE_H;
    }
    var k = total > maxHeight ? maxHeight / total : 1;

    for (i = 0; i < nodes.length; i++) {
      nodes[i].style.fontSize = (sizes[i] * k).toFixed(2) + "px";
    }
  }

  /* ---------- 计算初始居中位置与终态落点 ---------- */
  var M = { s: 1, x0: 0, y0: 0, x1: 0, y1: 0 };

  function measure() {
    if (!inner || !head) return;

    var innerW = inner.clientWidth;
    var innerH = inner.clientHeight;
    if (innerW <= 0 || innerH <= 0) return;

    // 标题块宽度先定下来，字号再由它撑满
    var textW = innerW * TITLE_RATIO;
    head.style.width = textW.toFixed(2) + "px";

    fitLines(gsap.utils.toArray(layerA.querySelectorAll("[data-fit]")), textW, innerH * 0.6);
    fitLines(gsap.utils.toArray(layerB.querySelectorAll("[data-fit]")), textW, innerH * 0.62);

    var hh = head.offsetHeight;          // layerB 绝对定位，不参与高度
    var endTitleH = layerB.offsetHeight; // 终态显示的是 layerB
    var bodyH = body.offsetHeight;
    var gap = 34;

    var s = END_RATIO / TITLE_RATIO;

    // 初始：居中
    M.x0 = (innerW - textW) / 2;
    M.y0 = (innerH - hh) / 2;

    // 终态：标题 + 文案组作为一整块，在内容区里垂直居中
    var blockH = endTitleH * s + gap + bodyH;
    var top = Math.max(0, (innerH - blockH) / 2);

    // origin 为 center，用中心位移把缩放后的左上角送到目标位置
    M.x1 = -(textW * (1 - s)) / 2;
    M.y1 = top + (hh * s) / 2 - hh / 2;
    M.s = s;

    // 文案组紧接在缩小后的标题下方
    body.style.top = (top + endTitleH * s + gap).toFixed(1) + "px";
  }

  /* ---------- 响应式 + 减少动效 ---------- */
  var mm = gsap.matchMedia();

  mm.add(
    {
      desktop: "(min-width: 901px)",
      mobile: "(max-width: 900px)",
      reduce: "(prefers-reduced-motion: reduce)"
    },
    function (ctx) {
      var conditions = ctx.conditions || {};
      var mobile = conditions.mobile;
      var reduce = conditions.reduce;

      // 静态终态：旧标题让位、新标题与文案组、终端全部就位
      function showFinal(animateTitle) {
        gsap.set(layerA, { autoAlpha: 0 });
        if (sub) gsap.set(sub, { autoAlpha: 0 });
        if (cue) gsap.set(cue, { autoAlpha: 0 });
        gsap.set(layerB, { autoAlpha: 1, y: 0 });
        gsap.set(bodyBits, { autoAlpha: 1, y: 0 });
        gsap.set(terminal, { autoAlpha: 1, x: 0 });
        if (animateTitle) {
          gsap.set(head, { x: M.x1, y: M.y1, scale: M.s });
        }
      }

      // 窄屏：品牌大标题常驻，用滚动淡入代替不做的 pin 叙事
      if (mobile) {
        var revealTargets = [head].concat(bodyBits);
        if (terminal) revealTargets.push(terminal);

        // 清掉宽屏时间轴留下的内联样式，交给 CSS 与滚动观察控制
        gsap.set(revealTargets, { clearProps: "opacity,visibility,transform" });
        gsap.set([layerA, layerB], { clearProps: "opacity,visibility,transform" });
        if (sub) gsap.set(sub, { clearProps: "opacity,visibility,transform" });
        if (cue) gsap.set(cue, { clearProps: "opacity,visibility,transform" });

        function revealAll() {
          revealTargets.forEach(function (el) { el.classList.add("is-revealed"); });
        }

        if (reduce || !("IntersectionObserver" in window)) {
          revealAll();
          return;
        }

        inner.classList.add("story-reveal-armed");

        var revealObserver = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-revealed");
              revealObserver.unobserve(entry.target);
            }
          });
        }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });

        revealTargets.forEach(function (el) { revealObserver.observe(el); });

        return function () {
          revealObserver.disconnect();
          inner.classList.remove("story-reveal-armed");
          revealTargets.forEach(function (el) { el.classList.remove("is-revealed"); });
        };
      }

      if (reduce) {
        measure();
        showFinal(true);
        return;
      }

      measure();

      gsap.set(layerB, { autoAlpha: 0, y: 120 });
      gsap.set(bodyBits, { autoAlpha: 0, y: 24 });
      gsap.set(terminal, { autoAlpha: 0, x: 110 });

      // 滚到文案组出现时，让终端从头重播一次
      var replayed = false;
      var replayBtn = document.querySelector("[data-terminal-replay]");

      var tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        scrollTrigger: {
          trigger: ".hero-narrative",
          start: "top top",
          end: "+=200%",
          scrub: 1,
          pin: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onRefreshInit: measure,
          onUpdate: function (self) {
            if (self.progress > 0.7 && !replayed) {
              replayed = true;
              if (replayBtn) replayBtn.click();
            } else if (self.progress < 0.12 && replayed) {
              replayed = false;
            }
          }
        }
      });

      tl.fromTo(head,
        { x: function () { return M.x0; }, y: function () { return M.y0; }, scale: 1 },
        { x: function () { return M.x1; }, y: function () { return M.y1; }, scale: function () { return M.s; }, duration: 1.4 },
        0)

        // 旧站副标题与滚动提示先让位
        .to(sub, { autoAlpha: 0, y: -14, duration: .3 }, .04)
        .to(cue, { autoAlpha: 0, duration: .2 }, .04)

        // 文字内容替换：旧标题上飞、新标题升入，位移错开避免叠字
        .to(layerA, { autoAlpha: 0, y: -120, duration: .24 }, .86)
        .to(layerB, { autoAlpha: 1, y: 0, duration: .26, immediateRender: false }, .98)

        // 终端滑入
        .to(terminal, { autoAlpha: 1, x: 0, duration: .7, ease: "power2.out" }, 1.02)

        // 文案组紧跟标题依次落位
        .to(bodyBits, { autoAlpha: 1, y: 0, duration: .42, stagger: .07 }, 1.12);
    }
  );

  /* ---------- 字体加载 / 视图切换后重新计算 ---------- */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      ScrollTrigger.refresh();
    });
  }

  window.addEventListener("load", function () {
    ScrollTrigger.refresh();
  });

  // 首页与文档视图来回切换时，pin 的尺寸基准会变，需要重算
  window.addEventListener("hashchange", function () {
    window.requestAnimationFrame(function () {
      if (!homeView || !homeView.hidden) {
        ScrollTrigger.refresh();
      }
    });
  });
})();
