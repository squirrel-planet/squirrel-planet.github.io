# 命令行参数完整参考

> `tanex-script` / `python -m tanex-script` 命令行接口完整规范。

---

## 总览

```bash
tanex-script <command> [options] [args...]

# 或
python -m tanex-script <command> [options] [args...]
```

---

## 通用选项

| 选项 | 说明 | 默认值 |
|------|------|------|--------|
| `--bootstrap-path <path>` `-b` | 指定 `bootstrap.tscc` 路径 | `run/bootstrap.tscc` |
| `--library-path <path>` `-L` | 添加库搜索路径 (可多次) | `[]` |
| `--recursion-limit <n>`| 设置递归深度限制 | `1000` |
| `--stack-size <n>` | 设置解释器栈大小 | `8192` |
| `--quiet` `-q` | 静默模式(仅错误输出) | 关闭 |
| `--help` `-h` | 显示帮助 | — |
| `--version` `-v` | 显示版本 | — |
| `--run` `-r` | 编译并运行 / 直接运行 `.tscc` |
| `--compile` `-c` | 编译源码为 `.tscc` |
| `--shell` `-s` | 启动交互模式 |

---

## `--run` — 运行程序

```bash
tanex-script --run <input.tsuc|.tscc> [args...]
```

### 示例

```bash
# 直接运行
tanex-script -c --run hello.tsuc

# 运行编译产物
tanex-script --run build/main.tscc

# 传递参数
tanex-script -c --run app.tsuc arg1 arg2 "arg 3"
# 程序内: args => ["arg1", "arg2", "arg 3"]
```

### 退出码

| 码 | 含义 |
|----|------|
| `0` | 正常结束(无顶层返回、无错误) |
| `n` (非0) | 顶层 `$ n` 显式返回 (n 必为 Integer) |
| `1` | 未捕获错误、顶层返回非 Integer、编译失败 |

---

## `compile` — 编译源码

```bash
tanex compile <input.tsuc>
```

### 示例

```bash
# 编译到同目录
tanex-script --compile src/main.tsuc
# => src/main.tscc

# 指定输出路径
tanex-script --compile src/main.tsuc

# 批量编译 (配合 shell)
for f in src/*.tsuc; do tanex compile "$f"; done
```

### 编译产物

输出为 JSON 格式 `.tscc`，结构见 [语言参考：语句](../reference/statements.md#92-编译产物-json-schema)。

---

## `--shell` — REPL shell 交互模式

```bash
tanex-script -s
```

详见 [REPL 指南](repl.md)。

---

## `--version` — 版本信息

```bash
tanex-script --version
# Tanex Script 1.4.0
```

---

## `--help` — 帮助

```bash
tanex-script --help
```

---

## 环境变量影响

| 环境变量 | 对应选项 | 说明 |
|----------|----------|------|
| `TANEX_SCRIPT_BOOTSTRAP_PATH` | `--bootstrap-path` | 引导库路径 |
| `TANEX_SCRIPT_LIBRARY_PATH` | `--lib-path` | 库搜索路径 (冒号/分号分隔) |
| `TANEX_SCRIPT_RECURSION_LIMIT` | `--recursion-limit` | 递归限制 |
| `TANEX_SCRIPT_STACK_SIZE` | `--stack-size` | 栈大小 |

环境变量优先级：**命令行选项 > 环境变量 > 默认值**。

---

## 完整示例：构建与运行流程

```bash
# 1. 创建项目结构
mkdir my_project
cd my_project

# 2. 编写源码
cat > src/main.tsuc << 'EOF'
@ # My App #;
import "standard" = *std;
import "maths" = *math;

std.print_line("App started");
std.print_line("PI = " + math.pi.string());
std.print_line("2^10 = " + math.power_integer(`2`, `10`).string());
EOF

# 3. 编译
tanex-script --compile -f=src/main.tsuc

# 4. 运行
tanex --run -f=build/main.tscc
# App started
# PI = 3.1416
# 2^10 = 1024

# 5. 直接运行源码 (开发时)
tanex --run -f=src/main.tsuc
```

---

## 相关链接

- [安装说明](install.md) — 获取解释器
- [环境变量](envvars.md) — 详细环境变量配置
- [REPL 指南](repl.md) — 交互模式详细用法
- [编译流程](compilation.md) — 编译器内部流程
- [教程：快速上手](../tutorial/intro.md) — 从零开始