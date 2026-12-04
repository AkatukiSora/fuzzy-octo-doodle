# Doneeの開発指示

## 作業前に読む資料

- [実行契約](docs/design/contracts.md) でアプリケーションとインフラ・CI/CDの担当範囲を確認する。
- backendでは [アーキテクチャ](docs/design/backend-architecture.md) と [ユースケース実装手順](docs/development/onboarding-usecase.md) を読む。frontendでは [frontend/AGENTS.md](frontend/AGENTS.md) に従う。
- ブランチ、検証、Draft PR、レビューは [チーム開発規約](docs/development/contributing-workflow.md) に従う。コミット、push、PR作成は依頼に含まれる場合に行う。

## 実装時に守ること

- backendの依存は外側から内側へ向ける。業務ルールは `domain`、処理の手順とportは `application`、入力検証とHTTP変換は `presentation`、外部サービスの実装は `infrastructure`、DIによる組み立ては `composition` に置く。[依存方向と既存例外](docs/adr/0001-onion-dependency-check.md) を参照する。
- `any` やunsafe操作を避ける。backendの型アサーションは既存の規約に従う。境界で入力を検証し、`parse*` や `authorize*` で名目型・権限を確定する。状態遷移、排他、トランザクション、冪等性はアーキテクチャの規約に従う。
- `.github/`、`infra/`、`mise.toml`、`backend/Dockerfile` など、インフラ・CI/CD担当の所有範囲に変更が必要なら、対象と理由を担当者へ報告する。

## 検証

- 提出前に `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` を実行する。実行結果、失敗、スキップを報告する。
- 認証・認可の変更は [認証の検証手順](docs/design/better-auth.md#検証) に従い、使い捨てDBで確認する。検証コマンドとカバレッジの対象は [ツールとパッケージの管理](docs/development/tooling.md) を参照する。
