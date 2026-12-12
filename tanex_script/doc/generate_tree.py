#!/usr/bin/env python3
# 生成 doc-tree.js：把当前目录(含子目录)下的 .md 文件整理成文件树，
# 挂到 window.DOC_TREE，供 doc.html 的抽屉式目录使用。
# 用法：python3 generate_tree.py   （在本目录或任意位置运行均可）
import os, json, sys

root = os.path.dirname(os.path.abspath(__file__))


def label(name):
    base = name[:-3] if name.endswith(".md") else name
    out = []
    for tok in base.split("_"):
        if len(tok) > 1 and tok.isupper():
            out.append(tok)
        else:
            out.append(tok.capitalize())
    return " ".join(out)


def build(dirpath, rel):
    try:
        names = sorted(os.listdir(dirpath), key=lambda s: s.lower())
    except OSError:
        return []
    folders, files, pinned = [], [], []
    for n in names:
        full = os.path.join(dirpath, n)
        if os.path.isdir(full):
            children = build(full, rel + n + "/")
            if children:  # 跳过空文件夹
                folders.append({"name": label(n), "path": (rel + n).rstrip("/"),
                                "type": "folder", "children": children})
        elif n.endswith(".md"):
            files.append({"name": label(n), "path": rel + n, "type": "file"})
    if rel == "":
        pin = ["index.md", "contents.md"]
        rest = []
        for f in files:
            (pinned if f["path"] in pin else rest).append(f)
        files = rest
    return pinned + folders + files


tree = build(root, "")
out = "window.DOC_TREE = " + json.dumps(tree, ensure_ascii=False, indent=2) + ";\n"
with open(os.path.join(root, "doc-tree.js"), "w", encoding="utf-8") as f:
    f.write(out)
print("已生成 doc-tree.js：顶层", len(tree), "个节点")
