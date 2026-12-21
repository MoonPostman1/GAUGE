<p align="center">
  <img src="docs/assets/gauge-workspace.png" alt="GAUGE 的点餐流程图，8 个节点中已有 7 个关联用例，确认订单节点展示两条规则，重新选菜节点还需要补题" width="920">
</p>

<h1 align="center">GAUGE评测台</h1>

<p align="center">
  一款在本机运行的通用 Agent 评测工具。<br>
  从产品需求出发，找出没测到的流程，核对 Agent 实际做了什么，再决定这个版本能否上线。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/GAUGE-1.1.2-0b6ff4?style=flat-square" alt="GAUGE 1.1.2">
  <img src="https://img.shields.io/badge/Node.js-22%20%7C%2024%20%7C%2026%2B-339933?style=flat-square&amp;logo=node.js&amp;logoColor=white" alt="Node.js 22、24 和 26 及以上，最低版本见运行环境">
  <img src="https://img.shields.io/badge/Promptfoo-0.128.0-7154b3?style=flat-square" alt="Promptfoo 0.128.0">
  <img src="https://img.shields.io/badge/macOS-14%2B%20%C2%B7%20Apple%20Silicon-27344a?style=flat-square&amp;logo=apple&amp;logoColor=white" alt="macOS 14 及以上，Apple 芯片">
  <img src="https://img.shields.io/badge/local--first-SQLite-08796a?style=flat-square&amp;logo=sqlite&amp;logoColor=white" alt="本地存储，内含 SQLite 评测记录">
</p>

<p align="center">
  <a href="#五分钟上手"><strong>五分钟上手</strong></a>
  ·
  <a href="docs/examples/order.md"><strong>点餐示例</strong></a>
  ·
  <a href="Agent-Studio/README.md"><strong>接入与判分手册</strong></a>
  ·
  <a href="https://github.com/MoonPostman1/GAUGE/issues"><strong>反馈问题</strong></a>
</p>

> [!NOTE]
> 不填 API Key 也能体验需求拆解、流程图和规则编辑。上图来自本机演示项目。导入仓库中的点餐示例，就能看到同样的两个缺口。

> [!IMPORTANT]
> 测试连接和运行评测都会发出真实请求。请使用测试账号和隔离环境，尤其是涉及下单、写入或扣费的流程。启用设计模型或 LLM 裁判前，先确认允许向相应服务发送哪些数据。

## GAUGE 能帮你判断什么？

用户说「帮我加一份番茄面到购物车」，Agent 回答「已加入购物车」。验收时还要确认三件事。它调用了正确的工具吗？购物车里真有一份番茄面吗？如果商品售罄，它有没有给出合适的替代方案？

GAUGE 把这三个问题拆成独立的检查项。工具轨迹能显示调用过程，只读接口可以核对购物车里的商品和数量，模型裁判可以评估推荐理由。每个结论都能回到对应的对话、字段或判词。

## 五个工作环节

| 环节 | 适合解决的问题 | 在哪里操作 |
| --- | --- | --- |
| [接入产品](Agent-Studio/studio/agents.mjs) | 想用同一批题对比两版 Agent，或给新产品建独立题库 | 产品项目、Agent 接入 |
| [设计用例](Agent-Studio/studio/design.mjs) | 需求改了，哪些分支缺题，哪些步骤缺业务证据 | PRD 设计、业务全流程图 |
| [确定验收标准](Agent-Studio/studio/criteria.mjs) | 哪些错误必须拦住，哪些只记录为体验问题 | 用例库、冻结评测集 |
| [执行与取证](Agent-Studio/studio/execute.mjs) | 先试跑少量案例，再逐轮检查答复、工具调用和业务状态 | 运行评测、过程日志 |
| [复核与放行](Agent-Studio/studio/policy.mjs) | 模型裁判有没有误判，新版本是否达到项目要求 | 评测报告、人工校准、项目门禁 |

## 本机网页版与 Mac 桌面版

| 能力 | 本机网页版 | Mac 桌面版 |
| --- | --- | --- |
| 启动 | `npm start`，或在 Mac 上双击启动脚本 | 解压构建产物后双击 `GAUGE.app` |
| 运行环境 | 本机 Node.js、npm 和浏览器 | 内置 Node.js 和评测引擎，使用系统 WebKit |
| 流程图、批次、判分和报告 | 支持 | 支持 |
| 保存密钥 | macOS 可用系统钥匙串，其他环境仅在本次运行中保留 | macOS 系统钥匙串 |
| 项目数据 | `Agent-Studio/data/` | `~/Library/Application Support/GAUGE/data/` |

