(function () {
"use strict";
const preview = document.getElementById("preview");
const drawer = document.getElementById("drawer");
const backdrop = document.getElementById("backdrop");
const menuToggle = document.getElementById("menu-toggle");
const drawerClose = document.getElementById("drawer-close");
const treeRoot = document.getElementById("tree");

function escapeHtml(s) {
return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;");
}

function formatText(s) {
let out = escapeHtml(s);
out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, url) { return '<img alt="' + alt + '" src="' + url + '">'; });
out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, url) { return '<a href="' + url + '" target="_blank" rel="noopener">' + t + "</a>"; });
out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
out = out.replace(/(?<!\w)_([^_]+)_(?!\w)/g, "<em>$1</em>");
return out;
}

function parseInline(text) {
let out = "";
const len = text.length;
let i = 0;
while (i < len) {
if (text[i] === '`') {
let j = i;
while (j < len && text[j] === '`') j++;
const ticks = j - i;
const close = text.indexOf("`".repeat(ticks), j);
if (close !== -1) {
let code = text.slice(j, close);
code = code.replace(/^ /, '').replace(/ $/, '');
out += "<code>" + escapeHtml(code) + "</code>";
i = close + ticks;
continue;
}
out += escapeHtml(text[i]);
i++;
continue;
}
let k = i;
while (k < len && text[k] !== '`') k++;
out += formatText(text.slice(i, k));
i = k;
}
return out;
}

function splitTableRow(row) {
let s = row.trim();
if (s.charAt(0) === "|") s = s.slice(1);
if (s.charAt(s.length - 1) === "|") s = s.slice(0, -1);
const cells = [];
let cur = "";
let inCode = false;
let tick = 0;
let depth = 0;
const n = s.length;
let i = 0;
while (i < n) {
const ch = s.charAt(i);
if (ch === "`") {
let j = i, cnt = 0;
while (j < n && s.charAt(j) === "`") { j++; cnt++; }
if (!inCode) { inCode = true; tick = cnt; }
else if (cnt === tick) { inCode = false; tick = 0; }
cur += s.slice(i, j); i = j; continue;
}
if (inCode) { cur += ch; i++; continue; }
if (ch === "[" || ch === "(") { depth++; cur += ch; i++; continue; }
if (ch === "]" || ch === ")") { if (depth > 0) depth--; cur += ch; i++; continue; }
if (ch === "|" && depth === 0) { cells.push(cur.trim()); cur = ""; i++; continue; }
cur += ch; i++;
}
cells.push(cur.trim());
return cells;
}

