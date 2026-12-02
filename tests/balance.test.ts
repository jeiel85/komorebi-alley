import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game.ts';
import type { BuildingType } from '../src/sim/data.ts';

/**
 * 업그레이드 회수 기간 회귀 감시 (#3). DECISIONS.md의 근거 시나리오(봄 맑음, 중반 8곳 + 조율)를
 * `npm run balance`와 같은 방식으로 돌려, 전부 Lv2(가격 ×1.1)는 약 5일, 거기서 Lv3(×1.21)는
 * 약 9일 안에 비용을 회수하는지 본다. 수치를 바꿔 업그레이드가 무의미해지거나 과해지면 실패한다.
 */
const LAYOUT: [BuildingType, number][] = [
  ['ramen', 1],
  ['vending', 3],
  ['bench', 4],
  ['taiyaki', 5],
  ['bookstore', 6],
  ['teahouse', 8],
  ['bakery', 10],
  ['lantern', 12],
  ['kakigori', 13],
];
const TUNE: Partial<Record<BuildingType, number>> = { ramen: 6, vending: 5, taiyaki: 7, bookstore: 6, teahouse: 5, bakery: 5, kakigori: 6 };
const SEEDS = 10;

function day(level: number): { revenue: number; spent: number } {
  let revenue = 0;
  let spent = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const g = new Game(seed);
    g.s.money = 1_000_000;
    g.s.unlocked = g.s.unlocked.map(() => true);
    for (const [type, x] of LAYOUT) {
      const res = g.place(type, x);
      if (!res.ok) throw new Error(`${type}@${x} ${res.reason}`);
    }
    const before = g.s.money;
    for (const b of g.s.buildings) {
      for (let lv = 1; lv < level; lv++) g.upgrade(b.uid);
      const tuning = TUNE[b.type];
      if (tuning === undefined) continue;
      g.setTuning(b.uid, tuning);
      g.setPrice(b.uid, b.price * 0.9 * 1.1 ** (level - 1));
    }
    spent += before - g.s.money;
    g.startBusiness();
    for (let i = 0; i < 2000 && g.phase === 'business'; i++) g.tick(1);
    revenue += g.report!.revenue;
  }
  return { revenue: revenue / SEEDS, spent: spent / SEEDS };
}

describe('업그레이드 회수 기간', () => {
  it('전부 Lv2는 약 5일, 이어서 Lv3는 약 9일에 회수되고 점점 길어진다', () => {
    const lv1 = day(1);
    const lv2 = day(2);
    const lv3 = day(3);
    const payback2 = lv2.spent / (lv2.revenue - lv1.revenue);
    const payback3 = (lv3.spent - lv2.spent) / (lv3.revenue - lv2.revenue);
    expect(payback2).toBeGreaterThan(3.5);
    expect(payback2).toBeLessThan(7.5);
    expect(payback3).toBeGreaterThan(6.5);
    expect(payback3).toBeLessThan(13);
    expect(payback3).toBeGreaterThan(payback2);
  }, 60_000);
});