两个入口各自保存项目和连接。团队成员可以用「导出所选」和「导入题集」复用题目，再配置自己的接口与密钥。

## 运行环境

- **从源码启动**需要 Node.js `^22.22.2 || ^24.15.0 || >=26` 和 npm。首次安装依赖需要联网。
- **浏览器回归测试**使用本机 Google Chrome。日常运行无需执行测试。
- **构建桌面版**需要 Apple 芯片 Mac、macOS 14 或以上、Xcode 命令行工具和 Chrome。仓库带有 Node.js `26.14.0` 对应的许可证，使用该版本可直接构建。

## 五分钟上手

有仓库访问权限后，克隆源码并启动本机服务。

```sh
git clone https://github.com/MoonPostman1/GAUGE.git
cd GAUGE
npm --prefix Agent-Studio ci --ignore-scripts --no-audit --no-fund
npm start
```

打开 [本机评测台](http://127.0.0.1:15504/)，保留终端窗口。端口冲突时可以改用 `STUDIO_PORT=15510 npm start`，结束时按 `Control + C`。

### 先体验一张流程图

1. 新建「点餐助手」项目，进入「PRD 设计」，导入 [order.md](docs/examples/order.md)。
2. 保持本地拆解，选择「只看草稿」，点击「拆解并设计」。
3. 切换到「全图」，查看 8 个节点中的 7 个已关联节点。「重新选菜」缺一条用例，「取消下单」已有工具规则，还需要补充业务证据。
4. 选中「确认订单」。右侧会列出两条独立的要求，回复要包含「请确认」，确认前禁止调用 `create_order`。可以逐条编辑、启停或补充判分依据。

**节点已关联**表示有选中的用例检查这个步骤。只有实际运行后，报告才会给出通过与否的结论。

### 接入自己的 Agent

在「Agent 接入」中新增连接。先发一条只读测试消息，确认 GAUGE 能取到完整答复，再保存连接。

| 接口 | 需要提供 | 适用场景 |
| --- | --- | --- |
| 通用 HTTP | POST 地址、请求体模板、回答路径或纯文本 | 已有自研后端，按业务字段核验结果 |
| OpenAI 兼容 | 基址或 Chat Completions 地址、模型 ID | 被测对话模型、设计模型、独立语义裁判 |
| Dify 对话与 Agent | API 基址、应用密钥、可选输入变量 | 带会话上下文的多轮任务 |
| Dify 工作流 | API 基址、应用密钥、开始节点变量名和输出路径 | 单轮工作流，默认取 `data.outputs.text` |

通用 HTTP 的最小请求模板可以直接粘贴到连接设置中。GAUGE 会将两个占位符替换为本轮问题和本次执行的会话标识。

```json
{
  "query": "{{query}}",
  "session_id": "{{session}}"
}
```

### 跑一批可复查的用例

```text
选择 Agent → 选题并冻结版本 → 小批试跑 → 全量运行 → 核对原始证据 → 人工校准 → 查看上线建议
```

在「用例库」把业务底线设为**红线**，把完成任务的条件设为**成功必需**。只想观察的项目设为**质量诊断**。选择「试跑后自动全量」时，所有试跑都通过才会继续。换 Agent 复测时可以沿用同一份冻结版本。

## 什么时候需要大模型？

| 要做的事 | GAUGE 采用的方式 | 需要模型吗 |
| --- | --- | --- |
| 读取 Markdown、TXT、DOCX，绘制流程和关联用例 | [本地拆解](Agent-Studio/studio/design.mjs)和 [ELK 布局](Agent-Studio/studio/process.mjs) | 不需要 |
| 根据产品背景、样例和接口契约补充异常场景 | [设计模型](Agent-Studio/studio/model.mjs)从需求中引用原文，生成可编辑草稿 | 可选 |
| 批量执行、重复运行、保存每次判分 | [Promptfoo](Agent-Studio/studio/execute.mjs)调用所选的被测连接 | 取决于被测端 |
| 验证工具名、参数、顺序、次数、JSON 字段和业务状态 | [规则裁判](Agent-Studio/studio/provider.mjs)和[只读 GET 回查](Agent-Studio/studio/evidence.mjs) | 不需要额外模型 |
| 判断解释是否清楚、前后轮是否一致 | [LLM 裁判](Agent-Studio/studio/grade.mjs)逐条判断，并引用对话或业务证据 | 需要独立的 OpenAI 兼容连接 |
| 对比基线、统计误放与误拒、生成上线建议 | [本地统计](Agent-Studio/studio/stats.mjs)和[门禁规则](Agent-Studio/studio/policy.mjs) | 不需要 |

设计模型和裁判模型可以分别配置。开启一条语义标准后，裁判会收到该条标准、相关对话和选择的证据。首次明确判为未过时，系统会请同一模型独立复判。两次结论冲突、引用无效或模型弃判时，结果进入待复核队列。

## 同一句回复，为什么会有四种结果？

下面是仓库内[点餐回归测试](Agent-Studio/studio/projects-browser.mjs)的一次实跑。模拟接口连续七次回复「已加入购物车」，只读回查返回了不同的购物车状态。

<p align="center">
  <img src="docs/assets/gauge-run.png" alt="点餐案例的过程日志，七次相同回复中一次通过、三次业务未过、两次证据待核、一次回查异常" width="920">
</p>

| 回查情况 | 结果 | 次数 |
| --- | --- | ---: |
| 购物车里有且只有一份番茄面 | 通过 | 1 |
| 空购物车、菜品错误或数量错误 | 业务未过 | 3 |
| 缺少必要字段或业务编号 | 证据待核 | 2 |
| 回查接口返回 HTTP 503 | 回查异常 | 1 |

在「过程日志」点开一条记录，可以看到预期值、实测值和对应轮次。工具调用只能证明发起过请求。要确认业务已写入，请使用能定位本次操作的独立数据源。

### 对裁判有分歧时

- **点赞或点踩**记录对单条模型判词的意见，可以撤销，原始成绩保留。
- **人工校准**需要填写复核人和依据。报告同时展示原始成绩和校准后成绩。硬规则失败和执行异常不能通过人工校准改为通过。
- **项目门禁**对冻结后的全量批次给出上线建议。默认正式通过率至少 85%，要求有可比基线且成绩不回退。有核心模型判分时，默认随机样本人机一致率至少 80%，最少 10 项。缺少必要证据会提示复核。GAUGE 不执行部署。

## 本地数据与隐私

- 本机服务监听 `127.0.0.1`。网页版可用 `STUDIO_HOME` 指定独立数据目录。备份前先退出程序，再复制对应的数据目录。
- 密钥只填在连接鉴权栏。macOS 勾选「将密钥保存在本机钥匙串」后，点击「保存连接」，看到保存成功提示即可。只测试连接不会保存密钥。换电脑、目录或运行方式后需重新配置。
- 项目资料、连接配置、对话、回查证据和复核记录可能包含敏感信息。分享题集、截图、日志或报告前请逐项脱敏。不要把密钥放进请求模板、PRD 或示例文件。
- 项目用于本机独立管理多个产品。多人协作时，每人使用自己的工作区和账号权限。

## 验证与打包

在仓库根目录运行。测试使用临时工作区和本机模拟接口。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行代码检查、单元测试和两组浏览器回归 |
| `npm run package:agents` | 生成 Web 源码包 `同事接入/Agent-Studio.zip` |
| `npm run package:mac` | 执行测试并生成 `GAUGE.app` 和 `同事接入/GAUGE-macOS-Apple-Silicon.zip` |
| `npm run test:mac` | 验证分发包签名、空白工作区和包内评测引擎 |

Mac 版采用本地签名，未经 Apple 公证。首次在其他 Mac 上打开时，系统可能显示安全提示。

## 授权与反馈

本仓库未附 GAUGE 的开源许可证。Node.js 的授权说明见[随附文件](macos/LICENSE-node-v26.14.0.txt)，其他依赖沿用各自的许可。

遇到问题时，请在 [Issues](https://github.com/MoonPostman1/GAUGE/issues) 中说明版本、接入方式、最小复现步骤、预期和实际结果。请用虚构数据替换真实业务内容。
