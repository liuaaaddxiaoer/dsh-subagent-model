# DSH 子智能体模型

在 DeepSeek Harness 的输入框模型菜单中，为当前根会话的子智能体单独选择模型和推理等级，不改变主会话的模型。在子智能体会话的输入框旁，还能看到已报告的实际模型。

Choose a model and reasoning effort for subagents in the composer model menu, without changing the parent session's model. Subagent sessions show a read-only badge when they report their resolved model.

![DSH 模型菜单中的子智能体模型和推理等级选项](assets/subagent-model-menu.png)

## 安装

面向 DeepSeek Harness 0.3 Web / Desktop 界面。使用 CLI 安装至 `web` 配置：

```sh
dsh plugin --profile web add github:liuaaaddxiaoer/dsh-subagent-model
```

如果你用的是其他配置，将 `web` 替换为对应的配置名。安装后重启 DeepSeek Harness。

## 使用

1. 打开输入框的模型菜单，点击 **子智能体模型**，可按模型名称或 ID 搜索。
2. 如果该模型提供推理档位，点击 **子智能体推理等级** 选择档位。设置按根会话保存，用于之后创建的子智能体。
3. 选择 **跟随父级模型** 可以清除自定义设置，恢复继承父会话的模型和推理等级。

插件不会新增模型。一次性或外部子智能体如果未报告所用模型，界面不会显示模型标签。更多细节见 [功能说明（英文）](docs/DETAIL.md)。
