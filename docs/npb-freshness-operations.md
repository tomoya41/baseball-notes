# NPB公開データ鮮度監視と日次運用

2026-09-25時点。Collectorの既存JST 03:37 scheduleとは別に、Freshness workflowをJST 12:17（UTC 03:17）へ設定する。GitHubの起動遅延はあり得るため、03:37開始の遅れだけを失敗とはしない。判定期限はRepository variable `NPB_FRESHNESS_DEADLINE_HOUR_JST`（未設定時は`12`、0–23の整数）で変更可能。監視はnf3へアクセスせず、公開Pages JSON、Tursoの読取メタデータ、GitHub Actions APIだけを参照する。

## 判定とログ

`expectedEffectiveDate`は実行時点の`Asia/Tokyo`暦日の前日。GitHub Pagesの`data/standings/npb/latest.json`を`no-store`、no-cache header、時刻入りquery parameterでHTTP取得し、既存Zod Schemaで12球団・日付・IDも検証する。HTTP失敗/通信失敗=`unreachable`、JSON/Schema不正=`invalid_payload`、期待より古い=`stale`、未来=`future_date`、一致=`fresh`。0試合の日も日次順位Snapshotがその日付なら`fresh`で、Player Factが0件でも異常にはしない。

公開FreshnessとデータHealthは別。`fresh`かつ対象Dayが`complete`または`no_games`、順位Snapshotが期待日、処理が成功し、Factのある日はBackup Export成功なら`healthy`。日付は新しいがDayが`partial`、Backup失敗、対象Day Run不在、暗号化Artifact欠落等は`warning`。期限以降の古い/到達不能/不正/未来Payloadは`unhealthy`。期限前の古いPayloadは更新待ちの`warning`とし、手動Checkは失敗にしない。到達不能・不正・未来日は期限前でも手動Checkを失敗させる。正午帯の定刻Checkは`healthy`以外をGitHub Actions failureにし、正常時はIssueを作らず静かに成功する。自動再収集はしない。

Tursoから最新scheduled Day Run、最新Day Run、期待日のDay Run、最新成功targetDate、最新順位Snapshot日を読取る。公開が古く、Tursoも古ければ`likelyFault=collector`、Turso順位が期待日に達していれば`likelyFault=publish`。JSON取得/検証の失敗は`delivery`。GitHub Actions APIで最新`event=schedule`のRun結果と同Runの`npb-facts-encrypted-<runId>` Artifactも確認する。Artifactは公開リポジトリでダウンロード可能な**暗号文**であり、7日後に期限切れとなる。DBの`backup_status=exported`はExport成功であり、暗号化・Artifact uploadまで保証する値ではないため、両者を分けて読む。

定時収集で終了試合がある日は、監視対象日の暗号化バックアップを `targetEncryptedBackupArtifact` で確認する。同日分の実行で一覧取得に成功し、ファイルがなければ `missing`、一覧を取得できなければ `unavailable`。最新の実行が別日分の場合や実行自体が見つからない場合は `unverified` となり、順位の公開日が新しくても警告が残る。実行サマリーでは監視対象日と定時実行から推定した対象日を確認できる。

ログにはUTC/JST双方の検査時刻、期待/公開日付、HTTP状態、Day状態・試合/Fact件数、Backup状態、GitHub scheduled RunとArtifact状態をJSONで残す。Turso SecretやBackup鍵はログへ出さない。GitHub Actions failureを第一通知として使い、Issue自動生成はしない。

### 収集対象外の日の切り分け

Dailyの定時実行が確認済み公式戦カレンダーの範囲外で、対象日に保存試合がないことを確認してスキップした場合、従来のライフサイクルレポートを `npb-daily-calendar-skip-YYYY-MM-DD-<run attempt>` の名前で保持する。同日の定時Runが成功し、その最新試行の未失効Artifactがあり、監視側のDB確認でも対象試合・カレンダーの矛盾がなければ `collectionStatus=calendar_skip_verified` と記録する。Artifactを確認できない場合は `calendar_skip_unverified`、保存試合と日程が矛盾する場合は `calendar_review_required`、対象の定時Runが失敗した場合は `scheduled_failure`。JSONとActionsの実行サマリーから収集状態と公開鮮度を別々に確認できる。

収集対象外でも前日基準の `stale` と期限後のfailureを維持する。公開日とDBの保存日が一致し、対象日の定時スキップの証拠がまだない場合、原因は `unknown` と表示する。証拠がそろえば `calendar_skip_verified` を記録する。対象日の定時実行そのものが失敗した場合は `scheduled_failure`。公開日がDBより古ければ配信工程を、HTTPやJSON検証が失敗すれば配信先を調査する。暗号化Fact Backup、保存スナップショットの保持確認、HOTの定時収集証拠はそれぞれ独立の判定を維持する。

新年度も日付を入力とするHOTの7日集計と鮮度判定を使う。年度のカレンダーとSourceを採用した後、最初の収集対象期間でCoverage・部門別の出場条件・定時Run・暗号化Artifact・HTTP readbackを照合する。SeasonとRecordsの固定年度のパス・schemaは、既存2026年の公開先を保持したうえで新年度の配信先を追加する別の変更で扱う。

