import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight, BookOpen, CalendarDays, ChartColumn, ChevronRight, Globe2, Search,
  Shield, Trophy, UserRound, Bookmark, ClipboardList, SlidersHorizontal, type LucideIcon,
} from "lucide-react";
import { internationalOfficialTournaments } from "../data/international-official-links";
import { PageHeading } from "./components";
import "./npb-data-guide.css";

type Destination = {
  to: string; label: string; detail: string; terms?: string;
  icon: LucideIcon; tone?: "teal" | "gold" | "violet"; soon?: boolean;
};

// Home and the full directory use the same destinations. Searching this index
// never downloads a player list, historical seasons or statistical projections.
const games: Destination = { to: "schedule", label: "日程・結果", detail: "スコア・出場選手", icon: CalendarDays, terms: "公式戦 試合 先発" };
const japan: Destination = { to: "schedule?view=international", label: "日本代表", detail: "大会結果・代表選手", icon: Globe2, tone: "teal", terms: "侍ジャパン 国際試合" };
const compare: Destination = { to: "compare", label: "選手比較", detail: "打率・OPS・防御率", icon: ChartColumn, terms: "打撃 投球 ERA AVG 選手を比べる" };
const teams: Destination = { to: "teams", label: "球団情報", detail: "成績・所属選手", icon: Shield, tone: "teal", terms: "チーム 名鑑 背番号 球団別" };
const records: Destination = { to: "records", label: "記録・表彰", detail: "タイトル・達成記録", icon: Trophy, tone: "gold", terms: "受賞 シーズン記録 順位 公開状況" };
const moves: Destination = { to: "moves", label: "選手の動き", detail: "移籍・FA・契約更改", icon: ArrowLeftRight, tone: "violet", terms: "退団 戦力外 引退 トレード ポスティング" };
const shortcuts = [games, japan, compare, teams, records, moves];

function DestinationLink({ item }: { item: Destination }) {
  return <Link to={`/NPB/${item.to}`} data-tone={item.tone}>
    <item.icon className="guide-icon" size={22} aria-hidden="true" />
    <strong>{item.label}</strong>
    <small>{item.detail}</small>
    {item.soon ? <span className="soon-badge">未収録</span> : <ChevronRight className="guide-next" size={17} aria-hidden="true" />}
  </Link>;
}

export function NpbHomeShortcuts() {
  return <nav className="home-primary-actions" aria-label="野球データの入口">
    <div className="guide-heading"><h2>データを探す</h2>
      <Link to="/NPB/explore">機能一覧<Search size={16} aria-hidden="true" /></Link>
    </div>
    <div className="guide-grid">{shortcuts.map(item => <DestinationLink key={item.to} item={item} />)}</div>
  </nav>;
}

const sections: { title: string; items: Destination[] }[] = [
  { title: "試合・大会", items: [
    games, japan,
    { to: "postseason", label: "ポストシーズン", detail: "CS・日本シリーズの試合と成績", icon: Trophy, tone: "gold", terms: "クライマックスシリーズ" },
    { to: "home?homeView=standings", label: "順位表", detail: "セ・パの勝敗、勝率、ゲーム差", icon: ChartColumn, terms: "リーグ 球団" },
    { to: "season?season=2027", label: "2027年シーズン", detail: "公式日程へのリンクと収録状況", icon: CalendarDays },
  ] },
  { title: "選手・球団", items: [
    { to: "search", label: "選手名鑑", detail: "選手名や球団から成績・プロフィールを探す", icon: UserRound, terms: "検索 打者 投手 打撃 投球 野手" },
    teams, moves,
    { to: "talent", label: "ドラフト・若手選手", detail: "指名年・年齢・出身校から探す", icon: ClipboardList, tone: "violet" },
    { to: "talent/2026?view=results&forecast=final", label: "2026年ドラフト結果", detail: "球団ごとの指名選手", icon: ClipboardList, tone: "violet" },
  ] },
  { title: "成績を比べる", items: [
    compare,
    { to: "team-compare", label: "球団比較", detail: "チームの打撃・投球成績を比べる", icon: ChartColumn, terms: "防御率 ERA 打率 AVG OPS" },
    { to: "history", label: "年度別成績", detail: "過去の成績・球団別の推移", icon: CalendarDays, terms: "キャリア OB 歴代 過去成績" },
    { to: "history?season=2025&role=batting&cohort=schoolYear", label: "同学年・ドラフト同期", detail: "生まれた年度や指名年で比較", icon: ChartColumn },
    { to: "history?cohort=ageSeason&age=26&role=batting", label: "同年齢で比較", detail: "年末の年齢をそろえて年度成績を比較", icon: ChartColumn, terms: "同じ年齢" },
    { to: "data", label: "成績を絞り込む", detail: "球団・指標などの条件で選手を探す", icon: SlidersHorizontal, terms: "打率 本塁打 防御率 OPS データ探索" },
  ] },
  { title: "記録・レポート", items: [
    records,
    { to: "awards", label: "タイトル・表彰", detail: "年度別の受賞選手", icon: Trophy, tone: "gold", terms: "MVP ベストナイン" },
    { to: "milestones", label: "達成記録", detail: "シーズン中に到達した節目", icon: Trophy, tone: "gold" },
    { to: "weekly", label: "週間レポート", detail: "1週間の試合結果", icon: CalendarDays },
    { to: "monthly", label: "月間レポート", detail: "球団の勝敗・得失点と前月比較", icon: CalendarDays },
    { to: "glossary", label: "指標ガイド", detail: "打率・OPS・防御率の読み方", icon: BookOpen, terms: "用語 読み方 ERA AVG" },
  ] },
  { title: "My・保存", items: [
    { to: "my", label: "フォローと保存", detail: "お気に入りの選手・球団と保存した分析", icon: Bookmark, tone: "violet", terms: "バックアップ 復元 履歴 設定" },
    { to: "library", label: "保存した条件・コレクション", detail: "選手を整理して検索や比較を再開", icon: Bookmark, tone: "violet" },
    { to: "watch-center", label: "フォローの変化", detail: "アプリ内で確認した更新", icon: Bookmark, tone: "violet", terms: "watch" },
  ] },
  { title: "未収録のデータ", items: [
    { to: "preseason", label: "オープン戦", detail: "公式戦前の試合", icon: CalendarDays, soon: true },
    { to: "watch", label: "観戦モード", detail: "試合中の情報", icon: CalendarDays, soon: true },
    { to: "matchup", label: "打者と投手の対戦成績", detail: "直接対決の打席結果", icon: ChartColumn, soon: true, terms: "matchup" },
  ] },
];

