# 模块接入与文件交付

行为范围见 [需求](requirements.md)，职责与文件交接见 [架构](architecture.md)。Python 作者入口为 `protein_workbench_public.module_api`，该入口只依赖标准库。

## Python 声明

模块提供一个无参数工厂，返回 `Module`。工厂声明节点、配置字段和可选的浏览器入口；配置保存在应用数据目录中，与节点计算参数分开。一个模块的 `nodes` 可声明多个节点。

用户在应用中选择 wheel 文件并填写 `包名.模块名:工厂名`，点击 `Install file`（中文界面为“安装文件”）。应用使用后端 Python 将所选 wheel 离线安装到数据目录的独立包目录，只安装该包；其 `Requires-Dist` 中的依赖须已由部署者装入后端环境。已有环境包可用 `Load installed module`（中文界面为“载入已安装模块”）登记同一公共工厂。安装成功后默认启用。禁用保留设置；卸载删除登记及应用拥有的包目录。随载体发行的官方模块可重新登记其公开入口。安装失败清理本次目录并报告具体原因。 独立安装可以共享 PEP 420 namespace；已有安装占用的普通 Python 包，以及与已有 namespace 重名的候选普通父包，会在加载工厂前拒绝。HTTP 客户端上传使用 `POST /api/module-packages?filename=所选文件名&entry_point=公开工厂`，携带 `Content-Type: application/octet-stream` 和 `X-Workbench-Module-Package: wheel`；应用界面自动填写。登记已有环境包的 `POST /api/modules` 使用 `application/json`。

模块声明的环境字段是凭据、已有模型路径、服务地址或程序位置等字符串。`Module.settings` 以字段名映射说明文字，或映射 `{ "type": "string", "title": "显示名称", "secret": true }`；`secret` 字段在界面中遮蔽显示。载体按声明展示并保存用户值，通过 `Call.settings` 及工具的构造入口提供给所属模块。

```python
from shutil import copyfileobj

from protein_workbench_public.module_api import (
    Delivery, InputPort, Module, Node, Outcome, OutputPort,
)


def execute(call, runtime):
    source = call.inputs["source"][0]
    output = runtime.workdir / "output.bin"
    with source.open(source.entry) as reader, output.open("wb") as writer:
        copyfileobj(reader, writer, length=1024 * 1024)
    return Outcome(outputs={
        "result": [Delivery(
            format="my_lab.binary",
            entry="data",
            files={"data": "output.bin"},
        )],
    })


def module():
    return Module(
        id="my_lab.copy",
        name="Binary copy",
        nodes=(Node(
            id="my_lab.copy_file",
            name="Copy file",
            execute=execute,
            inputs={"source": InputPort(accepts=("my_lab.binary",))},
            outputs={"result": OutputPort(format="my_lab.binary")},
        ),),
    )
```


`Call.inputs` 按端口提供有序数据包，`parameters` 提供节点参数，`settings` 提供模块部署配置。输入包通过 `format`、`entry`、`files` 描述内容，用 `open(文件键)` 获取只读二进制流。模块在自己的公开格式文档中说明文件内容、对应关系与样例，独立消费者据此读取。

## 交付文件

将输出写入 `runtime.workdir`，完成写入并关闭后返回 `Outcome`。`Delivery.files` 的键供包内读取使用，值为该工作目录内的相对来源路径；`entry` 选择其中一个键，可以指向二进制文件。返回后由载体接收文件，模块放弃写权。

大文件使用流读取和写入。浏览器上传实际文件后提交交付描述，下载通过文件入口；文件内容不嵌入计算请求或结果 JSON。

通用 HTTP 包操作为 `POST /api/projects/{target}/adoptions`，正文 `{ "package_id": "所选包 ID" }`，返回目标项目的新包记录；`GET /api/packages/{id}/export.zip` 下载完整 ZIP。归档的 `package.json` 提供 `format`、`entry` 及按包内顺序排列的 `files: [{key, member}]`，原始文件键通过该索引对应 `files/000000` 等安全成员名。所有模块格式均使用这些入口。

