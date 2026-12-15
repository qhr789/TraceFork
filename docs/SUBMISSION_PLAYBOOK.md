# 高校组提交核对单 · TraceFork 1.1.1

## 1. 先确认赛事认可的接口与授权

高校组规程要求以联通 AI 平台或上海智慧教育平台接口为基础。建议从[赛事官网「联系我们」](https://b-smile.shec.edu.cn/ai-edu-competition/web/index#contact)的高校赛道交流群，确认授权领取入口、精确 Base URL 和模型 ID。不要把 ChatECNU、其他校园网关或模拟结果写成联通元景实测。没有联通授权时，作品的本地功能完成，但不能写“已跑通赛事平台”；若组委会指定不同地址，须根据官方技术文档审查后再接入。

本人拿到适用凭据后，在项目根目录的 Bash/Zsh 运行：

```sh
printf '元景 Access Token：'; read -rs YUANJING_ACCESS_TOKEN; echo
export YUANJING_ACCESS_TOKEN
node scripts/live.js --confirm
unset YUANJING_ACCESS_TOKEN
```

本脚本依次发起两次纯合成的元景请求，可能消耗平台额度。只有两项校验均成功才产生成功结果；加 `--save` 可把脱敏回执存到默认忽略的私有文件。在任何发布前人工核对回执，绝不上传 Key、帐号、学生自述或原始报告。失败码与模型配置见 [API](API.md)。

## 2. 公开仓库

将经核对的源码解压，在参赛者独立控制的 GitHub/Gitee 仓库保留源码、README、API 文档、部署文件、MIT 许可证、可复现基准及可信署名。不要上传凭据、原始学生记录或文件系统临时目录。在未登录的浏览器确认仓库链接可访问。若启用 GitHub Pages，可额外提供静态体验与浏览器版路演；Pages 不包含有凭据的 API。

## 3. 正式材料

使用与 1.1.1 同版的《作品说明书》PDF和可编辑路演 PPTX；网页幻灯片只是预览。申报说明注明生成式 AI 参与了主要初版实现和后续修订，由参赛者逐项审核确认；不要作独立原创或实网成功的未经核验声明。合成测试不是课堂试用，不填活动人数或传播数据。说明材料完成不等于已经报名或获得任何奖项。

## 4. 表单人工核对

在[官方赛事站](https://b-smile.shec.edu.cn/ai-edu-competition/web/index)打开「报名参赛」，按当前页面和组委会通知核对时限、资格及字段。填公开仓库链接，附 1.1.1 版说明书与 PPTX；演示视频如有，可自愿补充，不是必交。完成后保存真实提交回执。
