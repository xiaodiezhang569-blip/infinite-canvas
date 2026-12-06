# 无限画布 · Infinite Canvas

一个零依赖的无限画布 Web 应用，支持平移、缩放、便签、形状、文字、连线与本地保存，可直接部署到 GitHub Pages。

## 功能

- 无限平移 / 滚轮缩放（以光标为中心）
- 元素：便签、矩形、椭圆、文字、元素间连线
- 拖动移动、双击编辑文字、Delete 删除
- 撤销 / 重做（Ctrl+Z / Ctrl+Y）
- 自动保存到浏览器 localStorage
- JSON 导入 / 导出

## 快捷键

| 键 | 工具 |
| --- | --- |
| V | 选择 |
| H | 抓手 |
| N | 便签 |
| R | 矩形 |
| O | 椭圆 |
| T | 文字 |
| L | 连线 |
| Space | 临时抓手 |
| Delete | 删除选中 |
| Ctrl+Z / Ctrl+Y | 撤销 / 重做 |

## 部署到 GitHub Pages

1. 在 GitHub 新建一个仓库，例如 `infinite-canvas`。
2. 把本目录内容推送到仓库的 `main` 分支：

   ```bash
   git init
   git add .
   git commit -m "init infinite canvas"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/infinite-canvas.git
   git push -u origin main
   ```

3. 打开仓库 **Settings → Pages**，把 **Build and deployment → Source** 设为 **GitHub Actions**。
4. 推送后 `.github/workflows/deploy.yml` 会自动运行，完成后在 **Settings → Pages** 看到访问链接，格式为 `https://<用户名>.github.io/<仓库名>/`。

> 如果仓库是私有仓库，GitHub Pages 需要付费方案；公开仓库可免费使用。

## 本地运行

直接双击 `index.html` 即可，或者用任意静态服务器：

```bash
python -m http.server 8000
# 打开 http://localhost:8000
```

## 文件结构

```
index.html                      页面结构
styles.css                      样式
app.js                          画布逻辑
.github/workflows/deploy.yml    GitHub Pages 自动部署
```