教学首次保存和项目复制调用 `POST /api/projects/{source}/copies`，正文提供 `name`、可选的 `flow`、`layout` 和 `input_packages`。`input_packages` 是用户明确保留、尚未绑定节点的输入包 ID 列表；载体将它与各层节点绑定的输入、正式项目中已导入或采用的输入去重，一起复制文件并提交项目。正式项目未绑定节点的输入也保留，未被明确选作输入的运行输出不复制。列表中的包须属于来源项目，教学临时输入也可使用；成功后按普通项目包列表读取新输入。保存失败保留原临时输入，界面在成功后或放弃草稿时通过 `DELETE /api/draft-inputs/{id}` 释放它们。

操作不能完成时，返回 `failed` 和具体 `diagnostics`，或者抛出包含具体原因的异常。已接收的数据包通过应用的包入口重新读取，接收者只使用包内键。

## 后端运行

`Workbench.start(project_id)` 与 `POST /api/projects/{project_id}/runs` 返回已创建的运行记录，初始状态为 `running`。用 `Workbench.get_run(run_id)`、`GET /api/runs/{run_id}` 或项目运行列表查询后续状态；浏览器断开后后端继续执行。`Workbench.cancel_run(run_id)` 与 `POST /api/runs/{run_id}/cancel` 请求取消，模块通过 `runtime.cancelled` 观察信号；任务退出并释放项目租约后恢复编辑。

运行记录的 `groups` 保存连通组成员及配置诊断。`configuration_blocked` 表示组内公开配置不完整或连接不合格；`failed` 表示节点执行或文件交付失败；`blocked` 表示依赖未成功而未执行。`Outcome` 的部分输出在接收成功后仍可查看，失败节点的输出不驱动下游。节点状态、输出包与续算内容在同一次提交后可见。查询发现运行租约已结束而终态未提交时，报告失败并保留已持久接收内容。

`Workbench.continue_run(run_id, node_id)` 与无正文、无 query 参数的 `POST /api/runs/{run_id}/nodes/{node_id}/continue` 继续指定的失败或取消调用。调用的实际包 ID、节点参数、工具参数和工具选择保存在运行记录 `calls` 中。模块获得的 `Call.previous` 为 `Previous(outputs, continuation)`：`outputs` 按端口提供上次接收的只读包，`continuation` 原样提供可选模块私有 JSON；即使 `continuation=None`，已接收输出仍会提供。没有已接收输出映射且私有续算内容为 `None` 时，`Call.previous` 为 `None`，模块从尚未交付的任务开始。模块返回累计完整 `Outcome.outputs`，载体沿用普通文件接收和共同提交入口。`runtime.progress` 收集的消息随本次接收结果保存在节点记录 `progress` 中。

继续操作返回同一运行 ID 的状态；目标成功接收后，原流程中等待该依赖的后继继续调度。已成功节点和其他已经调用的失败、取消节点保持原状态；取消前尚未调用的目标后继可以恢复执行。已成功上游通过接收包参与，续算无需保留其生产模块。缺失本次要执行的节点或所选工具时，安装并启用对应模块后再继续；未来轮次实际需要缺失模块时，在对应新子调用报告原因。更改部署路径或凭据使用模块设置，计算参数的修改通过新启动执行。

## 子流程与轮次

流程的 `nodes` 包含同一层的节点。节点的 `sources` 为每个输入端口保存有序来源清单。固定包使用 `{"kind":"package","id":"包 ID"}`，同层节点输出使用 `{"kind":"output","node":"节点 ID","port":"输出端口"}`，子流程内部引用外层输入使用 `{"kind":"boundary","port":"边界端口"}`。每个来源按交付顺序展开为包，运行按清单顺序传入 `Call.inputs`。普通连线从输出来源导出，每层构成有向无环图。载体提供的 `host.map` 和 `host.repeat` 通过 `scope` 声明边界，例如