// Keep the full menu short. A tournament search goes straight to the chosen edition.
const editions: Destination[] = internationalOfficialTournaments.map(event => ({
  ...japan,
  label: event.kind === "apbc" ? `APBC ${event.year}` : event.name,
  detail: event.year === 2027 ? "公式情報・収録状況" : "日本代表の試合・大会情報",
  to: `${japan.to}&tournament=${encodeURIComponent(event.id)}`,
  terms: [event.name, event.kind === "exhibition" ? "強化試合" : event.kind].join(" "),
}));

function withMetric(item: Destination, keyword: string): Destination {
  const metric = keyword === "ops" ? "OPS"
    : ["防御率", "era"].includes(keyword) ? "ERA"
    : ["打率", "avg"].includes(keyword) ? "AVG" : null;
  if (!metric) return item;
  if (item.to === "glossary") return { ...item, to: `glossary?q=${metric}` };
  if (item.to === "team-compare") return { ...item, to: `team-compare?metric=${metric}` };
  if (item.to === "compare" && metric === "ERA") return { ...item, to: "compare?role=pitching" };
  return item;
}

const normalize = (value: string) => value.normalize("NFKC").toLowerCase().trim();

export function NpbDataGuide() {
  const [params, setParams] = useSearchParams();
  const query = params.get("find") ?? "";
  const normalized = normalize(query);
  const words = normalized.split(/\s+/);
  function change(value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set("find", value); else next.delete("find");
    setParams(next, { replace: true });
  }
  const catalog = normalized
    ? [...sections, { title: "日本代表の大会", items: editions }]
    : sections;
  const groups = catalog.map(({ title, items }) => ({
    title, items: items.filter(item => {
      const text = normalize([title, item.label, item.detail, item.terms].join(" ")).replace(/\s+/g, "");
      return words.every(word => text.includes(word));
    }),
  })).filter(group => group.items.length);
  const count = groups.reduce((sum, group) => sum + group.items.length, 0);
  return <div className="screen npb-data-guide">
    <PageHeading eyebrow="NPB" title="機能一覧" />
    <label className="search-field"><Search size={20} aria-hidden="true" />
      <span className="sr-only">機能名・指標名で検索</span>
      <input type="search" value={query} placeholder="例：OPS、同学年、WBC" onChange={event => change(event.target.value)} />
    </label>
    <div className="guide-search-tools">
      {query ? <><span role="status">{count ? `${count}件の機能` : "該当する機能はありません"}</span>
        <button type="button" onClick={() => change("")}>すべて表示</button></> :
        ["OPS", "同学年", "ドラフト", "WBC"].map(term => <button key={term} type="button" onClick={() => change(term)}>{term}</button>)}
    </div>
    {groups.map(group => <section key={group.title}><h2>{group.title}</h2>
      <div className="guide-list">{group.items.map(item => <DestinationLink key={item.to} item={withMetric(item, normalized)} />)}</div>
    </section>)}
  </div>;
}
