import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { BandsDown } from "@/components/bands/bands-down";
import { bandPath, lanes } from "./bands";

test("time runs down: the same bands turned over their diagonal, with the names on their own band", () => {
  const items = [{ id: "a", name: "A", imageUrl: null, places: [2, 1] }, { id: "b", name: "B", imageUrl: null, places: [1, 2] }, { id: "c", name: "C", imageUrl: null, places: [3, undefined] }];
  const html = renderToStaticMarkup(<BandsDown dates={[{ key: "then", label: "1 May" }, { key: "now", label: "2 May" }]} items={items} followed="a" depth={3} />);
  assert.match(html, /viewBox="0 0 1000 2000"/);
  assert.equal(html.match(/matrix\(0 1 1 0 0 0\)/g)?.length, 4); // the unprinted, and the printed for a phone, a tablet and a computer
  const then = lanes(3, 1), now = lanes(3, 0);
  assert.ok([22, 12, 5.5].every((wide, i) => html.includes(bandPath([then[1], now[0]], { aspect: 1 / now[1].height / wide, keep: [0.8, 0.85, 0.9][i] }))) && html.includes(bandPath([then[2], undefined])));
  assert.deepEqual([...html.matchAll(/--top:([\d.]+)/g)].map(([, top]) => +top), [...then.map(({ top }) => top), now[0].top, now[1].top]);
});