```json
{
  "id": "each",
  "type": "host.map",
  "parameters": {},
  "sources": {"items": [{"kind":"package","id":"已采用的包 ID"}]},
  "scope": {
    "inputs": {"items": {"accepts": ["my_lab.binary"], "cardinality": "many", "required": false}},
    "outputs": {"result": {"format": "my_lab.binary", "cardinality": "many"}},
    "item_input": "items",
    "body": {"nodes": [{
      "id": "copy", "type": "my_lab.copy_file", "parameters": {},
      "sources": {"source": [{"kind":"boundary","port":"items"}]}
    }]},
    "output_bindings": [{"output": "result", "node": "copy", "port": "result"}]
  }
}
```

Map 按 `item_input` 的有序包列表创建子图，每次将其中一个包传入该边界端口，其他边界输入原样广播。输出按输入项及输出绑定顺序合并，因此 Map 输出须声明 `many`。空输入产生空输出，不调用子图。一个包内有多少研究对象由模块解释；需要逐对象处理时，先连接理解该格式的拆分节点。

Repeat 使用相同的边界和 `body`，以 `rounds` 指定正整数轮数，以 `feedback` 将下轮输入名映射到本轮输出名，例如 `{"rounds": 3, "feedback": {"items": "result"}}`；省略的反馈端口每轮保持最初输入。Repeat 的输出为最后一轮输出。Map 与 Repeat 可相互嵌套，作用域的输入输出格式、基数及内部连线在所属外层连通组启动前一起检查。内部节点的直接输入也参与项目复制、教学首次保存和缺失模块检查。

运行保留完整 `flow` 快照。根节点沿用画布节点 ID；动态子节点分配普通 ID，在 `nodes[id].location` 记录 `parent_scope`、原 `node_id` 及从 1 开始的 `item` 或 `round`。`scopes[scope_id].iterations` 记录每次子图的 `index`、边界 `inputs`、原节点到动态 ID 的 `nodes` 映射，以及成功交付后的 `outputs`。各轮包通过普通包入口查看、采用和导出。

子调用沿用上面的执行与续算入口。失败阻断依赖和下一轮，独立分支及其他 Map 项继续；部分结果留在子调用中，不作为作用域成功输出。明确继续某个失败或取消子调用后，调度器跳过成功项并推进等待的子图和轮次，其他失败调用保持原状态。若取消发生在项或轮之间，可以对已开始且为 `cancelled` 的作用域调用同一个继续入口，推进尚未开始的调度；失败或取消的叶子调用仍需分别明确继续。后来修改画布不改变旧运行及其未来子调用的参数。

## React 界面

公共类型以 npm 包 `@protein-workbench/module-ui` 分发，包文件随 Python wheel 安装在 `protein_workbench_public/module_ui/`。先安装 `protein-workbench` wheel 并激活其 Python 环境，再在作者项目目录执行：

```bash
SDK_DIR="$(python -I -c 'from importlib.resources import files; print(files("protein_workbench_public").joinpath("module_ui"))')"
npm pack "$SDK_DIR" --pack-destination .
npm install ./protein-workbench-module-ui-0.1.0.tgz react@^19
npm install --save-dev typescript@~5.8.3 @types/react@^19
```

作者使用包名导入类型：

```typescript
import type { ModuleEntry, ModuleActionProps, EditorProps, ViewerProps } from '@protein-workbench/module-ui'
```

类型文件通过作者项目的 `node_modules` 解析；React 19 与 `@types/react` 19 是该包的 peer dependencies。完整作者样例见 `examples/typescript_module/`，其 `tsconfig.json` 使用标准 NodeNext 解析及严格类型检查。编译后仅保留模块自身代码，类型导入被移除。

公共声明集中维护在前端公共包内的 `index.d.ts`。

`Module.ui` 指向模块包附带的浏览器 ES 模块文件。该文件导出 `runtime = { react: 19 }` 和 `register({ React, i18n })`，返回操作入口 `actions`、结果页操作 `resultActions`、节点参数编辑器 `editors` 或格式查看器 `viewers`。

显示名称使用 `DisplayText`：单语言字符串，或 `{ "zh-CN": "预测结构", "en": "Predict structure" }`。模块、节点、工具、端口、工具槽的 `name`，参数与设置的 `title`、参数 `enumLabels`，以及界面操作、查看器名称和工作区标题均支持此类型。缺少当前语言时依次采用英文、中文；单语言字符串按原样显示。标识、格式、枚举值、默认值和文件内容保持原值。