function parseMarkdown(md) {
md = md.replace(/\r\n?/g, "\n");
let html = "";
let i = 0;
const codeBlocks = [];
md = md.replace(/```([^\n]*)\n([\s\S]*?)```/g, function (_, lang, code) {
const idx = codeBlocks.length;
codeBlocks.push('<pre><code>' + escapeHtml(code.replace(/\n$/, "")) + "</code></pre>");
return "CODE" + idx + "CODE";
});
const placeholderLines = md.split("\n");
function flushList(items, ordered) {
const tag = ordered ? "ol" : "ul";
let s = "<" + tag + ">";
for (const it of items) { s += "<li>" + parseInline(it) + "</li>"; }
return s + "</" + tag + ">";
}
const n = placeholderLines.length;
let listBuffer = [];
let listOrdered = false;
function closeList() {
if (listBuffer.length) { html += flushList(listBuffer, listOrdered); listBuffer = []; }
}
for (i = 0; i < n; i++) {
let line = placeholderLines[i];
const cm = line.match(/^CODE(\d+)CODE$/);
if (cm) { closeList(); html += codeBlocks[parseInt(cm[1], 10)]; continue; }
const hm = line.match(/^(#{1,6})\s+(.*)$/);
if (hm) { closeList(); const lvl = hm[1].length; html += "<h" + lvl + ">" + parseInline(hm[2]) + "</h" + lvl + ">"; continue; }
if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { closeList(); html += "<hr>"; continue; }
if (/^\s*>/.test(line)) {
closeList();
const buf = [];
while (i < n && /^\s*>/.test(placeholderLines[i])) { buf.push(placeholderLines[i].replace(/^\s*>\s?/, "")); i++; }
i--;
html += "<blockquote>" + parseInline(buf.join(" ")) + "</blockquote>";
continue;
}
const um = line.match(/^\s*[-*+]\s+(.*)$/);
const om = line.match(/^\s*\d+\.\s+(.*)$/);
if (um || om) {
const ordered = !!om;
if (listBuffer.length && ordered !== listOrdered) closeList();
listOrdered = ordered;
listBuffer.push((um ? um[1] : om[1]));
continue;
} else { closeList(); }
if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < n && /^\s*\|?[\s:-]+\|[\s:|-]+\|?\s*$/.test(placeholderLines[i + 1])) {
const header = splitTableRow(line);
i += 2;
let tbl = "<table><thead><tr>";
header.forEach(function (h) { tbl += "<th>" + parseInline(h) + "</th>"; });
tbl += "</tr></thead><tbody>";
while (i < n && /^\s*\|.*\|\s*$/.test(placeholderLines[i])) {
const cells = splitTableRow(placeholderLines[i]);
tbl += "<tr>";
cells.forEach(function (c) { tbl += "<td>" + parseInline(c) + "</td>"; });
tbl += "</tr>";
i++;
}
i--;
tbl += "</tbody></table>";
html += tbl;
continue;
}
if (line.trim() === "") continue;
const para = [line];
while (i + 1 < n && placeholderLines[i + 1].trim() !== "" &&
!/^(#{1,6})\s/.test(placeholderLines[i + 1]) &&
!/^\s*>/.test(placeholderLines[i + 1]) &&
!/^\s*[-*+]\s+/.test(placeholderLines[i + 1]) &&
!/^\s*\d+\.\s+/.test(placeholderLines[i + 1]) &&
!/^\s*([-*_])\1{2,}\s*$/.test(placeholderLines[i + 1]) &&
!/^CODE\d+CODE$/.test(placeholderLines[i + 1])) {
para.push(placeholderLines[i + 1]);
i++;
}
html += "<p>" + parseInline(para.join(" ")) + "</p>";
}
closeList();
return html;
}

let currentPath = "index.md";

function resolvePath(base, href) {
let baseDir = base.indexOf("/") >= 0 ? base.slice(0, base.lastIndexOf("/")) : "";
const parts = (baseDir ? baseDir.split("/") : []).concat(href.split("/"));
const stack = [];
for (const p of parts) {
if (p === "" || p === ".") continue;
if (p === "..") { if (stack.length) stack.pop(); }
else stack.push(p);
}
return stack.join("/");
}

function isInternal(href) {
return !!href && !/^(https?:|mailto:|#|javascript:)/i.test(href);
}

function normalizeInternal(href) {
let t = href;
if (t.endsWith("/")) {
t += "index.md";
} else if (!/\.md$/i.test(t)) {
const last = t.split("/").pop();
if (last.indexOf(".") < 0) t += "/index.md";
}
return t;
}

function navigate(path) {
const enc = encodeURI(path);
if (location.hash.slice(1) === enc) {
renderDoc(path);
} else {
location.hash = enc;
}
}

function renderDoc(path) {
currentPath = path;
fetch(path, { cache: "no-cache" })
.then(function (r) {
if (!r.ok) throw new Error("HTTP " + r.status);
return r.text();
})
.then(function (text) {
preview.innerHTML = parseMarkdown(text);
window.scrollTo(0, 0);
document.title = (preview.querySelector("h1") ? preview.querySelector("h1").textContent : "Tanex Script 文档") + " · Tanex Script 文档";
})
.catch(function (err) {
preview.innerHTML =
"<p style=\"color:#f87171\">无法加载文档：" + escapeHtml(path) + "</p>" +
"<p>错误信息：" + escapeHtml(String(err)) + "</p>" +
"<p>提示：若通过 <code>file://</code> 直接双击打开本页，浏览器会禁止读取本地文件。" +
"请用本地服务器访问（在本目录运行 <code>python -m http.server</code> 后浏览 " +
"<code>http://localhost:8000/doc/doc.html</code>），或在已部署的网站上查看。</p>";
});
}

document.addEventListener("click", function (e) {
if (e.defaultPrevented) return;
const a = e.target.closest("a");
if (!a) return;
const href = a.getAttribute("href") || "";
if (a.classList.contains("brand")) {
e.preventDefault();
navigate("index.md");
closeDrawer();
return;
}
if (!isInternal(href)) return;
e.preventDefault();
navigate(resolvePath(currentPath, normalizeInternal(href)));
});

function makeTree(nodes, depth) {
const ul = document.createElement("ul");
for (const node of nodes) {
const li = document.createElement("li");
if (node.type === "folder") {
li.className = "folder collapsed";
li.dataset.path = node.path;
const head = document.createElement("div");
head.className = "node folder-head";
head.dataset.path = node.path;
const caret = document.createElement("span"); caret.className = "caret"; caret.textContent = "▸";
const ic = document.createElement("span"); ic.className = "ic"; ic.textContent = "📁";
const label = document.createElement("span"); label.className = "label"; label.textContent = node.name;
head.appendChild(caret); head.appendChild(ic); head.appendChild(label);
const childUl = makeTree(node.children, depth + 1);
const wrap = document.createElement("div");
wrap.className = "children";
wrap.appendChild(childUl);
li.appendChild(head); li.appendChild(wrap);
head.addEventListener("click", function (e) {
e.stopPropagation();
li.classList.toggle("collapsed");
});
} else {
li.className = "file";
const head = document.createElement("div");
head.className = "node file-node";
head.dataset.path = node.path;
const caret = document.createElement("span"); caret.className = "caret";
const ic = document.createElement("span"); ic.className = "ic"; ic.textContent = "📄";
const label = document.createElement("span"); label.className = "label"; label.textContent = node.name;
head.appendChild(caret); head.appendChild(ic); head.appendChild(label);
li.appendChild(head);
head.addEventListener("click", function (e) {
e.stopPropagation();
navigate(node.path);
closeDrawer();
});
}
ul.appendChild(li);
}
return ul;
}

function setActive(path) {
if (!treeRoot) return;
treeRoot.querySelectorAll(".node.active").forEach(function (n) { n.classList.remove("active"); });
const el = treeRoot.querySelector('.file-node[data-path="' + path + '"]');
if (!el) return;
el.classList.add("active");
let p = el.closest("li.folder");
while (p) { p.classList.remove("collapsed"); p = p.parentElement ? p.parentElement.closest("li.folder") : null; }
el.scrollIntoView({ block: "nearest" });
}

function openDrawer() {
if (!drawer) return;
drawer.classList.add("open");
backdrop.classList.add("open");
drawer.setAttribute("aria-hidden", "false");
if (treeRoot) {
const nodes = Array.prototype.slice.call(treeRoot.querySelectorAll(".node"))
.filter(function (n) { return n.offsetParent !== null; });
nodes.forEach(function (n, i) {
n.style.animation = "none";
void n.offsetWidth;
n.style.animation = "treeItemIn .3s cubic-bezier(.22,.61,.36,1) both";
n.style.animationDelay = Math.min(i * 16, 480) + "ms";
});
}
}
function closeDrawer() {
if (!drawer) return;
drawer.classList.remove("open");
backdrop.classList.remove("open");
drawer.setAttribute("aria-hidden", "true");
}

if (treeRoot && window.DOC_TREE) treeRoot.appendChild(makeTree(window.DOC_TREE, 0));
if (menuToggle) menuToggle.addEventListener("click", openDrawer);
if (drawerClose) drawerClose.addEventListener("click", closeDrawer);
if (backdrop) backdrop.addEventListener("click", closeDrawer);
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDrawer(); });

window.addEventListener("hashchange", function () {
const p = decodeURI(location.hash.slice(1)) || "index.md";
renderDoc(p);
setActive(p);
});

const initialPath = decodeURI(location.hash.slice(1)) || "index.md";
renderDoc(initialPath);
setActive(initialPath);
})();
