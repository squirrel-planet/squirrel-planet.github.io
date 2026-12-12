# REPL 交互模式详细指南

> Tanex Script REPL (Read-Eval-Print Loop) 使用手册。

---

## 启动 REPL

```bash
# 方式1：直接启动
tanex-script --shell

# 方式2：通过 python 模块
python -m tanex-script --shell

# 方式3：短参数启动
tanex-script -s
```

---

## 基本操作

### 输入规则

- **单行输入**：以分号 `;` 结尾，按回车执行
- **多行输入**：未以 `;` 结尾时自动续行，提示符变为 `... `
- **取消当前输入**：`Ctrl+C` (不退出 REPL)
- **退出 REPL**：`Ctrl+D` 菜单 (EOF)

```tanex script
>>> `1` + `2`;          # 单行，立即执行
`3
>>> * x = `10;          # 单行声明
>>> if(true, {          # 多行开始
...     $ "yes";        # 提示符变为 ...
... }, {                # 继续
...     $ "no";         # 继续
... });                 # 以 ; 结束，执行
yes
```

### 提示符含义

| 提示符 | 状态 |
|--------|------|
| `>>>` | 等待新语句 |
| `... ` | 多行续行中 (未遇到分号) |

---

## 历史与自动补全

### 历史文件

- 默认位置：`~/.tanex_history` (Windows: `%USERPROFILE%\.tanex_history`)
- 自动保存：每条执行的语句追加写入
- 上下键：浏览历史
- `Ctrl+R`：反向搜索历史

### 自动补全 (Tab 键)

- 标识符补全：变量名、函数名、类型名
- 关键字补全：`if`、`for`、`import` 等
- 成员补全：`std.` 按 Tab 显示 `standard_output` 等
- 模块路径补全：`import "` 按 Tab 列出可用库
---
### 手动多行输入

```tanex script
>>> * factorial = [*n] => {
...     n <= `1 ? { $ `1; } : { $ n * factorial(n - `1); };
... };
>>> factorial(`5);
`120
```

---

## REPL 与脚本的差异

| 特性 | REPL | 脚本运行 |
|------|------|----------|
| `path` 常量 | `none` | 脚本绝对路径 |
| `args` 常量 | `[]` | 命令行参数列表 |
| 顶层 `$ n` | 打印返回值，不退出 | 以 n 为退出码退出进程 |
| 变量持久化 | 会话内全局保留 | 进程结束销毁 |
| 错误处理 | 捕获打印，继续运行 | 未捕获则退出进程 |

---

## 示例会话

```bash
>>> import "standard" = *std;
>>> std.print_line("Hello REPL!");
Hello REPL!
>>> * square = [*x] => { $ x * x; };
>>> square(5);
25
```

---

## 常见问题

| 问题 | 解决方案 |
|------|----------|
| 多行输入卡住 | 检查是否漏写分号 `;`；按 `Ctrl+C` 取消当前输入 |
| 导入本地库失败 | 确保 `TANEX_LIB_PATH` 包含库目录；或用绝对路径 `import "/abs/path/lib"` |
| 自动补全不工作 | 检查终端是否支持 Tab 补全 |

---

## 相关链接

- [命令行参数](cmdline.md) — `repl` 子命令选项
- [环境变量](envvars.md) — `TANEX_VERBOSE` 等影响 REPL
- [教程：快速上手](../tutorial/intro.md#13-repl-交互模式基本操作) — 入门示例
- [扩展与嵌入：Python API](../extending/) — 程序化启动 REPL