模块用收到的 `i18n` 服务解析自己的词典：

```js
export function register({ React, i18n }) {
  const messages = { open: { 'zh-CN': '打开', en: 'Open' } };
  const t = i18n.translator(messages);
  function Editor() {
    return React.createElement('button', null, t('open'));
  }
  return { editors: [{ node: 'example.edit', component: Editor }] };
}
```

载体注册的组件在语言变化时重新渲染，实例及本地状态保留。词典在模块内维护，`t(key, values)` 支持 `{name}` 插值；`i18n.text(value)` 解析显示声明，`i18n.useLocale()` 供模块自有订阅使用。翻译在渲染时读取；保存界面状态时存语义键或原始内容，避免把初次渲染的译文存成固定状态。独立编辑工作区可呈现共享的 `i18n.LanguagePicker`。

模块可为本地验证错误附上 `displayMessage: DisplayText` 和插值 `values`，通过 `i18n.error(error)` 展示。工具及外部服务的原始错误保留原文。

紧凑编辑器声明 `editors: [{node, component, inline: true}]`，直接显示于节点正文；普通编辑器在参数展开区显示。

参数声明可提供 `title`、`type`、`nullable`、`default`、`enum`、`enumLabels`、`advanced`、`properties`、`additionalProperties`、`items` 和 `prefixItems`，由载体呈现对应控件；显示分组与标题不改变参数值。查看器可用 `defaultFor: [format]` 声明其默认适用的格式。

需要展开工作区的编辑器声明 `editors: [{node, component, workspace: {title, openLabel}}]`。载体在节点上提供打开按钮，保持画布挂载并在其上展开编辑器；模块接收 `onClose()` 返回入口。模块管理本地草稿、预览及撤销，完成时调用一次 `context.update`，成功后调用 `onClose`；取消时释放自己的预览并直接返回。工作区内 `onDraftChange` 仅登记离开提醒，不修改节点或使当前上下文过期。关闭工作区时载体取消该工作区正在执行的预览和临时文件读取，并释放已返回的预览；模块未传取消信号时同样执行。

模块记录的 `installation_id` 标识当前这次安装；启停和设置保留它，卸载重装重新分配。`GET /api/catalog` 返回当前 `ui_url`，载体通过该地址装载界面。入口按当前安装核对，与当前身份不符的地址返回 409。模块入口为单文件 bundle；其依赖沿下述共享和打包约定提供。

载体传入自己安装的 React 19 实例。模块使用这个实例创建元素和调用 hooks；构建模块时将 React 作为共享依赖，产物只保留传入的运行时引用。其他浏览器依赖由模块打包进自己的入口文件。

操作入口通过 `host.createInput` 上传文件并创建输入包，使用 `host.addNode` 和 `host.connect` 编辑流程。查看器通过 `host.readFile` 读取包内文件。同一格式可声明多个具有唯一 `id` 的查看器；载体按“用户已选项 → 声明 `defaultFor` 匹配当前格式的查看器 → 按查看器 ID 排序的首项”顺序确定当前查看器，用户可手动切换。打开另一包时恢复默认；当前查看器被禁用或卸载时按同一优先顺序回退，切换只影响展示。

### 结果页模块操作

`Extensions.resultActions` 声明 `{id, name, component}` 条目，组件接收公开的 `ResultActionProps {host, packages}`。载体在所选结果旁的折叠区中渲染各个操作，并将该结果作为 `packages` 列表传入。模块自行管理显式输入选择、格式、参数与结果展示，并通过 `host.preview` 调用命名临时交互。结果页操作随模块目录/扩展快照发布，运行期间仍可进行只读查看；修改操作遵守常规项目锁。切换项目会卸载结果页操作并结束其临时交互；模块在读取展示数据后应取消挂起请求并释放返回的预览句柄。编辑器接收节点参数、`onChange` 及下面的 `context`；界面遵守 `readOnly` 状态。各接口的参数以公共类型声明为准。