## 実行と修復

ローカルの公開URL確認：`npm run monitor:npb:freshness`。GitHubでは`NPB published data freshness`を`workflow_dispatch`で起動し、TursoのSecretを含めた診断を確認する。正午の定刻Workflowは独立しているためDaily CollectorにRun自体が無くても公開日付の遅れを検知できる。

異常時は以下の順に確認する。

1. `freshness.status`と`expectedEffectiveDate`/`publishedEffectiveDate`、HTTPコード、UTC/JST時刻を見る。Pagesの[実JSON](https://tomoya41.github.io/baseball-notes/data/standings/npb/latest.json)もcache-bypass付きで開く。
2. `ingestion.latestStandingsDate`、対象日のDay Run、最新scheduled Runの`dayStatus`、complete/partial/failed Game数、Backup状態を見る。GitHubの[Daily Workflow](https://github.com/tomoya41/baseball-notes/actions/workflows/daily-collector.yml)でCollector・readback・Pages deployのどのStepが失敗したか確認する。
3. Tursoに期待日の正常SnapshotがありPagesだけ古い場合は、Daily Workflowの`workflow_dispatch`で`mode=publish`を選ぶ。これはnf3へアクセスせず最新Remote dataを検証して再公開する。公開HTTPの`effectiveDate`を再確認する。
4. JST前日分のCollectorが失敗した場合は、Daily Workflowの`mode=ingest`、`target_date`にその前日を指定し再実行する。同日の再実行はupsertで重複しない。Game Stageが既にcompleteでPlayer Factsだけpartialの場合は`Manual NPB full-day facts verification`の`mode=dry-run`で原因確認後、`mode=repair`、`target_date`を指定する。これはGame単位の検証/Transaction、Turso readback、暗号化Backupを再実行する。
5. **過去日の順位を現在の無日付Sourceページから復元しない。** 前日を過ぎ、当日のRaw Captureもない場合、既存Collectorはその日のStandings/Game Stage修復を拒否する。Fact修復も対象日のGame Stageがcompleteであることを要する。この場合は未復元日として記録し、公開Payloadを偽って進めない。

Source停止はRepository variable `NPB_NF3_ENABLED=false`、Day Factsだけを止める場合は`NPB_DAY_FACTS_ENABLED=false`。正午監視の停止はFreshness workflowを無効化する。停止中も最後の正常なPages Payloadと永久Factを削除しない。

## 実測と次回確認

全試合化後の`event=schedule` Runは2026-09-25 09:26 JST時点で**未発生**。公開APIで見える唯一のscheduled Daily Runは[2026-09-25 06:44 JST開始のRun](https://github.com/tomoya41/baseball-notes/actions/runs/36063406351)で、03:37予定より約3時間7分遅れたが成功した。ただしこれは`NPB_DAY_FACTS_ENABLED=true`設定前の限定収集であり、全試合無人運用の証拠ではない。

[Freshness手動Run #1](https://github.com/tomoya41/baseball-notes/actions/runs/36077514185)は2026-09-25 09:26 JSTに成功。Scheduleを追加した最終版の[手動Run #2](https://github.com/tomoya41/baseball-notes/actions/runs/36077856430)も09:30 JSTに成功した。Pages実HTTP 200、期待/公開`effectiveDate=2026-09-24`、Turso対象Day=`complete`、終了2/完了2/部分0/失敗0、打者53・投手13、`backup_status=exported`を診断した。対象Dayはmanual runであり、最新scheduled Day Runはまだnull。ローカルでは期限を0時にした存在しないURLへのHTTP 404が`unreachable`/exit 1になることも確認した。GitHubのFreshness Workflowは`active`で、JST 12:17のscheduleを設定済み。次回の全試合化後scheduled Daily Runでは、trigger=`schedule`、JST前日target、全final GameとFactのreadback、暗号化Artifact、Pages deploy後の公開日付を確認し、無人End-to-End成立を記録する。

暗号化Backup Artifactは7日保持のみで、長期の別事業者保管ではない。GitHub schedule自体の不実行や監視Workflow自身の不実行を別途保証する外部watchdogは¥0構成に含まれない。Actions failure通知がアカウントで届く設定も運用者が確認する。

## 初回の無人Freshness確認（2026-09-25）

[Scheduled Run #3](https://github.com/tomoya41/baseball-notes/actions/runs/36115227622) は `event=schedule` で17:51 JSTに開始し、17:52 JSTに成功した。予定12:17より約5時間34分遅れたが、実HTTPは200で、期待/公開日付はいずれも2026-09-24、`fresh`、Turso診断の対象Dayは `complete`（終了/完了2、部分/失敗0、打者53・投手13）、順位Snapshotも9月24日、Healthは `healthy`、`likelyFault=null` だった。最新scheduled Daily Runは全試合化前のRunで暗号化Artifactがないが、9月24日のmanual Day RunにはBackup Exportがある。監視の遅延自体はCollector障害と扱わない。次回は全試合化後のDaily `schedule` RunとそのArtifactを別途実測する。
