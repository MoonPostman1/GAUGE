<h1 align="center">GAUGE · Agent 评测台</h1>

<p align="center">
  从产品需求生成用例，核对 Agent 的回复、工具调用和业务结果。<br>
  在 Mac 上追查失败原因、比较两个版本，判断是否达到上线标准。
</p>

<p align="center">
  <a href="https://github.com/MoonPostman1/GAUGE/releases/tag/v1.3.0"><img src="https://img.shields.io/badge/GAUGE-v1.3.0-c2fa64?style=flat-square&amp;labelColor=242823" alt="GAUGE v1.3.0"></a>
  <img src="https://img.shields.io/badge/macOS-14%2B%20%C2%B7%20Apple%20Silicon-343a34?style=flat-square&amp;logo=apple&amp;logoColor=white" alt="macOS 14 及以上，Apple 芯片">
  <img src="https://img.shields.io/badge/Promptfoo-0.128.0-afa0ff?style=flat-square&amp;labelColor=242823" alt="Promptfoo 0.128.0">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-c2fa64?style=flat-square&amp;labelColor=242823" alt="MIT License"></a>
</p>

<p align="center">
  <a href="https://github.com/MoonPostman1/GAUGE/releases/latest/download/GAUGE-macOS-Apple-Silicon.zip"><strong>下载 Mac 应用</strong></a> ·
  <a href="#五分钟上手">五分钟上手</a> ·
  <a href="docs/examples/order.md">点餐示例</a> ·
  <a href="Agent-Studio/README.md">接入与判分手册</a> ·
  <a href="https://github.com/MoonPostman1/GAUGE/issues">反馈问题</a>
</p>

## 7 次都回复「已加入购物车」，为什么只通过了 1 次？

在这组[点餐回归测试](Agent-Studio/studio/projects-browser.mjs)里，模拟 Agent 每次都给出相同回复。GAUGE 随后向独立接口查询购物车。第 4 行的 **R04** 揭示了一个数量错误。用户要 1 份番茄面，购物车里却有 2 份。

<p align="center">
  <a href="docs/assets/gauge-run.png"><img src="docs/assets/gauge-run.png" width="1000" alt="过程日志列出 7 次执行和 35 个判分结果，第 4 行的 R04 数量检查显示预期等于 1，实测 2"></a>
</p>

| 过程日志 | 这批测试发现了什么 | 次数 |
| --- | --- | ---: |
| 绿色方波 · 通过 | 购物车里恰好有一份番茄面 | 1 |
| 橙色尖峰 · 业务未过 | 购物车为空、菜品错误或数量错误 | 3 |
| 黄色空心圆 · 证据待核 | 缺少核验字段或业务编号 | 2 |
| 紫色断线 · 回查异常 | 回查接口返回 HTTP 503 | 1 |

在「过程日志」中点波形，可以对照预期值和实测值。点题名或「完整证据」，可以查看原始对话、已采集的工具调用与逐项判分。

## v1.3.0 的九个页面

进入项目后，点击左上角 GAUGE 旁的页面名称切换页面。点击 GAUGE 标志回到总览，点击右上角项目名切换项目。下表中的页面名可打开实测截图。

| 页面 | 可以做什么 |
| --- | --- |
| [产品项目](docs/assets/gauge-projects.png) | 为不同产品分别保存连接、需求、用例和报告 |
| [评测总览](docs/assets/gauge-overview.png) | 点选同一 Agent 的全量批次，联动查看通过率、稳定性和待抽查题目 |
| [Agent 接入](docs/assets/gauge-connections.png) | 选择连接，核对请求协议、鉴权状态、回答字段和只读回查接口 |
| [PRD 设计](docs/assets/gauge-workspace.png) | 从流程图定位漏测分支，查看原文并为节点补题 |
| [用例库](docs/assets/gauge-cases.png) | 用四列指示灯查看一题所属的多个级别，筛选并冻结评测集 |
| [运行评测](docs/assets/gauge-plan.png) | 拖动旋钮或直接输入每题次数和抽查比例，预估执行量 |
| [过程日志](docs/assets/gauge-run.png) | 逐项检查回复、工具或业务字段，定位失败和未决项 |
| [评测报告](docs/assets/gauge-report.png) | 对照原始分、校准分、正式通过率和项目门槛 |
| [问题与抽查](docs/assets/gauge-review.png) | 选中一条问题，对照回答和实测证据，补充回归用例或发起复测 |

## 五分钟上手

### 下载和安装

适用于 **Apple 芯片 Mac，macOS 14 或更高版本**。安装包内置 Node.js 和 Promptfoo，无需另装运行环境。

