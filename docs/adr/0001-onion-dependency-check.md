# ADR 0001 バックエンドの依存方向をテストで検査する

バックエンドのオニオンアーキテクチャを維持するため、[architecture.test.ts](../../backend/src/architecture.test.ts) を通常のbackendテストに含める。TypeScriptのASTとバックエンドの `tsconfig.json` に基づくモジュール解決で、import、再エクスポート、型だけの参照、動的import、`require()` を検査する。動的なモジュール参照にも文字列リテラルを使う。

## 依存方向

| 参照元 | 参照できる内部の層（同じ層を含む） |
| --- | --- |
| `domain` | `domain` |
| `application` | `application`、`domain` |
| `infrastructure` | `infrastructure`、`application`、`domain` |
| `presentation` | `presentation`、`application`、`domain` |
| `composition` | `composition` と各内側の層 |
| `src/` 直下のエントリーポイント | `composition` と各内側の層、同じ階層のエントリーポイント |

`presentation` が `domain` を参照するのは、入力の型付けと `DomainError` のHTTP変換などのため。`domain` が依存できる外部モジュールはNode.jsの標準モジュール。`application` は標準モジュールに加え、以下に記録した既存の依存を使用する。

## 既存の例外と外部依存

| 参照元 | 許可する参照と理由 |
| --- | --- |
| `presentation/http/evidence/mock-storage.controller.ts` | `infrastructure/storage/mock-object-storage.ts` と `infrastructure/storage/object-storage.ts`。開発用のコントローラがモック実装を判別し、画像を読み書きする。 |
| `domain/type-guarantees.ts` | `application/ports/object-storage.port.ts` への `import type`。`PhotoAccessGrant` を要するportの型保証に使う。型検査の対象で、ビルドの出力からは除外済み。 |
| `application/usecases/` と `application/shared/task-event-publisher.ts` | 既存のNestJS DIデコレータに必要な `@nestjs/common`。portの定義はこの許可に含まれない。 |
| `application/shared/request-hash.ts` | 冪等性キーのペイロードをRFC 8785で正規化する `json-canonicalize`。 |

検査を単独で実行するには、リポジトリルートで `pnpm --filter @app/backend exec tsx --test src/architecture.test.ts` を使う。層の責務と業務ルールは [バックエンド設計](../design/backend-architecture.md) を参照する。
