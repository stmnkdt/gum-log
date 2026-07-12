# ガムログ 🫧

ガムを食べた数を記録する、日替わりの相棒キャラを集められるトラッカー。

## ローカルで動かす

```bash
npm install
npm run dev
```

表示されたURL（例: http://localhost:5173）をスマホと同じWi-Fiの別デバイスからも
`--host` オプションで開けます:

```bash
npm run dev -- --host
```

## GitHub Pagesに公開する

1. GitHubに新しいリポジトリを作る（例: `gum-log`）
2. `vite.config.js` の `base` をリポジトリ名に合わせる（デフォルトで `/gum-log/` になっています。リポジトリ名を変えたらここも変える）
3. コードをpush:
   ```bash
   git init
   git add .
   git commit -m "first commit"
   git branch -M main
   git remote add origin https://github.com/<your-username>/gum-log.git
   git push -u origin main
   ```
4. GitHubのリポジトリ → **Settings → Pages** で、Source を **GitHub Actions** に設定
5. `main` にpushすると `.github/workflows/deploy.yml` が自動でビルド＆公開します
6. 数分後、`https://<your-username>.github.io/gum-log/` で公開されます

### 手動で公開したい場合（Actionsを使わない）

```bash
npm run deploy
```

（`gh-pages` パッケージが `dist` フォルダを `gh-pages` ブランチにpushします。
その場合はPagesのSourceを `gh-pages` ブランチに設定してください）

## データの保存について

記録と図鑑（コレクション）はブラウザの `localStorage` に保存されます。
同じ端末・同じブラウザなら次に開いたときも記録が残りますが、
別の端末やブラウザ、シークレットモードでは共有されません。
