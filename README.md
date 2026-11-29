# Clarinet Archive · 单簧管曲谱库

一个可自托管、可发布到 GitHub 的单簧管曲谱管理程序。支持上传曲谱文件、整理网络来源、组合检索、分类筛选、收藏、练习记录和 CSV 导出。

本项目不是 IMSLP 官方产品。仓库内置 1450 余条 IMSLP 公开目录元数据和原站链接，不包含第三方乐谱 PDF；具体版本、文件与版权状态必须回到原页面核查。

## 已实现功能

- 每首内置作品均以“英文原名（中文曲名）”展示，所有作曲家均附中文名；中文名、原文名、双语作曲家、作品号均可搜索，支持“莫扎特 协奏曲”等跨字段组合关键词
- 演奏形式、时期、体裁、原作关系、单簧管类型组合筛选
- 按作品名、作曲家或难度排序，当前筛选条件可单独移除
- 1450 余条公开目录按每批 60 条显示，避免大列表拖慢手机
- PDF、MusicXML、MXL、MuseScore 本机导入，单文件上限 20 MB
- 收录文件时自动读取文件名、PDF 首页和 MusicXML 元数据，并与内置目录核对；无法识别的必填字段会明确提示补充
- 本机文件与来源目录可离线搜索、下载备份和删除
- 点击曲谱先进入详情，再打开站内阅读器；PDF 使用 PDF.js 逐页绘制（含 JBig2 扫描件解码），MusicXML、MXL 可排版阅览，MuseScore 文件可下载后用对应软件打开
- 查看文件、下载文件、本地打开三个入口适配电脑与手机；下载保留原始文件名，支持手机系统文件分享，本地打开使用新标签页
- 微信内可直接阅读 PDF；受微信自身限制，保存原文件需按提示改用系统浏览器，支持文件分享的浏览器也可选择“存储到文件”
- 可选上传文件到公开曲谱库，与私人离线副本分开
- 只收录来源链接而不复制原站文件，链接也可只保存在本机
- 作品详情、文件下载、原始来源跳转
- 浏览器本地收藏，刷新后保留
- 曲谱详情可设置练习阶段与每周目标，并直接开始计时
- 练习计时支持暂停、继续和重置，也可手动补记日期、时长、速度与备注
- 练习台与本机曲谱详情内置节拍器，拍号分子／分母均为 1–8，速度为 0–500 BPM
- 练习台汇总本周时长、次数、累计时长、连续天数和最近七天分布
- 计划状态与目标可随时修改，练习记录可确认后删除
- 当前结果导出为带 UTF-8 BOM 的 CSV
- 手机、平板和桌面响应式界面
- 无数据库时也可使用完整内置目录
- PWA 安装与断网启动支持（首次需在线打开一次）

## 离线使用

“收录曲谱 → 上传文件”默认选择“仅保存在本机”。文件保存在浏览器的 IndexedDB 中，不会上传到服务器。导入后可在无网络状态下搜索和打开文件。

练习计划与练习记录只保存在当前浏览器的 localStorage 中，不上传、不自动同步，刷新后仍会保留。清除浏览器数据会同时删除这些练习数据；它们不包含曲谱原文件。

离线副本不会自动同步到其他设备；清除浏览器数据、卸载应用或更换设备前，请在作品详情中使用“下载”备份。浏览器隐私模式可能无法持久保存文件。程序不会批量下载 IMSLP 或其他第三方曲谱。

## 技术结构

- React + TypeScript + Vite
- Hono + tRPC + Zod
- MySQL + Drizzle ORM
- 平台对象存储保存上传文件，数据库只保存文件键和元数据

## 本地启动

要求：Node.js 22+。只使用本机目录时不需要 MySQL：

```bash
git clone <你的仓库地址>
cd clarinet-archive
npm install
npm run dev
```

访问 `http://localhost:3000`。服务器暂时不可用时，界面会使用内置示例或已缓存目录；本机文件和来源条目保存在 IndexedDB 中。

如需启用多人共用的远程目录，请复制 `.env.example` 为 `.env`，填写 `DATABASE_URL`，然后初始化：

```bash
npm run db:push
npm run db:seed
npm run dev
```

### 更新公开目录

内置目录来自 IMSLP 的单簧管独奏、单簧管与钢琴、单簧管与管弦乐队、双单簧管、单簧管与弦乐及其改编分类。需要刷新公开元数据时运行：

```bash
python scripts/import_imslp.py
```

脚本只读取 MediaWiki 公开目录接口，处理分页并按页面 ID 去重，不下载任何乐谱文件。所有内置作品和作曲家均附中文名并保留原文；知名作品与作者采用通行译名，其余采用便于检索的编辑译名或音译，并非原站官方译名。未能可靠判断的时期标为“未分期”。

### 上传文件所需配置

只有选择“上传到公开曲谱库”时才需要对象存储。平台部署时，相关 `KIMI_*` 环境变量由平台自动提供；不要在源码或 GitHub 中写入真实凭据。普通自托管环境没有这些变量时，本机离线导入、目录浏览和来源链接功能仍可使用，公开上传会明确报错。

生产构建：

```bash
npm run check
npm run build
npm start
```

仅发布无需服务器的静态公开版时，使用以下构建；它会直接采用内置目录，并保留本机收录、阅读、下载、收藏和练习功能：

```bash
VITE_STATIC_ONLY=true npx vite build --outDir dist
```

Windows PowerShell 可使用 `$env:VITE_STATIC_ONLY="true"; npx vite build --outDir dist`。

## GitHub Pages

仓库的 `.github/workflows/deploy.yml` 会在 `main` 分支更新时自动构建静态公开版，并发布到：

`https://zzj3067818823-star.github.io/clarinet-archive/`

首次部署时，在仓库的 **Settings → Pages → Build and deployment → Source** 中选择 **GitHub Actions**。之后推送到 `main` 即可自动更新，也可在 **Actions** 中手动运行 **Deploy clarinet archive to GitHub Pages**。

Pages 版本使用 `/clarinet-archive/` 子路径，不包含服务端数据库或对象存储。内置目录、本机收录、站内阅读、下载、收藏、练习台和节拍器可直接使用；本机曲谱和练习记录仍只保存在各自浏览器中，不会跨设备同步。

## Docker

仓库提供 `Dockerfile` 和 `compose.yaml`，可启动应用和 MySQL：

```bash
docker compose up --build
```

首次启动后执行数据库同步和示例数据导入：

```bash
docker compose exec app npm run db:push
docker compose exec app npm run db:seed
```

Windows 上推荐使用 Docker Desktop，并在 PowerShell 中执行以上命令。离线曲谱保存在原电脑的浏览器中，不会随源码压缩包转移；需要迁移时，请在原程序的曲谱详情中逐份下载备份，再到新电脑重新导入。

## 数据与版权

- 代码采用 MIT License。
- MIT License **不适用于**用户上传的乐谱、第三方元数据或外部网站内容。
- 上传者必须确认自己有权分享对应文件，并如实填写版权和许可状态。
- 当前版本采用开放收录模式，没有账号、审核和删除接口；公开部署前应增加身份认证和上传审核。
- 收藏只保存在当前浏览器，不是云端用户数据。
- 示例条目中的版权提示不是法律判断，具体版本应回到原页面核查。

详见 `docs/DATA_POLICY.md`。

## 参与开发

```bash
npm run check
npm run test
npm run build
```

提交前请确认没有密钥、用户文件、批量采集缓存或真实数据库备份。贡献流程见 `CONTRIBUTING.md`。