操作绑定发起时的项目会话；切换项目后，旧操作的编辑请求会拒绝。`await host.addNode(...)` 完成后，后续 `addNode` 或 `connect` 调用可立即使用已添加的节点。

## 节点编辑上下文与临时交互

`EditorProps.context` 提供项目、节点、参数快照、有序来源 `sources` 和已确认的 `document`。模块通过 `onChange` 或 `context.update` 提交新参数。载体在接收时复制参数，同一参数快照及其嵌套引用保持稳定。

每个 `context.inputs[port]` 提供固定绑定的 `packages` 和可选交付 `available`。普通节点参数面板的编辑器声明 `samplePorts: ['端口名']` 后，可通过 `samples` 取得用于本次预览的有序数据包。内联或独立工作区编辑器自行管理预览交互。固定来源提供明确绑定的包，动态来源由用户选取已交付样本。样本选择属于编辑会话。模块将用户确认的匹配规则或具体对象选择保存为节点参数，解释这些参数时使用实际传入的 `Call.inputs`。

编辑器保留尚未接受的本地文本时，可调用 `onDraftChange()` 标记未保存编辑而保持已接受参数。无效 JSON 控件须通过 `setCustomValidity` 阻止保存，修正或收到实际新值后清除有效性错误；有效输入只调用 `onChange` 提交参数。同一次输入事件不要先通知草稿变更再提交参数，以免使用已经过期的编辑上下文。

模块在 `Module.interactions` 中声明 `Interaction(id, execute, inputs, parameters)`。处理函数接收公开的 `Call` 和 `Runtime`，返回 `InteractionResult(data=小型展示数据, outputs={名称: Delivery(...)})`。载体核对输入格式及基数，提供明确包、所属模块设置、只读文件访问、工作目录和取消信号；调用不创建运行。返回前关闭文件并放弃写权，工作目录由载体保留到结束或接收完成。

`context.host.preview(id, inputs, parameters, {signal})` 返回 `{id, data, outputs}`；`inputs` 是端口到输入列表的映射；每项为明确包 ID，或 `{interaction: 预览ID, output: 输出名}`。后者必须属于同一项目且符合输入格式；载体在新交互开始时完整复制临时文件，因此后续取消源预览不会破坏新交互。各历史预览独立释放，取消信号可省略。`host.readPreviewFile(id, output, key, {signal})` 读取命名输出的临时文件，可省略取消信号，对应 `GET /api/interactions/{id}/file?output=...&key=...`；文件键只在该输出交付清单内解析。取消时同时中止文件读取并调用 `cancelPreview(id)` 结束预览，释放等待已开始的读取结束或中断。确认采用也等待活动读取结束。HTTP 接受文件后仍保留预览，显式取消才释放；`context.update` 在节点更新成功后自动取消该预览，接收失败时保留草稿和预览供重试。取消正在执行的处理函数时先传递取消信号，待函数返回后才删除工作目录；迟到结果不能再被采用。

`context.update({parameters})` 更新当前节点参数草稿。`context.update({sources: {端口名: 来源清单}})` 一次替换指定端口的全部来源，空清单清除该端口。`context.update({delivery: {interaction: 预览ID, output: 输出名, port: 输入端口}})` 接收文件并以新包替换目标端口的来源。界面生成的文件使用 `delivery: {input: {format, entry, files}, port}`。载体按端口声明核对来源、格式和基数。

节点更新核对发起时的项目会话、目标节点、编辑草稿和运行锁；过期操作或文件接收失败保留原节点。模块捕获本次操作的 `context` 并维护自己的显示请求顺序，防止旧响应覆盖后续界面编辑。确认仅标记未保存，流程与布局由用户手动保存。具体编辑模块及独立消费格式见 [序列与条件编辑](../modules/sequence_edit/FORMAT.md)。

## 安装并运行外部样例

在已安装本项目的 Python 3.12 环境中，从仓库根目录执行：

```bash
.venv/bin/python -m pip install --no-build-isolation --no-deps ./examples/external_module
.venv/bin/python -m pip install --no-build-isolation --no-deps ./examples/independent_consumer
```

