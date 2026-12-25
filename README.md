# 月隐狼村

面对面玩的狼人杀网页应用，支持普通和自信两种模式。
每人用自己的手机，房主的设备担任自动法官，负责语音和夜间音乐。

## 运行

需要 Node.js 22 或更新版本，不用安装其他依赖。

```sh
PORT=8788 ROOM_DIR=.rooms/parallel node host.js
```

然后打开 http://127.0.0.1:8788/ 。
房主想用手机建房时，在这台电脑的首页点「用手机建房」，会显示自动识别的局域网地址。
在 macOS 上也可以双击 `启动游戏.command`。

## 外网邀请

外网邀请和外网建房需要 [cloudflared](https://github.com/cloudflare/cloudflared/releases)，仓库里不包含这个程序。
请下载适合自己电脑的版本，放到 `vendor/cloudflared` 并允许执行，也可以用 `TUNNEL_BIN` 指定它的位置。
没有它时，游戏仍可在同一局域网内使用。

## 隐私

房主密码和房间数据在首次运行时生成，保存在 `.rooms`，不会提交到仓库。

## 测试

```sh
node --test
```

玩法见 [使用说明](使用说明.md)，开发细节见 [开发交接](开发交接.md)。

## 许可

本项目的代码采用 [MIT 许可](LICENSE)，可以自由使用、修改和再发布，但要保留版权声明。
`public` 里的图片和音频不在 MIT 许可范围内。
字体、图标和 `vendor` 里的第三方组件沿用各自的许可，见 [LICENSES.txt](LICENSES.txt) 和 [cloudflared-LICENSE](vendor/cloudflared-LICENSE)。