1. 下载 [GAUGE-macOS-Apple-Silicon.zip](https://github.com/MoonPostman1/GAUGE/releases/latest/download/GAUGE-macOS-Apple-Silicon.zip)，解压得到 `GAUGE.app`。
2. 把应用拖入「应用程序」，双击打开。首次安装会看到空白项目列表。

**从旧版升级**时，先等评测结束，退出应用后替换 `GAUGE.app`。同一台 Mac 上会沿用原有项目、历史批次和钥匙串绑定。旧批次保留当时的判分口径。

安装包使用本地签名，未经 Apple 公证，首次启动可能出现系统安全提示。[最新发布说明](https://github.com/MoonPostman1/GAUGE/releases/latest)提供文件校验值，[历史版本](https://github.com/MoonPostman1/GAUGE/releases)可单独下载。

### 先找出两个测试缺口

这一步无需 API Key。仓库中的[点餐示例](docs/examples/order.md)用于体验需求拆解。开头的 7 次回查来自独立的自动化测试。

1. [打开示例原文](https://raw.githubusercontent.com/MoonPostman1/GAUGE/main/docs/examples/order.md)，保存为 `order.md`，或复制全部内容。
2. 新建「点餐助手」项目，切换到「PRD 设计」。导入文件或粘贴原文，保持本地拆解和「只看草稿」，点击「拆解并设计」。
3. 选择「全图」。8 个节点中有 7 个已关联用例。「重新选菜」缺一条用例，「取消下单」已有工具规则，还需要业务证据。
4. 点「确认订单」，在右侧核对两条规则。回复要包含「请确认」，用户确认前禁止调用 `create_order`。

<p align="center">
  <a href="docs/assets/gauge-workspace.png"><img src="docs/assets/gauge-workspace.png" width="1000" alt="点餐流程的 8 个节点，确认订单节点关联两条规则，重新选菜待补题，取消下单待补业务证据"></a>
</p>

「已关联」表示有选中的用例检查这个步骤。实际执行后，报告才会给出通过与否的结论。

### 接入自己的 Agent

> [!IMPORTANT]
> 测试连接和运行评测都会发送真实请求，可能产生费用或触发业务写入。请使用隔离环境和测试账号。启用设计模型或 LLM 裁判前，先确认哪些材料可以发给相应服务。

在「Agent 接入」中新增连接，先发一条只读测试消息，确认能取到完整答复，再保存连接。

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

在「用例库」把业务底线设为**红线**，把完成任务的条件设为**成功必需**。只想观察的项目设为**质量诊断**。换 Agent 复测时可以沿用同一份冻结版本。

开跑前先看[执行预估](docs/assets/gauge-plan.png)。例如，选 7 题、每题跑 3 次、先试跑 2 题，选择「试跑后自动全量」时最多执行 **23 次**。只有 2 题试跑全部通过，才会继续执行 21 次全量评测。一次执行可能包含多轮对话和额外的裁判请求。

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

## 如何读评测报告

回到开头的点餐测试。7 次作答中有 1 次通过，3 次业务未过，2 次证据待核，1 次回查异常。待核和异常也计入分母，原始通过率是 **1 / 7 = 14.3%**。

<p align="center">
  <a href="docs/assets/gauge-report.png"><img src="docs/assets/gauge-report.png" width="1000" alt="点餐批次的原始、校准后和正式通过率均为 14.3%，必过级失败触发拦截，评测集未冻结"></a>
</p>

这批测试中有 3 道必过题明确失败，所以上线建议为「拦下」。进入[问题与抽查](docs/assets/gauge-review.png)，可以分别追查数量错误、补齐缺失的回查字段、排查接口异常。修复后，冻结评测集并重新跑全量，核对各项门禁。

### 对裁判有分歧时

- **点赞或点踩**记录对单条模型判词的意见，可以撤销，原始成绩保留。
- **人工校准**需要填写复核人和依据。报告同时展示原始成绩和校准后成绩。硬规则失败和执行异常不能通过人工校准改为通过。
- **项目门禁**对冻结后的全量批次给出上线建议。默认正式通过率至少 85%，要求有可比基线且成绩不回退。有核心模型判分时，默认随机样本人机一致率至少 80%，最少 10 项。缺少必要证据会提示复核。GAUGE 不执行部署。

## 本地数据与隐私

- 从菜单「GAUGE → 在访达中显示项目数据」打开 `~/Library/Application Support/GAUGE/data/`。备份前退出应用，再复制整个目录。
- 应用通过系统 WebKit 展示界面，内置服务使用临时本机端口，只接受当前应用会话。退出应用时服务随之结束。
- 密钥只填在连接鉴权栏。macOS 勾选「将密钥保存在本机钥匙串」后，点击「保存连接」，确认显示「已存入钥匙串」。只测试连接不会保存密钥。换电脑或迁移项目目录后需重新配置。
- 项目资料、连接配置、对话、回查证据和复核记录可能包含敏感信息。分享题集、截图、日志或报告前请逐项脱敏。不要把密钥放进请求模板、PRD 或示例文件。
- 每位成员使用自己的应用和工作区。通过「用例库 → 导出所选」和「导入题集」复用题目，各自配置接口与密钥。

## 开发与验证

构建需要 Apple 芯片 Mac、macOS 14 或更高版本、Xcode 命令行工具、Node.js `26.14.0`、npm 和 Google Chrome。Chrome 仅用于自动化测试。仓库随附与该 Node.js 版本匹配的许可文件。

```sh
git clone https://github.com/MoonPostman1/GAUGE.git
cd GAUGE
npm --prefix Agent-Studio ci --ignore-scripts --no-audit --no-fund
npm run package:mac
npm run test:mac
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 独立运行代码检查、单元测试和两组界面回归，使用临时工作区和本机模拟接口 |
| `npm run package:mac` | 依据运行文件清单构建，执行测试，签名并输出 `同事接入/GAUGE-macOS-Apple-Silicon.zip` |
| `npm run test:mac` | 解压分发包，检查签名、会话隔离、空白工作区、钥匙串组件和包内评测引擎 |

## 反馈与贡献

遇到问题时，请在 [Issues](https://github.com/MoonPostman1/GAUGE/issues) 中说明版本、接入方式、最小复现步骤、预期和实际结果。请用虚构数据替换真实业务内容。

欢迎提交 Pull Request。修改判分逻辑时，请附上可复现的模拟用例和预期结果。提交前运行 `npm test`，并检查改动中是否包含密钥、内部接口地址、项目数据、日志或未脱敏截图。

## 开源许可

GAUGE 原创代码采用 [MIT 许可证](LICENSE)。随应用分发的 Node.js 和第三方组件沿用各自的许可，详见[第三方组件与许可说明](THIRD_PARTY_NOTICES.md)。
