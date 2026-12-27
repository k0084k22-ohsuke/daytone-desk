import {day} from "./model.mjs";
import {defaultRegion} from "./weather-config.mjs";

// 地域名・予報・リンクは、すべて同じ「府県予報区＋地域コード」（気象庁）から作ります。
const offices = Object.entries({
  "011000":"北海道（宗谷）","012000":"北海道（上川・留萌）","013000":"北海道（網走・北見・紋別）","014100":"北海道（釧路・根室・十勝）",
  "015000":"北海道（胆振・日高）","016000":"北海道（石狩・空知・後志）","017000":"北海道（渡島・檜山）",
  "020000":"青森県","030000":"岩手県","040000":"宮城県","050000":"秋田県","060000":"山形県","070000":"福島県",
  "080000":"茨城県","090000":"栃木県","100000":"群馬県","110000":"埼玉県","120000":"千葉県","130000":"東京都","140000":"神奈川県",
  "150000":"新潟県","160000":"富山県","170000":"石川県","180000":"福井県","190000":"山梨県","200000":"長野県",
  "210000":"岐阜県","220000":"静岡県","230000":"愛知県","240000":"三重県",
  "250000":"滋賀県","260000":"京都府","270000":"大阪府","280000":"兵庫県","290000":"奈良県","300000":"和歌山県",
  "310000":"鳥取県","320000":"島根県","330000":"岡山県","340000":"広島県","350000":"山口県",
  "360000":"徳島県","370000":"香川県","380000":"愛媛県","390000":"高知県",
  "400000":"福岡県","410000":"佐賀県","420000":"長崎県","430000":"熊本県","440000":"大分県","450000":"宮崎県","460100":"鹿児島県",
  "471000":"沖縄県（本島）","472000":"沖縄県（大東島）","473000":"沖縄県（宮古島）","474000":"沖縄県（八重山）"
}).sort(([a],[b]) => a.localeCompare(b));
const $ = id => document.getElementById(id);
const key = "desk-weather";
const label = $("weather"), officeSelect = $("weatherOffice"), areaSelect = $("weatherArea");
const saveButton = $("weatherSave"), status = $("weatherStatus");
const valid = r => Boolean(r && /^\d{6}$/.test(r.office) && /^\d{6}$/.test(r.area)
  && typeof r.officeName === "string" && typeof r.areaName === "string");
let request = 0, listing = 0, updatedAt = 0;

function region() {
  try { const saved = JSON.parse(localStorage.getItem(key)); if (valid(saved)) return saved; } catch {}
  return valid(defaultRegion) ? defaultRegion : null;
}
// 「兵庫県」＋「南部」→「兵庫南部」。「東京都」＋「東京地方」や「大阪府」＋「大阪府」は重ねない。
function placeName({officeName, areaName}) {
  const prefecture = officeName.replace(/（.*$/,""), short = prefecture === "北海道" ? prefecture : prefecture.replace(/[都府県]$/,"");
  if (areaName === prefecture) return short;
  return /^(?:[東西南北中・]+部|内陸|沿岸)/.test(areaName) ? short + areaName : areaName;
}
const linkFor = office => "https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=" + office;
async function forecast(office) {
  const response = await fetch("https://www.jma.go.jp/bosai/forecast/data/forecast/" + office + ".json",{signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error();
  return (await response.json())[0].timeSeries[0];
}
function summary(text) {
  for (const [head,name] of [["晴","晴れ"],["くも","くもり"],["雨","雨"],["雪","雪"]]) if (text.startsWith(head)) return name;
  return text.slice(0,5);
}
async function refresh() {
  const current = region(), turn = ++request;
  if (!current) {
    label.textContent = "天気の地域を選ぶ"; label.title = "";
    label.href = "#"; label.removeAttribute("target"); label.setAttribute("role","button");
    return;
  }
  const name = placeName(current);
  label.href = linkFor(current.office); label.target = "_blank"; label.removeAttribute("role");
  if (label.dataset.area !== current.area) { label.textContent = name + "の天気"; label.dataset.area = current.area; }
  try {
    const series = await forecast(current.office);
    if (turn !== request) return;
    const index = series.timeDefines.findIndex(time => day(time) === day());
    const text = series.areas.find(item => item.area.code === current.area)?.weathers?.[index]?.replace(/\s+/g,"");
    if (!text) throw Error();
    label.textContent = name + "　" + summary(text);
    label.title = "気象庁予報 · " + text;
    updatedAt = Date.now();
  } catch {
    if (turn !== request) return;
    label.textContent = name + "の天気 ↗"; label.title = "気象庁で予報を確認";
  }
}
async function listAreas(selected) {
  const turn = ++listing, office = officeSelect.value;
  areaSelect.replaceChildren(new Option(office ? "読み込み中…" : "先に都道府県を選択",""));
  areaSelect.disabled = saveButton.disabled = true; status.textContent = "";
  if (!office) return;
  try {
    const {areas} = await forecast(office);
    if (turn !== listing) return;
    areaSelect.replaceChildren(...areas.map(({area}) => new Option(area.name,area.code)));
    if (areas.some(({area}) => area.code === selected)) areaSelect.value = selected;
    areaSelect.disabled = saveButton.disabled = false;
  } catch {
    if (turn !== listing) return;
    areaSelect.replaceChildren(new Option("取得できませんでした",""));
    status.textContent = "気象庁の地域一覧を取得できません。通信を確認し、都道府県を選び直してください。";
  }
}
officeSelect.append(new Option("選択してください",""),...offices.map(([code,name]) => new Option(name,code)));
officeSelect.onchange = () => listAreas();
saveButton.onclick = () => {
  const next = {office:officeSelect.value,officeName:officeSelect.selectedOptions[0].text,area:areaSelect.value,areaName:areaSelect.selectedOptions[0].text};
  if (!valid(next)) return;
  try { localStorage.setItem(key,JSON.stringify(next)); }
  catch { status.textContent = "端末に保存できませんでした。ブラウザの保存設定を確認してください。"; return; }
  status.textContent = "天気を「" + placeName(next) + "」に変更しました。";
  refresh();
};
$("appearance").addEventListener("click",() => {
  const current = region();
  officeSelect.value = current?.office || "";
  listAreas(current?.area);
});
label.addEventListener("click",event => {
  if (region()) return;
  event.preventDefault(); $("appearance").click(); officeSelect.focus();
});
const refreshIfOld = () => { if (!document.hidden && region() && Date.now() - updatedAt > 3600000) refresh(); };
setInterval(refreshIfOld,300000);
document.addEventListener("visibilitychange",refreshIfOld);
refresh();
