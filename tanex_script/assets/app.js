// Tanex Script 官网交互脚本。
// 原生 JavaScript：无框架、无 TypeScript、无构建步骤。
(function () {
  'use strict';

  var DATA = window.TANEX_DATA;
  if (!DATA || !DATA.docs || !DATA.site) {
    console.error('Tanex Script 数据文件加载失败');
    return;
  }

  var docsData = DATA.docs;
  var site = DATA.site;
  var reference = site.reference;

  var reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function icon(paths, size, extra) {
    return '<svg xmlns="' + SVG_NS + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"' + (extra ? ' class="' + extra + '"' : '') + '>' + paths + '</svg>';
  }

  var ICON = {
    check: icon('<path d="M20 6 9 17l-5-5"></path>', 14),
    close: icon('<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>', 14),
    search: icon('<circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path>', 15, 'docs-search-icon'),
    book: icon('<path d="M12 7v14"></path><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path>', 15),
    file: icon('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path><path d="M14 2v5h5"></path><path d="M9 13h6"></path><path d="M9 17h6"></path>', 16, 'doc-card-icon'),
    arrowLeft: icon('<path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path>', 15),
    arrowRight: icon('<path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path>', 15),
    arrowUpRight: icon('<path d="M7 7h10v10"></path><path d="M7 17 17 7"></path>', 13),
    chevronDown: icon('<path d="m6 9 6 6 6-6"></path>', 16),
    chevronUp: icon('<path d="m18 15-6-6-6 6"></path>', 16),
    pause: icon('<rect x="14" y="4" width="4" height="16" rx="1"></rect><rect x="6" y="4" width="4" height="16" rx="1"></rect>', 15),
    play: icon('<path d="m6 3 14 9-14 9V3Z"></path>', 15)
  };

  // 复制与提示。
  async function copyText(text) {
    try {
      if (location.protocol !== 'file:' && window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      // 安全上下文不可用时回退到 textarea。
    }
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (error) {
      return false;
    }
  }

  var toastTimer = 0;

  function showToast(text) {
    var root = $('#toast-root');
    if (!root) return;
    root.innerHTML = '<div class="toast" role="status" aria-live="polite">' + esc(text) + '</div>';
    var inner = root.firstElementChild;
    if (!reduced && inner && inner.animate) {
      inner.animate([
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: 180, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      root.innerHTML = '';
    }, 1800);
  }

  function flashCopied(button) {
    var original = button.innerHTML;
    var hasText = button.textContent.trim().length > 0;
    button.innerHTML = ICON.check + (hasText ? '<span>已复制</span>' : '');
    window.setTimeout(function () {
      button.innerHTML = original;
    }, 1200);
  }

  function textFromSource(source) {
    if (!source) return '';
    if (source.hasAttribute('data-copy-lines')) {
      return $$('.line, .code-line', source).map(function (line) {
        var text = $('.code-text', line);
        return text ? text.textContent : line.textContent;
      }).join('\n');
    }
    return source.textContent;
  }

  function findNearbyCode(button) {
    var node = button.parentElement;
    for (var i = 0; i < 6 && node; i += 1) {
      var code = $('code', node);
      if (code && code.textContent.trim()) return code.textContent;
      node = node.parentElement;
    }
    return '';
  }

  document.addEventListener('click', async function (event) {
    var button = event.target.closest ? event.target.closest('button[data-copy], button[data-copy-from], button[data-copy-nearby]') : null;
    if (!button) return;

    var text = '';
    if (button.hasAttribute('data-copy')) {
      text = button.getAttribute('data-copy') || '';
    } else if (button.hasAttribute('data-copy-from')) {
      text = textFromSource($(button.getAttribute('data-copy-from')));
    } else {
      text = findNearbyCode(button);
    }

    if (!text) return;
    var ok = await copyText(text);
    if (!ok) return;
    showToast(button.getAttribute('data-toast') || '已复制');
    flashCopied(button);
  });

  // 顶栏、移动端菜单与阅读进度。
  var header = $('#site-header');
  var activeSection = '';

  function updateHeaderBorder() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  }

  function setActiveSection(id, docsActive) {
    activeSection = id;
    if (!header) return;
    $$('.main-nav .nav-link', header).forEach(function (link) {
      var href = link.getAttribute('href') || '';
      var on = !docsActive && href === '#' + id;
      link.classList.toggle('is-active', on);
    });
    $$('.docs-btn', header).forEach(function (link) {
      link.classList.toggle('is-active', docsActive);
    });
  }

  window.addEventListener('scroll', updateHeaderBorder, { passive: true });
  updateHeaderBorder();

  var mobileToggle = $('.nav-toggle');
  if (mobileToggle) {
    function closeMobileNav() {
      if (!header) return;
      header.classList.remove('nav-open');
      mobileToggle.setAttribute('aria-expanded', 'false');
    }
    mobileToggle.addEventListener('click', function () {
      var open = header.classList.toggle('nav-open');
      mobileToggle.setAttribute('aria-expanded', String(open));
    });
    $$('a', header).forEach(function (link) {
      link.addEventListener('click', closeMobileNav);
    });
    document.addEventListener('click', function (event) {
      if (!header || !header.classList.contains('nav-open')) return;
      if (event.target.closest('.site-header')) return;
      closeMobileNav();
    });
  }

  if ('IntersectionObserver' in window) {
    var sectionIds = ['demo', 'features', 'examples', 'reference-atlas', 'benchmarks', 'changelog', 'resources'];
    var headerObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) activeSection = entry.target.id;
      });
      setActiveSection(activeSection, parseRoute().page === 'docs');
    }, { rootMargin: '-40% 0px -55% 0px' });
    sectionIds.forEach(function (id) {
      var section = document.getElementById(id);
      if (section) headerObserver.observe(section);
    });
  }

  // 安装命令切换。
  var installIndex = 0;
  var installBoxes = $$('.install-box');

  function setInstallTab(index) {
    installIndex = index;
    var command = site.installCommands[site.installTabs[index].id];
    installBoxes.forEach(function (box) {
      $$('.tab', box).forEach(function (button, i) {
        var on = i === index;
        button.setAttribute('aria-selected', String(on));
        button.classList.toggle('is-active', on);
      });
      var code = $('code', box);
      if (code) {
        code.textContent = command;
        if (!reduced && code.animate) {
          code.animate([
            { opacity: 0, filter: 'blur(3px)', transform: 'translateY(7px)' },
            { opacity: 1, filter: 'blur(0px)', transform: 'translateY(0)' }
          ], { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' });
        }
      }
    });
  }

  installBoxes.forEach(function (box) {
    $$('.tab', box).forEach(function (button, i) {
      button.addEventListener('click', function () {
        setInstallTab(i);
      });
    });
  });
  if (installBoxes.length) setInstallTab(installIndex);

  // 示例：切换、逐字输入、重播与复制。
  function highlightCode(text) {
    var re = /("(?:[^"\\]|\\.)*"?)|(\b\d+(?:\.\d+)?\b)|(=>|<=|>=|\$|[*+\-=<>{}();,\[\]])|\b(import|standard|if|while|for|cycle|none|true|false|and|or|not|new|public|private|to_string|output)\b/g;
    var out = '';
    var last = 0;
    var match;
    while ((match = re.exec(text)) !== null) {
      out += esc(text.slice(last, match.index));
      var cls = match[1] ? 'tok-string' : match[2] ? 'tok-number' : match[3] ? 'tok-operator' : 'tok-keyword';
      out += '<span class="' + cls + '">' + esc(match[0]) + '</span>';
      last = re.lastIndex;
    }
    return out + esc(text.slice(last));
  }

  function setupExamples() {
    var section = $('#examples');
    if (!section) return;
    var tabs = $$('.example-tabs .tab', section);
    var view = $('[data-example-view]', section);
    var codePanel = $('[data-example-code]', section);
    var fileLabel = $('[data-example-file]', section);
    var labelText = $('[data-example-label]', section);
    var noteText = $('[data-example-note]', section);
    var copyButton = $('[data-example-copy]', section);
    var items = site.examples;
    if (!tabs.length || !view || !codePanel) return;

    var current = 0;
    var runToken = 0;
    var timer = 0;

    function paint(text, caret) {
      view.innerHTML = highlightCode(text) + (caret ? '<span class="caret-blink">▌</span>' : '');
    }

    function typeCode(token) {
      window.clearTimeout(timer);
      var item = items[current];
      if (fileLabel) fileLabel.textContent = item.file;
      if (labelText) labelText.textContent = item.label;
      if (noteText) noteText.textContent = item.note;
      if (reduced) {
        paint(item.code, false);
        return;
      }
      var typed = 0;
      paint('', true);
      window.setTimeout(function tick() {
        if (token !== runToken) return;
        typed = Math.min(item.code.length, typed + 2);
        var chunk = item.code.slice(typed - 2, typed);
        paint(item.code.slice(0, typed), typed < item.code.length);
        if (typed < item.code.length) {
          timer = window.setTimeout(tick, chunk.indexOf('\n') >= 0 ? 46 : 14);
        }
      }, 180);
    }

    function select(index) {
      current = index;
      runToken += 1;
      tabs.forEach(function (button, i) {
        var on = i === index;
        button.setAttribute('aria-selected', String(on));
        button.classList.toggle('is-active', on);
      });
      typeCode(runToken);
    }

    tabs.forEach(function (button, i) {
      button.addEventListener('click', function () {
        select(i);
      });
    });

    var replay = $('[data-example-replay]', section);
    if (replay) {
      replay.addEventListener('click', function () {
        runToken += 1;
        typeCode(runToken);
      });
    }

    codePanel.addEventListener('click', function (event) {
      if (event.target.closest('button')) return;
      window.clearTimeout(timer);
      runToken += 1;
      paint(items[current].code, false);
    });

    if (copyButton) {
      copyButton.addEventListener('click', async function () {
        var ok = await copyText(items[current].code);
        if (!ok) return;
        showToast('已复制：' + items[current].file);
        flashCopied(copyButton);
      });
    }

    if ('IntersectionObserver' in window) {
      var seen = false;
      var observer = new IntersectionObserver(function (entries) {
        if (seen) return;
        if (entries.some(function (entry) { return entry.isIntersecting; })) {
          seen = true;
          observer.disconnect();
          typeCode(runToken);
        }
      }, { threshold: 0.15 });
      observer.observe(section);
      window.setTimeout(function () {
        if (!seen) {
          seen = true;
          observer.disconnect();
          typeCode(runToken);
        }
      }, 1500);
    } else {
      typeCode(runToken);
    }
  }

  setupExamples();

  // 终端演示。
  function setupTerminal() {
    var body = $('[data-terminal]');
    if (!body) return;
    var lines = $('.terminal-lines', body);
    if (!lines) return;
    var controls = $('[data-terminal-controls]');
    var replay = $('[data-terminal-replay]');
    var sessions = site.terminalScript.sessions;
    var timing = site.terminalScript.TIMING;
    var spinnerFrames = site.terminalScript.SPINNER_FRAMES;
    var tones = {
      text: 'tone-text',
      muted: 'tone-muted',
      faint: 'tone-faint',
      signal: 'tone-signal',
      add: 'tone-add',
      del: 'tone-del',
      warn: 'tone-warn',
      info: 'tone-info'
    };
    var promptHtml = '<span class="tone-muted">~/work/ledgerline</span><span class="tone-signal"> (main) </span><span class="tone-text">$ </span>';
    var caretHtml = '<span class="caret-blink caret-block"></span>';
    var sessionIndex = 0;
    var playing = true;
    var inView = false;
    var started = false;
    var token = 0;

    function makeCmd(text, typing) {
      var row = document.createElement('div');
      row.className = 'term-line term-cmd';
      var pre = document.createElement('span');
      pre.className = 'term-pre';
      pre.innerHTML = promptHtml + '<span data-cmd-text class="tone-text"></span>' + (typing ? caretHtml : '');
      $('[data-cmd-text]', pre).textContent = text;
      row.appendChild(pre);
      return row;
    }

    function makeOut(parts) {
      var row = document.createElement('div');
      row.className = 'term-line term-out';
      var list = parts && parts.length ? parts : [{ t: '', tone: 'text' }];
      var lead = (list[0].t.match(/^ */) || [''])[0].length + 2;
      row.style.paddingLeft = lead + 'ch';
      row.style.textIndent = '-' + lead + 'ch';
      list.forEach(function (part) {
        var span = document.createElement('span');
        span.className = tones[part.tone] || 'tone-text';
        span.textContent = part.t;
        row.appendChild(span);
      });
      return row;
    }

    function makeSpin(frame, text) {
      var row = document.createElement('div');
      row.className = 'term-line term-spin tone-muted';
      row.innerHTML = '<span class="tone-signal"></span><span></span>';
      row.firstElementChild.textContent = frame;
      row.lastElementChild.textContent = text;
      return row;
    }

    function scrollEnd() {
      body.scrollTop = body.scrollHeight;
    }

    async function wait(ms, runToken) {
      var left = ms;
      while (left > 0) {
        if (runToken !== token) throw new Error('terminal-cancelled');
        if (!playing || !inView || document.hidden) {
          await sleep(80);
          continue;
        }
        var slice = Math.min(50, left);
        await sleep(slice);
        left -= slice;
      }
    }

    function renderStatic() {
      token += 1;
      lines.innerHTML = '';
      sessions[sessionIndex].steps.forEach(function (step) {
        if (step.kind === 'cmd') lines.appendChild(makeCmd(step.text, false));
        else if (step.kind === 'spin') lines.appendChild(makeSpin(spinnerFrames[0], step.text || ''));
        else lines.appendChild(makeOut(step.parts));
      });
      scrollEnd();
    }

    async function run() {
      var runToken = ++token;
      try {
        while (true) {
          var session = sessions[sessionIndex];
          lines.innerHTML = '';
          scrollEnd();

          for (var i = 0; i < session.steps.length; i += 1) {
            var step = session.steps[i];
            if (step.kind === 'cmd') {
              var row = makeCmd('', true);
              var textNode = $('[data-cmd-text]', row);
              lines.appendChild(row);
              for (var c = 1; c <= step.text.length; c += 1) {
                if (runToken !== token) return;
                textNode.textContent = step.text.slice(0, c);
                scrollEnd();
                await wait(timing.perChar, runToken);
              }
              textNode.parentNode.removeChild(textNode.nextElementSibling);
              await wait(timing.afterCommand, runToken);
            } else if (step.kind === 'spin') {
              var spinRow = makeSpin(spinnerFrames[0], step.text || '');
              lines.appendChild(spinRow);
              var frames = Math.round(timing.spinnerTotal / timing.spinnerFrame);
              for (var f = 0; f < frames; f += 1) {
                spinRow.firstElementChild.textContent = spinnerFrames[f % spinnerFrames.length];
                scrollEnd();
                await wait(timing.spinnerFrame, runToken);
              }
              if (step.result) {
                lines.appendChild(makeOut(step.result.parts || [{ t: step.result, tone: 'text' }]));
              }
              await wait(180, runToken);
            } else {
              lines.appendChild(makeOut(step.parts));
              scrollEnd();
              await wait(timing.perLine, runToken);
            }
          }

          await wait(timing.restartWait, runToken);
          body.classList.add('is-fading');
          await wait(timing.fade, runToken);
          if (runToken !== token) return;
          sessionIndex = (sessionIndex + 1) % sessions.length;
          body.classList.remove('is-fading');
        }
      } catch (error) {
        if (error.message !== 'terminal-cancelled') console.error(error);
      }
    }

    if (!reduced && controls && replay) {
      var pause = document.createElement('button');
      pause.type = 'button';
      pause.setAttribute('aria-label', '暂停演示');
      pause.className = 'icon-btn';
      pause.innerHTML = ICON.pause;
      controls.insertBefore(pause, replay);
      pause.addEventListener('click', function () {
        playing = !playing;
        pause.setAttribute('aria-label', playing ? '暂停演示' : '继续演示');
        pause.innerHTML = playing ? ICON.pause : ICON.play;
      });
    }

    if (replay) {
      replay.addEventListener('click', function () {
        if (reduced) {
          sessionIndex = (sessionIndex + 1) % sessions.length;
          renderStatic();
        } else {
          sessionIndex = 0;
          run();
        }
      });
    }

    if (reduced) {
      renderStatic();
      return;
    }

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          inView = entry.isIntersecting;
          if (inView && !started) {
            started = true;
            run();
          }
        });
      }, { threshold: 0.2 });
      observer.observe(body);
    } else {
      inView = true;
      run();
    }
  }

  setupTerminal();

  // 常见问题：用高度动画替代原生 <details> 的瞬间开合。
  function setupFaq() {
    var items = $$('.faq-item');
    if (!items.length) return;

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    items.forEach(function (item) {
      var summary = item.querySelector('summary');
      var answer = item.querySelector('.faq-answer');
      if (!summary || !answer) return;

      var isOpen = item.open;

      summary.addEventListener('click', function (event) {
        event.preventDefault();

        var gsap = window.gsap;
        // 没有 GSAP 或用户要求减少动效时，退回原生开合
        if (!gsap || reduce) {
          item.open = !item.open;
          isOpen = item.open;
          return;
        }

        isOpen = !isOpen;

        var icon = summary.querySelector('.icon');
        var padBottom = parseFloat(window.getComputedStyle(answer).paddingBottom) || 0;

        // <details> 关闭时内容仍保有布局，offsetHeight 不为 0，
        // 因此展开的起点要按状态判定，不能取测量值。
        var tweening = gsap.isTweening(answer);
        var liveH = tweening ? Number(gsap.getProperty(answer, 'height')) : null;

        gsap.killTweensOf(answer);
        gsap.set(answer, { overflow: 'hidden' });
        if (icon) {
          gsap.to(icon, { rotation: isOpen ? 180 : 0, duration: 0.3, ease: 'power2.out' });
        }

        if (isOpen) {
          item.open = true;
          // 先让浏览器按内容算出自然高度，再回到起点做动画
          gsap.set(answer, { height: 'auto', paddingBottom: padBottom });
          var target = answer.offsetHeight;
          var from = liveH !== null ? liveH : 0;

          gsap.set(answer, { height: from, paddingBottom: 0, opacity: 1 });
          gsap.to(answer, {
            height: target,
            paddingBottom: padBottom,
            opacity: 1,
            duration: 0.34,
            ease: 'power2.out',
            onComplete: function () {
              gsap.set(answer, { clearProps: 'height,overflow,paddingBottom,opacity' });
            }
          });
        } else {
          gsap.set(answer, { height: liveH !== null ? liveH : answer.offsetHeight });
          gsap.to(answer, {
            height: 0,
            paddingBottom: 0,
            opacity: 0,
            duration: 0.26,
            ease: 'power2.in',
            onComplete: function () {
              item.open = false;
              gsap.set(answer, { clearProps: 'height,overflow,paddingBottom,opacity' });
            }
          });
        }
      });
    });
  }

  setupFaq();

  // 速查面板。
  function docLink(file, label) {
    return '<a class="doc-link" href="' + esc(docsHref(file)) + '">' + esc(label) + ICON.arrowUpRight + '</a>';
  }

  function atlasPanel(active) {
    if (active === 0) {
      var groups = reference.TYPE_GROUPS.map(function (group) {
        var items = group.items.map(function (item) {
          return '<div class="atlas-item"><p class="atlas-item-name" title="' + esc(item.name) + '">' + esc(item.name) + '</p><p class="atlas-item-desc">' + esc(item.desc) + '</p></div>';
        }).join('');
        return '<div class="atlas-group"><div class="atlas-group-head"><h3>' + esc(group.label) + '</h3><span class="mono-faint">' + esc(group.hint) + '</span></div><div class="atlas-item-grid">' + items + '</div></div>';
      }).join('');
      return '<div class="stack">' + groups + docLink('reference/types.md', '阅读《类型系统》完整规范') + '</div>';
    }
    if (active === 1) {
      var modules = reference.LIBRARY_MODULES.map(function (mod) {
        return '<a class="atlas-module" href="' + esc(docsHref(mod.file)) + '"><div class="atlas-module-head"><span class="atlas-module-name">' + esc(mod.name) + '</span><span class="atlas-module-count">' + esc(mod.exports) + '</span></div><p class="atlas-item-desc">' + esc(mod.desc) + '</p><span class="atlas-module-more">查看模块 →</span></a>';
      }).join('');
      return '<div class="stack"><div class="atlas-item-grid atlas-item-grid-4">' + modules + '</div><p class="atlas-note">推荐显式命名引入：import "standard" = *std; —— 通过句柄访问，避免命名空间污染。</p><div class="atlas-links">' + docLink('library/index.md', '标准库参考总览') + docLink('reference/modules.md', '模块系统与路径解析') + '</div></div>';
    }
    if (active === 2) {
      var rules = reference.LEXICAL_RULES.map(function (rule, i) {
        return '<div class="atlas-rule' + (i % 2 ? ' is-alt' : '') + '"><span>' + esc(rule.key) + '</span><span>' + esc(rule.value) + '</span></div>';
      }).join('');
      var ops = reference.OPERATOR_LEVELS.map(function (row) {
        return '<tr><td>' + esc(row.level) + '</td><td>' + esc(row.ops) + '</td><td>' + esc(row.assoc) + '</td></tr>';
      }).join('');
      return '<div class="atlas-lexical"><div><h3 class="atlas-subtitle">词法约定</h3><div class="atlas-rule-box">' + rules + '</div></div><div><div class="atlas-group-head"><h3 class="atlas-subtitle">运算符优先级（高 → 低）</h3><span class="mono-faint">17 级</span></div><div class="atlas-table-box"><table class="atlas-table"><thead><tr><th>级</th><th>运算符</th><th>结合</th></tr></thead><tbody>' + ops + '</tbody></table></div></div><div class="atlas-links atlas-span">' + docLink('reference/lexical.md', '阅读《词法分析》与权威优先级表') + '</div></div>';
    }
    var commands = reference.CLI_COMMANDS.map(function (item) {
      return '<div class="atlas-command"><p>' + esc(item.cmd) + '</p><span>' + esc(item.desc) + '</span></div>';
    }).join('');
    var fileTypes = reference.FILE_TYPES.map(function (item) {
      return '<div class="atlas-command"><p><em>' + esc(item.ext) + '</em> ' + esc(item.name) + '</p><span>' + esc(item.desc) + '</span></div>';
    }).join('');
    return '<div class="atlas-cli"><div><h3 class="atlas-subtitle">常用命令</h3><div class="stack-sm">' + commands + '</div></div><div><h3 class="atlas-subtitle">文件后缀</h3><div class="stack-sm">' + fileTypes + '</div><div class="atlas-links">' + docLink('using/cmdline.md', '命令行参数完整参考') + docLink('using/compilation.md', '编译流程与产物') + '</div></div></div>';
  }

  function setupAtlas() {
    var section = $('#reference-atlas');
    if (!section) return;
    var tabs = $$('.atlas-tabs .tab', section);
    var panel = $('[data-atlas-panel]', section);
    if (tabs.length !== 4 || !panel) return;

    function select(index) {
      tabs.forEach(function (button, i) {
        var on = i === index;
        button.setAttribute('aria-selected', String(on));
        button.classList.toggle('is-active', on);
      });
      panel.innerHTML = atlasPanel(index);
    }

    tabs.forEach(function (button, i) {
      button.addEventListener('click', function () {
        select(i);
      });
    });
    select(0);
  }

  setupAtlas();

  // 基准图。
  function setupBenchmarks() {
    var section = $('#benchmarks');
    if (!section) return;
    var tabs = $$('.bench-tabs .tab', section);
    var panel = $('[data-bench-panel]', section);
    var tabsData = site.benchmarks.tabs;
    if (tabs.length !== 2 || !panel) return;
    var currentKey = tabsData[0].id;
    var hasRun = reduced;

    function panelHtml(key) {
      var data = site.benchmarks.data[key];
      var max = Math.max.apply(null, data.rows.map(function (row) { return row.value; }));
      var rows = data.rows.map(function (row) {
        var pct = Math.max(3, (row.value / max) * 100);
        return '<div class="bench-row"><div class="bench-label">' + (row.ours ? '<span class="bench-dot"></span>' : '') + '<span class="' + (row.ours ? 'is-ours' : '') + '">' + esc(row.label) + '</span></div><div class="bench-track"><div data-bench-fill data-pct="' + pct + '" class="bench-fill' + (row.ours ? ' is-ours' : '') + '"></div><span data-bench-num data-value="' + row.value + '" data-decimals="' + data.decimals + '" class="bench-num-mobile">0</span></div><div class="bench-num"><span data-bench-num data-value="' + row.value + '" data-decimals="' + data.decimals + '">0</span></div></div>';
      }).join('');
      return '<p class="bench-caption">' + esc(data.caption) + '</p><div class="bench-rows">' + rows + '</div>';
    }

    function animatePanel() {
      if (!hasRun) return;
      var fills = $$('[data-bench-fill]', panel);
      var nums = $$('[data-bench-num]', panel);
      window.requestAnimationFrame(function () {
        fills.forEach(function (fill, i) {
          fill.style.width = fill.getAttribute('data-pct') + '%';
          if (reduced) return;
          fill.style.transitionProperty = 'width';
          fill.style.transitionDuration = '1.1s';
          fill.style.transitionTimingFunction = 'cubic-bezier(.22,1,.36,1)';
          fill.style.transitionDelay = (i * 0.12) + 's';
        });
      });
      nums.forEach(function (num, i) {
        var value = Number(num.getAttribute('data-value'));
        var decimals = Number(num.getAttribute('data-decimals'));
        if (reduced) {
          num.textContent = value.toFixed(decimals);
          return;
        }
        var start = null;
        function step(now) {
          if (start === null) start = now + i * 120;
          var ratio = Math.min(1, Math.max(0, (now - start) / 1100));
          num.textContent = (value * ratio).toFixed(decimals);
          if (ratio < 1) window.requestAnimationFrame(step);
        }
        window.requestAnimationFrame(step);
      });
    }

    function select(index) {
      currentKey = tabsData[index].id;
      tabs.forEach(function (button, i) {
        var on = i === index;
        button.setAttribute('aria-selected', String(on));
        button.classList.toggle('is-active', on);
      });
      panel.innerHTML = panelHtml(currentKey);
      animatePanel();
    }

    tabs.forEach(function (button, i) {
      button.addEventListener('click', function () {
        select(i);
      });
    });
    select(0);

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        if (entries.some(function (entry) { return entry.isIntersecting; })) {
          hasRun = true;
          observer.disconnect();
          animatePanel();
        }
      }, { threshold: 0.35 });
      observer.observe(section);
    }
  }

  setupBenchmarks();

  // 更新记录展开。
  function setupChangelog() {
    var section = $('#changelog');
    if (!section) return;
    var toggle = $('[data-changelog-toggle]', section);
    var hiddenList = $('[data-changelog-hidden]', section);
    if (!toggle || !hiddenList) return;

    var entries = site.changelog.entries;
    var tags = {
      feat: 'tag-feat',
      fix: 'tag-fix',
      perf: 'tag-perf',
      breaking: 'tag-breaking'
    };

    function entryHtml(entry) {
      return '<li class="timeline-item"><span class="timeline-dot' + (entry.latest ? ' is-latest' : '') + '"></span><div class="timeline-head"><span class="timeline-version">' + esc(entry.version) + '</span>' + (entry.latest ? '<span class="latest-badge">最新</span>' : '') + '<span class="tag ' + (tags[entry.type] || tags.feat) + '">' + esc(entry.type) + '</span><span class="timeline-text">' + esc(entry.text) + '</span></div></li>';
    }

    hiddenList.innerHTML = entries.slice(4).map(entryHtml).join('');
    hiddenList.style.height = '0px';
    hiddenList.style.opacity = '0';
    hiddenList.style.overflow = 'hidden';
    hiddenList.style.transition = reduced ? 'none' : 'height .35s cubic-bezier(.22,1,.36,1), opacity .35s cubic-bezier(.22,1,.36,1)';

    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      var textNode = toggle.firstChild;
      if (textNode && textNode.nodeType === 3) {
        textNode.textContent = open ? site.changelog.lessLabel : site.changelog.moreLabel;
      }
      var svg = $('svg', toggle);
      if (svg) svg.outerHTML = open ? ICON.chevronUp : ICON.chevronDown;
      hiddenList.style.height = open ? hiddenList.scrollHeight + 'px' : '0px';
      hiddenList.style.opacity = open ? '1' : '0';
    });
  }

  setupChangelog();

  // 文档：Markdown 渲染。
  var ESCAPES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  function mdEsc(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return ESCAPES[char];
    });
  }

  function slugOf(value) {
    return value.trim().toLowerCase().replace(/[^\w\u4e00-\u9fa5\- ]/g, '').replace(/\s+/g, '-');
  }

  function normalizeDocPath(base, rel) {
    if (!rel) return base;
    if (rel.charAt(0) === '/') return rel.slice(1);
    var parts = base.split('/').slice(0, -1).concat(rel.split('/'));
    var out = [];
    for (var i = 0; i < parts.length; i += 1) {
      var part = parts[i];
      if (part === '.' || part === '') continue;
      if (part === '..') out.pop();
      else out.push(part);
    }
    return out.join('/');
  }

  function linkHtml(label, href, base, known) {
    var clean = href.replace(/&amp;/g, '&').trim();
    if (/^(https?:|mailto:|ftp:)/i.test(clean)) {
      return '<a href="' + mdEsc(clean) + '" target="_blank" rel="noreferrer">' + label + '</a>';
    }
    if (clean.charAt(0) === '#') {
      return '<a href="#" data-anchor="' + mdEsc(clean.slice(1)) + '">' + label + '</a>';
    }
    var bits = clean.split('#');
    var target = bits[0] || '';
    try {
      target = decodeURIComponent(target);
    } catch (error) {
      target = bits[0] || '';
    }
    var path = normalizeDocPath(base, target);
    var anchor = bits.length > 1 ? bits.slice(1).join('#') : '';
    if (known[path]) {
      return '<a href="#" data-doc="' + mdEsc(path) + '" data-anchor="' + mdEsc(anchor) + '">' + label + '</a>';
    }
    return '<span class="md-plainlink">' + label + '</span>';
  }

  function inline(text, base, known) {
    var codes = [];
    var out = text.replace(/`([^`]+)`/g, function (match, code) {
      codes.push('<code>' + mdEsc(code) + '</code>');
      return '\u0001' + (codes.length - 1) + '\u0001';
    });
    out = mdEsc(out);
    out = out.replace(/!\[([^\]]*)\]\([^)]+\)/g, function (match, alt) {
      return '<span class="md-plainlink">[图片：' + alt + ']</span>';
    });
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function (match, label, href) {
      return linkHtml(label, href, base, known);
    });
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    out = out.replace(/\u0001(\d+)\u0001/g, function (match, index) {
      return codes[Number(index)] || '';
    });
    return out;
  }

  function isTableSeparator(line) {
    return /^\s*\|?[\s:\-|]+\|[\s:\-|]*$/.test(line) && line.indexOf('-') >= 0;
  }

  function cells(row) {
    return row.trim().replace(/^\||\|$/g, '').split('|').map(function (cell) {
      return cell.trim();
    });
  }

  function renderMarkdown(text, base, known) {
    var lines = text.replace(/\r\n/g, '\n').split('\n');
    var html = [];
    var paragraph = [];
    var index = 0;

    function flush() {
      if (!paragraph.length) return;
      html.push('<p>' + inline(paragraph.join(' '), base, known) + '</p>');
      paragraph = [];
    }

    while (index < lines.length) {
      var line = lines[index];
      var fence = line.match(/^\s*```(.*)$/);
      if (fence) {
        flush();
        var lang = (fence[1] || '').trim().split(/\s+/)[0] || '';
        var buffer = [];
        index += 1;
        while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
          buffer.push(lines[index]);
          index += 1;
        }
        index += 1;
        var code = buffer.join('\n');
        var body = /^tanex/i.test(lang) ? highlightCode(code) : mdEsc(code);
        html.push('<pre><code class="lang-' + mdEsc(lang) + '">' + body + '</code></pre>');
        continue;
      }
      if (/^\s*$/.test(line)) {
        flush();
        index += 1;
        continue;
      }
      var heading = line.match(/^\s*(#{1,6})\s+(.*)$/);
      if (heading) {
        flush();
        var level = heading[1].length;
        var raw = heading[2].replace(/\s+#+\s*$/, '');
        html.push('<h' + level + ' id="' + mdEsc(slugOf(raw)) + '">' + inline(raw, base, known) + '</h' + level + '>');
        index += 1;
        continue;
      }
      if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
        flush();
        html.push('<hr>');
        index += 1;
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
        flush();
        var head = cells(line);
        index += 2;
        var rows = [];
        while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) {
          rows.push(cells(lines[index]));
          index += 1;
        }
        var table = '<div class="md-table"><table><thead><tr>';
        head.forEach(function (cell) {
          table += '<th>' + inline(cell, base, known) + '</th>';
        });
        table += '</tr></thead><tbody>';
        rows.forEach(function (row) {
          table += '<tr>';
          for (var col = 0; col < head.length; col += 1) {
            table += '<td>' + inline(row[col] || '', base, known) + '</td>';
          }
          table += '</tr>';
        });
        html.push(table + '</tbody></table></div>');
        continue;
      }
      if (/^\s*>\s?/.test(line)) {
        flush();
        var quote = [];
        while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
          quote.push(lines[index].replace(/^\s*>\s?/, ''));
          index += 1;
        }
        html.push('<blockquote>' + inline(quote.join(' '), base, known) + '</blockquote>');
        continue;
      }
      var item = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
      if (item) {
        flush();
        var ordered = /\d/.test(item[2]);
        var items = [];
        while (index < lines.length) {
          var match = lines[index].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
          if (!match) break;
          var indent = Math.min(4, Math.floor(match[1].replace(/\t/g, '  ').length / 2));
          items.push('<li style="margin-left:' + indent * 18 + 'px">' + inline(match[3], base, known) + '</li>');
          index += 1;
        }
        var tag = ordered ? 'ol' : 'ul';
        html.push('<' + tag + '>' + items.join('') + '</' + tag + '>');
        continue;
      }
      paragraph.push(line.trim());
      index += 1;
    }

    flush();
    return html.join('\n');
  }

  // 文档：路由。
  function parseRoute() {
    var hash = window.location.hash;
    if (hash.indexOf('#/docs') !== 0) return { page: 'home' };
    var query = hash.slice('#/docs'.length).replace(/^\?/, '');
    var params = new URLSearchParams(query);
    return {
      page: 'docs',
      file: params.get('f'),
      anchor: params.get('a') || ''
    };
  }

  function docsHref(file, anchor) {
    var params = new URLSearchParams();
    if (file) params.set('f', file);
    if (anchor) params.set('a', anchor);
    var query = params.toString();
    return '#/docs' + (query ? '?' + query : '');
  }

  // 文档：页面渲染与检索。
  var homeView = $('#home-view');
  var docsView = $('#docs-view');
  var docsQuery = '';
  var docsState = null;
  var knownDocs = {};

  docsData.DOCS.forEach(function (doc) {
    knownDocs[doc.path] = true;
  });

  var QUICK_LINKS = [
    { label: '快速入门', desc: '十分钟上手，从 Hello World 到第一个程序', file: 'tutorial/intro.md' },
    { label: '语言参考', desc: '词法、类型、表达式、语句与函数', file: 'reference/index.md' },
    { label: '标准库', desc: '逐模块逐条目的函数规范', file: 'library/index.md' },
    { label: '安装与使用', desc: '安装包、命令行、编译与 REPL', file: 'using/index.md' }
  ];

  var INDEX_TOOLS = [
    { label: '完整目录', desc: '所有章节与子章节', file: 'contents.md' },
    { label: '术语对照表', desc: '120+ 术语中英对照', file: 'glossary.md' },
    { label: '全局索引', desc: '函数、类型、术语检索', file: 'genindex.md' },
    { label: '模块索引', desc: '标准库模块一览', file: 'modindex.md' }
  ];

  function searchDocs(query) {
    var needle = query.trim().toLowerCase();
    if (!needle) return [];
    var hits = [];
    docsData.DOCS.forEach(function (doc) {
      if (hits.length >= 40) return;
      var lower = doc.text.toLowerCase();
      var at = lower.indexOf(needle);
      var matched = doc.path.toLowerCase().indexOf(needle) >= 0 || doc.title.toLowerCase().indexOf(needle) >= 0 || at >= 0;
      if (!matched) return;
      var snippet = at >= 0 ? doc.text.slice(Math.max(0, at - 30), at + needle.length + 46).replace(/\s+/g, ' ') : '';
      hits.push({ doc: doc, snippet: snippet });
    });
    return hits;
  }

  function docsSidebarHtml(file) {
    var query = docsQuery.trim();
    if (query) {
      var hits = searchDocs(query);
      if (!hits.length) return '<p class="sidebar-caption">「' + esc(query) + '」· 0 篇命中</p><p class="sidebar-empty">没有匹配的文档。</p>';
      var links = hits.map(function (hit) {
        return '<a class="sidebar-hit" href="' + esc(docsHref(hit.doc.path)) + '"><span class="sidebar-hit-title">' + esc(hit.doc.title) + '</span><span class="sidebar-hit-path">' + esc(hit.doc.path) + '</span>' + (hit.snippet ? '<span class="sidebar-hit-snippet">' + esc(hit.snippet) + '</span>' : '') + '</a>';
      }).join('');
      return '<p class="sidebar-caption">「' + esc(query) + '」· ' + hits.length + ' 篇命中</p><div class="sidebar-hits">' + links + '</div>';
    }
    return docsData.DOC_GROUPS.map(function (group) {
      var links = docsData.DOCS.filter(function (doc) {
        return doc.group === group.id;
      }).map(function (doc) {
        var on = doc.path === file;
        return '<a class="sidebar-link' + (on ? ' is-active' : '') + '" href="' + esc(docsHref(doc.path)) + '" title="' + esc(doc.title) + '">' + esc(doc.title) + '</a>';
      }).join('');
      return '<div class="sidebar-group"><p class="sidebar-caption">' + esc(group.label) + '</p>' + links + '</div>';
    }).join('');
  }

  function updateDocsSearchUi() {
    if (!docsView || !docsState) return;
    var aside = $('.docs-sidebar', docsView);
    if (aside) aside.innerHTML = docsSidebarHtml(docsState.file);
    var input = $('input[aria-label="搜索文档"]', docsView);
    if (input) input.value = docsQuery;
    var holder = input ? input.parentElement : null;
    var clear = holder ? $('button[aria-label="清空搜索"]', holder) : null;
    if (docsQuery && !clear && holder) {
      holder.insertAdjacentHTML('beforeend', '<button type="button" aria-label="清空搜索" class="docs-search-clear">' + ICON.close + '</button>');
    } else if (!docsQuery && clear) {
      clear.parentNode.removeChild(clear);
    }
  }

  function scrollPageTop() {
    var root = document.documentElement;
    var previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    root.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previous;
  }

  function scrollToAnchor(anchor) {
    var el = document.getElementById(anchor) || document.getElementById(slugOf(anchor));
    if (!el) {
      scrollPageTop();
      return;
    }
    var root = document.documentElement;
    var previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    el.scrollIntoView({ block: 'start' });
    root.style.scrollBehavior = previous;
  }

  function docsHomeHtml() {
    var quick = QUICK_LINKS.map(function (item) {
      return '<a class="doc-card" href="' + esc(docsHref(item.file)) + '"><div class="doc-card-head">' + ICON.file + '<h2>' + esc(item.label) + '</h2></div><p>' + esc(item.desc) + '</p></a>';
    }).join('');
    var groups = docsData.DOC_GROUPS.map(function (group) {
      var first = docsData.DOCS.filter(function (doc) { return doc.group === group.id; })[0];
      return '<a class="doc-group-card" href="' + esc(docsHref(first ? first.path : null)) + '"><div class="doc-group-head"><h3>' + esc(group.label) + '</h3><span>' + group.count + ' 篇</span></div><p>' + esc(group.desc) + '</p></a>';
    }).join('');
    var tools = INDEX_TOOLS.map(function (tool) {
      return '<a class="doc-tool" href="' + esc(docsHref(tool.file)) + '"><span class="doc-tool-label">' + esc(tool.label) + '</span><span class="doc-tool-desc">' + esc(tool.desc) + '</span><span class="doc-tool-path">' + esc(tool.file) + '</span></a>';
    }).join('');
    return '<div class="docs-home"><div class="doc-card-grid">' + quick + '</div><h2 class="docs-home-title">全部章节</h2><p class="docs-home-intro">按章节顺序整理，点开即可阅读。</p><div class="doc-group-grid">' + groups + '</div><div class="docs-home-tools"><h2>索引与检索</h2><p>除了逐章阅读，也可以从目录、术语表和索引直接定位到需要的条目。</p><div class="doc-tool-grid">' + tools + '</div></div><div class="docs-home-links"><a href="' + esc(docsHref('faq/index.md')) + '">常见问题 →</a><a href="' + esc(docsHref('whatsnew/index.md')) + '">版本更新记录 →</a><a href="' + esc(docsHref('deprecations/index.md')) + '">废弃项清单 →</a><a href="' + esc(docsHref('using/install.md')) + '">安装说明 →</a></div></div>';
  }

  function renderDocs(file, anchor) {
    if (!docsView) return;
    var index = file ? (docsData.DOC_MAP[file] == null ? -1 : docsData.DOC_MAP[file]) : -1;
    var current = index >= 0 ? docsData.DOCS[index] : null;
    var group = current ? docsData.DOC_GROUPS.filter(function (item) { return item.id === current.group; })[0] : null;
    var bodyHtml = '';
    if (current) {
      bodyHtml = renderMarkdown(current.text, current.path, knownDocs).replace(/<h1 id="[^"]*">[\s\S]*?<\/h1>/, '');
    }
    docsState = { file: file || null, anchor: anchor || '', index: index, current: current, group: group, bodyHtml: bodyHtml };

    var breadcrumb = '<a href="#top">首页</a><span>/</span><a href="' + esc(docsHref()) + '">文档</a>' + (current ? '<span>/</span><span class="muted">' + esc(group ? group.label : '总览') + '</span><span>/</span><span class="signal">' + esc(current.title) + '</span>' : '');
    var heading = current ? current.title : 'Tanex Script 文档';
    var subtitle = current ? current.path + ' · 站内链接可直接跳转，全文可检索。' : docsData.DOC_COUNT + ' 篇全中文文档，从安装、教程到语言参考、标准库、扩展与 FAQ，一页不缺。';
    var inputHtml = '<div class="docs-search">' + ICON.search + '<input placeholder="搜索 ' + docsData.DOC_COUNT + ' 篇文档…" aria-label="搜索文档" value="' + esc(docsQuery) + '" />' + (docsQuery ? '<button type="button" aria-label="清空搜索" class="docs-search-clear">' + ICON.close + '</button>' : '') + '</div>';

    var contentHtml = '';
    if (current) {
      var prev = index > 0 ? '<a class="page-nav-link" href="' + esc(docsHref(docsData.DOCS[index - 1].path)) + '">' + ICON.arrowLeft + '上一篇</a>' : '';
      var next = index < docsData.DOCS.length - 1 ? '<a class="page-nav-link page-nav-next" href="' + esc(docsHref(docsData.DOCS[index + 1].path)) + '">下一篇' + ICON.arrowRight + '</a>' : '';
      contentHtml = '<div class="doc-meta"><span>' + esc(group ? group.label : '总览') + '</span><span>' + esc(current.path) + '</span><span>' + current.text.length.toLocaleString() + ' 字符</span><span>第 ' + (index + 1) + ' / ' + docsData.DOC_COUNT + ' 篇</span></div><article class="doc-article"><div class="md">' + bodyHtml + '</div></article><div class="page-nav"><a class="page-nav-link" href="' + esc(docsHref()) + '">' + ICON.book + '文档首页</a>' + prev + next + '</div>';
    } else {
      contentHtml = docsHomeHtml();
    }

    docsView.innerHTML = '<div class="docs-page"><div class="docs-hero"><div class="container"><nav class="breadcrumb">' + breadcrumb + '</nav><div class="docs-hero-row"><div><h1>' + esc(heading) + '</h1><p>' + esc(subtitle) + '</p></div>' + inputHtml + '</div></div></div><div class="container docs-layout"><aside class="docs-sidebar">' + docsSidebarHtml(file) + '</aside><div class="docs-main">' + contentHtml + '</div></div></div>';

    window.setTimeout(function () {
      if (anchor) scrollToAnchor(anchor);
      else scrollPageTop();
    }, 80);
  }

  if (docsView) {
    docsView.addEventListener('input', function (event) {
      if (!event.target.matches || !event.target.matches('input[aria-label="搜索文档"]')) return;
      docsQuery = event.target.value;
      updateDocsSearchUi();
    });
    docsView.addEventListener('click', function (event) {
      var clear = event.target.closest ? event.target.closest('button[aria-label="清空搜索"]') : null;
      if (clear) {
        docsQuery = '';
        updateDocsSearchUi();
        var input = $('input[aria-label="搜索文档"]', docsView);
        if (input) input.focus();
        return;
      }
      var link = event.target.closest ? event.target.closest('a') : null;
      if (!link) return;
      var target = link.getAttribute('data-doc');
      var jump = link.getAttribute('data-anchor');
      if (target) {
        event.preventDefault();
        window.location.hash = docsHref(target, jump || '');
      } else if (link.hasAttribute('data-anchor')) {
        event.preventDefault();
        var id = jump || '';
        var el = document.getElementById(id) || document.getElementById(slugOf(id));
        if (el) el.scrollIntoView({ block: 'start' });
      }
    });
  }

  function applyRoute(initial) {
    var route = parseRoute();
    var docsActive = route.page === 'docs';
    if (homeView) homeView.hidden = docsActive;
    if (docsView) docsView.hidden = !docsActive;
    setActiveSection(docsActive ? '' : activeSection, docsActive);
    if (docsActive) {
      scrollPageTop();
      renderDocs(route.file || null, route.anchor || '');
    } else if (!initial && location.hash && location.hash.indexOf('#/') !== 0) {
      var id = location.hash.slice(1);
      window.setTimeout(function () {
        var target = document.getElementById(id);
        if (target) target.scrollIntoView({ block: 'start' });
      }, 40);
    }
  }

  window.addEventListener('hashchange', function () {
    applyRoute(false);
  });
  applyRoute(true);
})();
