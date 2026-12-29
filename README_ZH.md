# Vido

[在线演示](https://vido.yuxino.cn) · [English](README.md) · [简体中文](README_ZH.md)

Vido 2 是用 TypeScript 编写的网页视频播放器，**不依赖框架，也没有运行时依赖**。播放、音量、进度、倍速和字幕控件放在画面下方，使用浏览器原生视频接口。进度条默认显示圆点，也可以换成自己的图片。

## 试用 Vido 2.2.3

从 [GitHub Releases](https://github.com/yuxino/Vido/releases) 下载 `vido-2.2.3.zip` 或 `vido-2.2.3.tgz`。两份发布包都带有构建好的播放器和离线演示，均不含开发工具和编辑器。GitHub 自动生成的 **Source code** 压缩包是整个仓库的源码快照。

解压任一发布包，双击 `demo/index.html` 即可播放并预览时间。要查看缩略图和浏览器回归页，请在包含 `demo/` 和 `dist/` 的目录启动本地 HTTP 服务。

```bash
python3 -m http.server 4321 --bind 127.0.0.1
```

打开[本地演示](http://127.0.0.1:4321/demo/index.html)或[浏览器回归页面](http://127.0.0.1:4321/tests/regression.html)。

播放无声样片，在字幕菜单选择 English 或中文。[演示脚本](demo/demo.js) 在本地生成两条 WebVTT 字幕，双击打开也能试切换。如果站点将 `media-src` 限定为 `'self'`，接入时请给 `tracks` 传入同源的 `.vtt` 文件地址，替代示例使用的 `blob:` 地址。

## 接到网站里

把下面的代码保存为与 `dist/` 同级的 HTML 文件，通过本地 HTTP 服务打开。JavaScript 还没加载时，也能使用原生播放器。

```html
<link rel="stylesheet" href="dist/vido.css">
<div id="player">
  <video controls playsinline preload="metadata" poster="docs/media/vido-motion.jpg">
    <source src="docs/media/vido-motion.mp4" type="video/mp4">
  </video>
</div>
<script type="module">
  import Vido from './dist/vido.js';
  const player = new Vido({
    el: '#player',
    lang: 'zh',
    preview: { src: 'docs/media/vido-frames.jpg', frames: 15, columns: 4 }
  });
</script>
```

也可以传入空容器和 `src`，或者用 `video` 指定已有的视频元素。原来的 `<source>`、`<track>` 会保留。普通网页加载 `dist/vido.min.js` 后，可以用 `new vido(...)` 或 `new Vido(...)`。

**使用打包工具时**，请让包管理器读取从 GitHub Releases 下载的本地压缩包。npm 仓库里的同名包 `vido` 属于另一个项目。例如，把下载的文件放在应用的 `package.json` 旁边，在 `dependencies` 中加入 `"vido": "file:./vido-2.2.3.tgz"`。安装后即可导入播放器和样式。

```ts
import Vido from 'vido';
import 'vido/style.css';

const player = new Vido({ el: wrapper, video, lang: 'zh' });
player.setTheme({ avatar: '/my-avatar.svg', accent: '#555', motion: false });
player.setSource('/another-movie.mp4', '/another-poster.webp');
// 原生视频的方法和事件仍然可用。
await player.video.play();
// 页面组件卸载时清理监听和界面，恢复原生视频按钮。
player.destroy();
```

模块可以在服务端导入。页面挂载后再创建播放器，卸载时调用 `destroy()`。不需要 iframe 或 Vue。已有视频会回到原来的位置，保留当前视频源和播放进度。由 Vido 新建的视频会被移除。自己调用 `player.video.play()` 时，要处理浏览器返回的失败结果。

用 `player.setLanguage('zh')` 或 `player.setLanguage('en')` 原位切换界面语言。播放不会中断，选中的字幕轨道和自定义 `labels` 也会保留。

## 换成自己喜欢的样子

| 选项 | 默认值 | 用途 |
| --- | --- | --- |
| `el` | 必填 | 容器元素或 CSS 选择器 |
| `video` | 容器内第一个视频 | 要接管的原生视频；没有时自动创建 |
| `src`、`poster` | 沿用已有视频 | 视频地址和封面地址 |
| `preview` | 只显示时间 | 预览图配置 `{ src: string, frames: number, columns: number }` |
| `lang` | `'zh'` | `'zh'` 或 `'en'`；`labels` 可覆盖单条文案 |
| `avatar` | 小圆点 | 图片地址或 `false`；支持 SVG、普通图片和图片 blob URL |
| `accent` | 中性深灰 | 进度和焦点颜色，接受 CSS 颜色值 |
| `colors` | `false` | 2–6 个具体 CSS 颜色，组成略粗的分段进度条；`false` 恢复单色 |
| `motion` | `true` | 播放时标记轻轻晃动；始终尊重系统的减少动态效果设置 |
| `autoplay`、`muted`、`loop` | 沿用已有视频 | 原生播放设置；自动播放一定从静音开始 |
| `playsinline` | `true` | 支持时在手机页面内播放 |
| `tracks` | 不新增 | WebVTT 字幕：`{src, srclang, label, default?}` |
| `w`、`h` | 自适应 | 兼容旧版的宽度和视频区域高度，接受 CSS 长度或像素数字 |

`setTheme()` 只更新传入的字段。`avatar: false` 会换回圆点。图片通过 SVG 的 `<image>` 地址加载，不把外部 SVG 代码插进页面。你可以在自己的上传界面里创建图片 blob URL，再传给播放器；不用时由你的应用释放这个 URL。Vido 不上传图片、不记录观看行为，也不保存偏好。

想让进度条带一点柔和的颜色，可以在创建时或 `setTheme()` 里传入：

```ts
player.setTheme({ colors: ['#aaa0e8', '#efb4c5', '#f0d6a3', '#b9cbef'] });
player.setTheme({ colors: false }); // 换回单色。
```

只给进度条上色，按钮仍保持中性。彩色进度条稍粗一点，各段之间留有细小间隔。每组需要 2–6 个浏览器支持的颜色值；整组中有无效颜色时，保留原来的主题。这里不接受 CSS 变量或全局关键字。标记动态效果和系统的减少动态效果设置不受影响。

有字幕轨道时才显示字幕选择。跨域 VTT 需要服务器允许 CORS，并为视频设置 `crossorigin`。画中画和全屏按浏览器能力显示，是否能打开还受权限限制；iPhone 可以使用系统原生全屏。在限制网页音量调节的手机上，用设备音量键。

## 换片时如何处理字幕

切换清晰度时，省略 `tracks` 或用 `player.src = url` 即可保留字幕。换片时，可以替换或清空 Vido 添加的轨道。页面自己提供的轨道始终保留。如果页面字幕正在显示，或观众选了「关闭」，新片的默认字幕仍可手选，不会自动开启。

```ts
player.setSource('/b.mp4', {
  tracks: [{ src: '/b.en.vtt', srclang: 'en', label: 'English' }]
});
player.setSource('/c.mp4', { tracks: [] });
```

2.2.0 起，可以在同一个对象中传入 `poster` 和 `preview`。即使保留字幕，省略封面或预览图也会清除相应的旧图。原有的 `setSource(src, poster?, preview?)` 写法仍然可用。

## 进度条预览

鼠标悬停在进度条上就能看时间，不打断播放。点一下直接跳转。用鼠标或手指拖动时可以先预览，松开才跳转一次。按 Esc 或手势被取消时，播放位置不受影响。只有视频时长有限且大于零时，才能预览和跳转。

要显示缩略图，准备一张雪碧图，在创建播放器或换片时传入 `preview`。`setSource(url)` 和 `player.src = url` 都会清除上一段视频的封面和预览图。

```ts
player.setSource('/clip.mp4', undefined, {
  src: '/clip-frames.webp', frames: 10, columns: 4
});
```

将视频时长按 `frames` 等分，每段取一帧。每格大小相同，从左到右排满 `columns` 列再换行。按上面的配置，60 秒的视频每 6 秒取一帧，每行 4 格，第三行最后两格留空。

Vido 在第一次预览时才请求这张图，只请求一次。没有配置或图片加载失败时，仍会显示时间。Vido 不会从视频中截帧，也不会上传视频。

## 按钮和键盘

控制条按播放器所在容器的宽度调整，宽屏网页里的窄栏也适用。用 Tab 切换按钮、滑块和选择框。页面其他地方的按键不会控制播放器。

- **焦点在进度条上**，按空格/K 切换播放，M 切换静音，F 切换全屏。按 Shift + 左右方向键逐秒预览，按 Enter 跳到预览位置，按 Esc 取消。单按方向键或 Home/End 仍按滑块的原生方式操作。
- **焦点在静音按钮上**，按上下方向键调节音量，每次调整 5 个百分点，需浏览器支持。静音时，按 ↓ 保留原音量，按 ↑ 解除静音并从 5% 开始。
- **焦点在播放器画面上**，空格/K 切换播放，左右方向键前后跳五秒，M 切换静音，F 全屏。点击工具栏按钮后，K、M、F 和左右方向键仍然可用。空格激活当前按钮，音量滑杆和菜单保留各自的按键行为。

速度有 0.5、0.75、1、1.25、1.5、2 倍。加载中会提示，加载失败可以重试。不内置 HLS/DASH 引擎、播放列表、账号或统计功能。浏览器支持哪些格式、服务器是否支持分段读取，仍然会影响播放。

稳定的 `data-vido-control` 名称：`player`、`play`、`seek`、`mute`、`volume`、`speed`、`captions`、`pip`、`fullscreen`、`retry`。进度范围是 0–1000，代表完整时长的比例；音量为 0–1。状态提示使用 `data-vido-role="status"`，根元素的 `data-vido-state` 跟随原生播放/暂停状态。

## 验证与旧版迁移

**仅限源码开发。** 使用 Node 22.13+ 和 pnpm 11.29.1。在仓库根目录执行 `pnpm install --frozen-lockfile --strict-peer-dependencies`，再运行 `pnpm test`。`pnpm run build` 生成 ESM、CommonJS、浏览器全局脚本和 TypeScript 类型声明，同时检查类型，并将浏览器脚本的 gzip 体积限制在 15 KiB 以内。

构建后运行 `python3 scripts/package-player.py <新目录>`，即可在本地生成 ZIP、TGZ 和 `SHA256SUMS`。

回归页面检查 DOM 行为。视频解码和全屏请在目标设备上用演示页验证。测试声音需要另备有声视频。

[1.x → 2.0 迁移说明](docs/migration-v2.md)。Vue 模型方法和旧版 `.v-*` 样式内部接口已移除。

## 演示素材与许可

演示使用已获授权的原创无声动画《晚班列车》（*The evening train*）。视频 `vido-motion.mp4`、封面 `vido-motion.jpg` 和预览雪碧图 `vido-frames.jpg`（15 帧，4 列）均从本地 `docs/media/` 目录加载。

Vido 代码使用 [MIT 许可](LICENSE)。只有旧版 GitHub Pages 演示仍加载 Vue 1.0.26。进度标记见[图片说明](docs/brand-artwork.md)。

## 进度标记

演示默认使用圆点。要试用播放图标，在上面的示例中加入 `avatar: 'avatars/play.svg'`。也可以提供自己的图片地址。旧版内置标记已移除，原来的配置会显示圆点。

## 旧版 GitHub Pages 演示

[旧版演示](https://yuxino.github.io/Vido/)保留在 `docs/`，从 `main` 发布，与当前的 [Vido 2 官网](https://vido.yuxino.cn)独立。
