# fuzzy-octo-doodle

Next.js(React)のフロントエンドと、コンテナで動く TypeScript バックエンドの pnpm workspace モノレポ。

```text
frontend/         Next.js + React（SSR対応。Next.jsサーバーで実行）
backend/          NestJS + TypeScript HTTP サーバー、PostgreSQLマイグレーション
docs/             要件、設計、開発手順、設計上の決定記録
mise.toml         ツールチェーン固定とタスク定義
```

## セットアップ

[mise](https://mise.jdx.dev/) をインストールし、リポジトリのルートで実行する。Node.js と pnpm は `mise.toml` で固定されている。

```bash
mise install
mise run dev      # DB・backend・frontend・nginx を起動（Docker が必要）。http://localhost:3000 を開く
mise run ci       # CIのverifyジョブで共有する検証（Docker が必要）
```

タスク一覧は `mise tasks` で確認できる。GitHub Actionsは、認証の実DB結合テストとブラウザE2E、ビルド済みfrontendコンテナのHTTPスモークも実行する。ローカルでの認証検証は [Better Authの手順](docs/design/better-auth.md#検証) を参照する。

## ドキュメント

- [開発指示](AGENTS.md) — AIエージェントを使うときの参照資料と検証手順
- [要件](docs/requirements/) — 外部の要件定義書の移行先
- [設計](docs/design/) — [バックエンドのアーキテクチャ](docs/design/backend-architecture.md)、[実行契約](docs/design/contracts.md)、認証、機能別設計
- [開発](docs/development/) — [開発環境](docs/development/backend-dev-environment.md)、[ツールとカバレッジ](docs/development/tooling.md)、[ユースケース実装手順](docs/development/onboarding-usecase.md)、[チーム開発規約](docs/development/contributing-workflow.md)
- [ADR](docs/adr/) — [オニオンアーキテクチャの依存検査](docs/adr/0001-onion-dependency-check.md)など、設計上の決定と理由
