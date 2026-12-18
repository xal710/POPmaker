import { chooseSearchCard, parseSearchResultCards, resolveSearchQueries } from "../server/hareruya";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    console.error("NG", message);
    process.exit(1);
  }
}

const masterBall = resolveSearchQueries("ラプラス (マスターボールミラー)〈131/165〉[SV2a]");
assert(
  masterBall[0] === "ラプラス:マスターボールミラー 131/165 SV2a-Ma",
  `master ball first query: ${masterBall[0]}`,
);
assert(masterBall.includes("131/165 SV2a-Ma"), "includes variant pack query");
assert(masterBall.includes("131/165 SV2a"), "includes base pack query");

const normal = resolveSearchQueries("ムク〈117/081〉[M5]");
assert(normal[0] === "ムク 117/081 M5", `normal first query: ${normal[0]}`);
assert(normal.includes("117/081 M5"), "includes number pack query");

const searchHtml = `
<div class="card-wrapper">
  <a href="/products/111?variant=1"></a>
  <img src="//www.hareruya2.com/cdn/shop/files/a.jpg?v=1&amp;width=533">
  <div class="card__information" alt="状態A">
    <h3 class="card__heading h5">うねりの大海(D){スタジアム}〈046/049〉[MMB-b]</h3>
  </div>
</div>
<div class="card-wrapper">
  <a href="/products/111?variant=2"></a>
  <img src="//www.hareruya2.com/cdn/shop/files/a.jpg?v=1&amp;width=533">
  <div class="card__information" alt="状態B">
    <h3 class="card__heading h5">【状態B】うねりの大海(D){スタジアム}〈046/049〉[MMB-b]</h3>
  </div>
</div>
<div class="card-wrapper">
  <a href="/products/222"></a>
  <img src="//www.hareruya2.com/cdn/shop/files/b.jpg?v=2&width=360">
  <div class="card__information" alt="">
    <h3 class="card__heading h5">ピカチュウ(C){雷}〈025/165〉[SV2a]</h3>
  </div>
</div>`;

const parsed = parseSearchResultCards(searchHtml);
assert(parsed.length === 3, `parsed ${parsed.length}`);
assert(parsed[0]?.imageUrl === "https://www.hareruya2.com/cdn/shop/files/a.jpg?v=1", parsed[0]?.imageUrl ?? "");

const cardName = "うねりの大海〈046/049〉[MMB-b]";
const preferred = chooseSearchCard(cardName, parsed);
assert(preferred?.title === "うねりの大海(D){スタジアム}〈046/049〉[MMB-b]", preferred?.title ?? "");
assert(preferred?.condition === "状態A", "prefers condition A when both have an image");

const conditionBOnly = chooseSearchCard(cardName, [parsed[1]!]);
assert(conditionBOnly?.imageUrl === parsed[1]?.imageUrl, "uses the condition B image");
assert(!conditionBOnly?.title.includes("状態"), conditionBOnly?.title ?? "");

const imageOnlyOnB = chooseSearchCard(cardName, [
  { ...parsed[0]!, imageUrl: null },
  parsed[1]!,
]);
assert(imageOnlyOnB?.condition === "状態B", "uses condition B when A has no image");

console.log("OK search query order");
console.log("master ball:", masterBall);
console.log("normal:", normal);
