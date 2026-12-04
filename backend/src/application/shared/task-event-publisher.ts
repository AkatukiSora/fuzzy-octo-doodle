import { Inject, Injectable } from "@nestjs/common";
import { CLOCK } from "../ports/clock.port.ts";
import type { Clock } from "../ports/clock.port.ts";
import { ID_GENERATOR } from "../ports/id-generator.port.ts";
import type { IdGenerator } from "../ports/id-generator.port.ts";
// 通知は今は作らないため、通知の依存はコメントアウトで残す（削除しない）。通知を始めるときは、ここを有効にする。
// import { NOTIFICATION_REPOSITORY } from "../ports/notification.repository.ts";
// import type { NotificationRepository } from "../ports/notification.repository.ts";
import { POST_REPOSITORY } from "../ports/feed.repository.ts";
import type { PostRepository } from "../ports/feed.repository.ts";
import type { Tx } from "../ports/unit-of-work.port.ts";
import type { Post, PostType } from "../../domain/feed/post.ts";
import { parsePostId } from "../../domain/shared/id-parsers.ts";
import type { TaskEvent } from "../../domain/task/task-events.ts";

/**
 * 責務: 遷移関数が返した `TaskEvent` を、タイムラインの投稿に変換して保存する。複数のユースケースが共有する。
 * 変換の規則を 1 か所に置くことで、「どの出来事が、どの投稿になるか」をユースケースごとにずらさない。
 *
 * 通知は今は作らない（モック）。通知の範囲が固まっていないため、「通知は飛ばない」ことを現時点の仕様とする。
 * このクラスは `NotificationRepository` を使わない（依存はコメントアウトで残してある）。通知を始めるときは、コメントアウトを外して `publish` に通知への変換を足す
 * （その前に、通知の種別、宛先、文面を docs の「未決定」で決める）。通知用の `deduplicationKey` の方針は、その時に決める。
 *
 * 全体の流れ: ユースケースが domain の遷移関数を呼ぶ（`{ next, events }` が返る）
 * → `TaskRepository.save` で next を保存する → この `publish(tx, events)` を同じトランザクションで呼ぶ。
 * 呼び出し元: CreateTask、CompleteEvidenceUpload、CreateObjection、WithdrawObjection、定期ジョブ。
 *
 * 実装の方針（対応表は docs/design/backend-architecture.md の「ユースケースと使う部品」）:
 * - TaskCreated → 投稿 `created`
 * - InitialEvidenceSubmitted → 投稿 `reported`
 * - TaskFinalized(failed) → 投稿 `failed`
 * - 上記以外のイベント（AdditionalEvidenceSubmitted、ObjectionAccepted、ObjectionWithdrawn、成功・不確定の TaskFinalized）→ 何もしない。
 *   これらは今は投稿にならず、通知にもしないため、エラーにせず読み飛ばす（イベントの種類の網羅は、`postTypeOf` の `switch` が型で確認する）。
 *
 * 保存には `insertIfAbsent` を使う。同じイベントを再度処理しても重複しない（ジョブの再実行に耐える）。
 * 外部への依頼（請求）はここでは行わない。コミット後にユースケースが行う。
 */
@Injectable()
export class TaskEventPublisher {
  /** 投稿の保存先。`(task_id, post_type)` が一意なので、同じ投稿は 2 件にならない */
  protected readonly posts: PostRepository;
  // 通知の保存先。`deduplicationKey` が一意。通知はモックのため、今は使わない（仕様上は存在する依存なので、コードに残す）。
  // protected readonly notifications: NotificationRepository;
  /** 投稿の ID の採番 */
  protected readonly ids: IdGenerator;
  /** 投稿の作成日時 */
  protected readonly clock: Clock;

  constructor(
    @Inject(POST_REPOSITORY) posts: PostRepository,
    // @Inject(NOTIFICATION_REPOSITORY) notifications: NotificationRepository,
    @Inject(ID_GENERATOR) ids: IdGenerator,
    @Inject(CLOCK) clock: Clock,
  ) {
    this.posts = posts;
    // this.notifications = notifications;
    this.ids = ids;
    this.clock = clock;
  }

  /**
   * イベントを投稿にして保存する。通知は作らない。
   * 投稿にならないイベントは、エラーにせず読み飛ばす。`insertIfAbsent` は同じ `(task_id, post_type)` を 2 件にしない。
   * @param tx 呼び出し元のトランザクション。ユースケースの保存と同時に確定させるため、必ずこれを使う
   * @param events 遷移関数が返したイベント。空でもよい
   */
  async publish(tx: Tx, events: readonly TaskEvent[]): Promise<void> {
    for (const event of events) {
      const postType = postTypeOf(event);
      if (postType === null) continue;
      const post: Post = {
        id: parsePostId(this.ids.uuid()),
        taskId: event.taskId,
        userId: event.ownerId,
        postType,
        createdAt: this.clock.now(),
      };
      await this.posts.insertIfAbsent(tx, post);
    }
  }
}

/**
 * イベントを、投稿の種類にする。投稿にならないイベントは `null`。
 * `switch` は、イベントの種類をすべて書いている。種類が増えると、戻り値の型の検査でここが型エラーになり、投稿にするかを決め忘れない。
 */
function postTypeOf(event: TaskEvent): PostType | null {
  switch (event.type) {
    case "TaskCreated":
      return "created";
    case "InitialEvidenceSubmitted":
      return "reported";
    case "TaskFinalized":
      return event.result === "failed" ? "failed" : null;
    case "AdditionalEvidenceSubmitted":
    case "ObjectionAccepted":
    case "ObjectionWithdrawn":
      return null;
  }
}
