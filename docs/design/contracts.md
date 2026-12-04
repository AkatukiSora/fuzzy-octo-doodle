# 実行契約

アプリケーション担当（frontend / backend）が守る契約と、インフラ・CI/CD 担当が提供する契約をここで固定する。
クラウドやデプロイ方式の詳細は契約の外側にあり、アプリケーション担当は意識しなくてよい。

## アプリケーション担当が触る範囲

- `frontend/` — Next.js + React。
- `backend/` — TypeScript の HTTP サーバー。

## インフラ・CI/CD 担当が所有する範囲

- `.github/`、`infra/`、`mise.toml`、`backend/Dockerfile`

これらはアプリケーションコードから参照されない。変更してもアプリケーション担当の作業には影響しない。

## frontend の契約

- `pnpm --filter @app/frontend build` が Next.js のサーバー実行用ビルドを作成する。
- SSR や Route Handlers などのサーバー側ランタイムを利用できる。配信には Next.js サーバーの実行環境が必要。
- バックエンドの URL は環境変数で設定する。ブラウザから直接参照する値には `NEXT_PUBLIC_` 接頭辞を付ける。

## backend の契約

- 1 つの OCI イメージとして `backend/Dockerfile` でビルドされる（ビルドコンテキストはリポジトリルート）。
- `PORT` 環境変数で指定されたポート（既定 8080）で HTTP を待ち受ける。
- `GET /healthz` が HTTP 200 を返す。
- SIGTERM を受けたら接続を閉じて終了する。
- 状態をコンテナ内に保存しない。設定は環境変数で受け取る。
- 長期有効な固定パスワード、アクセスキー、秘密鍵を使わない。DB アクセス実装はアプリケーションロジックから分離する。DB 認証の設計方針は、実行環境の Workload Identity で得る短期認証情報の使用。
- 現行のKubernetes構成では、CloudNativePGのPostgreSQLに対し、Secretからマウントされる `DATABASE_PASSWORD_FILE` とTLSを使う。[配備構成](../../infra/README.md#データベース)を参照する。

## 開発コマンド

`mise.toml` にタスクを定義している。

| コマンド | 内容 |
|---|---|
| `mise run dev` | DB、backend、frontend、nginx をコンテナで起動（http://localhost:3000） |
| `mise run lint` | ESLint（`any` の禁止など） |
| `mise run typecheck` | 型検査 |
| `mise run test` | テスト |
| `mise run build` | ビルド |
| `mise run ci` | `verify` ジョブと共有する検証（lint、型検査、テスト、ビルド、イメージのビルド、Atlasチェックサム。Docker が必要） |

## CI

- Pull Request と `main` への push で [CIワークフロー](../../.github/workflows/ci.yml) を実行する。`verify` ジョブは `mise run ci` とfrontendコンテナのHTTPスモークを実行する。`auth` ジョブは専用DBを使った認証・認可の結合テストとブラウザE2Eを実行する。クラウド認証は行わない。