按 [README](../README.md) 启动后端和前端。创建项目，在模块管理中分别登记：

```text
workbench_notes:module
workbench_note_consumer:module
```

使用 `Add note input and uppercase node` 操作输入文本创建数据包并添加 `Uppercase note` 节点，再添加 `Count note characters` 节点。在画布上拖线将前者的 `note` 输出端口连到后者的 `note` 输入端口，保存并运行。结果包可通过查看器或文件下载入口读取，重开项目后仍可访问。

生产者发行包为 `workbench-notes-producer`，消费者发行包为 `workbench-note-consumer`。消费者仅依赖载体公共接口，依据生产者公开的 `example.note` 格式独立解析输入。两者的格式说明和样例分别位于 `examples/external_module/src/workbench_notes/` 与 `examples/independent_consumer/src/workbench_note_consumer/` 下的 `FORMAT.md`、`sample/`。

模块包使用标准 Python 构建配置将工厂代码、浏览器入口及格式资源一并安装。登记和设置保存在应用数据目录，重启应用后继续读取。

## 独立编辑成果与端口名称

`Node.document_format` 声明编辑成果格式。模块使用 `context.update({document:{interaction,output}})` 接收一次已预览的成果，载体将包 ID 保存为流程节点的 `document`，保留输入绑定和连线。需要先确认编辑成果才能运行的节点声明 `document_required=True`，载体在连通组启动前检查。执行入口通过 `Call.document` 读取成果包；允许无成果运行的节点可收到 `None`。工作区重开通过 `context.document` 读取。模块决定如何输出该内容；选择新输入及编辑算法由模块处理。项目复制同时复制成果文件并更新引用。

`InputPort.name` 和 `OutputPort.name` 提供可选的用户可读名称，画布优先显示该名称；连线继续使用端口标识。格式兼容性只按 `accepts`/`format` 判断。

## 工具插槽

节点通过 `Node.tools={"位置名称": ToolSlot("作者定义的约定 ID", "显示名称")}` 公开调用位置。实现模块声明 `Module.tools=(Tool(id=..., name=..., slot=..., create=...),)`；`create(settings)` 接收实现所属模块的部署配置并返回可调用对象。`Tool.parameters` 和 `capabilities` 是面向用户的参数与能力声明，载体只保存和展示。

流程节点的 `tools` 按位置名称保存所选实现 ID；`tool_parameters` 按相同位置保存参数字典。载体检查所选实现仍存在且声明相同约定 ID，将可调用对象注入 `Call.tools`，把选择 ID 提供给 `Call.tool_choices`。未安装或已禁用的实现不能执行；保存的选择仍保留。节点通过自己的公开约定解释请求、结果、错误及取消和续算，不枚举实现。

插槽示例见 `modules.folding:module`：调用约定见 [预测工具插槽](../modules/folding/TOOL.md)，独立数据读取说明与样例见 [预测格式](../modules/folding/FORMAT.md)。

## 本地子进程工具

需要机器资源互斥的本地 Adapter 可调用仅依赖标准库的公共入口 `protein_workbench_public.worker_process.run_worker(command, *, cwd, log_path, cancelled, label)`。`command` 为可执行文件及参数列表，`cancelled` 为读取取消状态的无参数函数，`label` 用于错误显示。正常退出后返回；非零退出时报告退出码及日志末尾的具体原因，取消时等待进程清理后报告错误。模块自行准备配置文件并读取结果文件；资源与进程约束见 [本地模型](local-models.md)。

## 官方格式与公共复用入口

- `modules.structure_comparison:module` 提供独立结构比较，参考输入、结果包和公开复用接口见 [比较格式](../modules/structure_comparison/FORMAT.md)。
- `modules.structure_conversion:module` 提供显式结构转换与目标格式比较，公开接口及安装依赖见 [转换格式与接入说明](../modules/structure_conversion/FORMAT.md)。
- `modules.structure_io:module` 提供结构读取、真实位置选择、提取、坐标变换与格式导出，公开 Python 能力、安装依赖与完整结构格式见 [完整结构格式](../modules/structure_io/FORMAT.md)。
