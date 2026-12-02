import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/sim/game.ts';
import { serializeSave } from '../src/sim/save.ts';
import { SAVE_KEY, staleBrokenBackups } from '../src/ui/storage.ts';

const backup = (t: number) => `${SAVE_KEY}.broken-${t}`;

describe('손상 저장 백업 정리', () => {
  it('가장 최근 백업만 남기고 오래된 것을 고른다', () => {
    const stale = staleBrokenBackups([backup(100), backup(400), backup(200), backup(300)], 2);
    expect(stale.sort()).toEqual([backup(100), backup(200)].sort());
  });

  it('시각을 문자열이 아니라 숫자로 비교한다', () => {
    expect(staleBrokenBackups([backup(9), backup(10)], 1)).toEqual([backup(9)]);
  });

  it('저장 키와 다른 키, 형식이 다른 키는 건드리지 않는다', () => {
    const keys = [SAVE_KEY, 'other-app/data', `${SAVE_KEY}.broken-abc`, `${SAVE_KEY}.broken-`, backup(1)];
    expect(staleBrokenBackups(keys, 0)).toEqual([backup(1)]);
  });

  it('남길 개수 이하이면 고를 것이 없다', () => {
    expect(staleBrokenBackups([backup(1), backup(2)], 3)).toEqual([]);
    expect(staleBrokenBackups([], 0)).toEqual([]);
  });
});

describe('더 새 버전의 저장 (#3)', () => {
  function fakeStorage(entries: Record<string, string>) {
    const map = new Map(Object.entries(entries));
    return {
      map,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      key: (i: number) => [...map.keys()][i] ?? null,
      get length() {
        return map.size;
      },
    };
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('손상으로 보고 백업으로 옮기거나 덮어쓰지 않는다', async () => {
    const newer = JSON.stringify({ ...JSON.parse(serializeSave(new Game(1).s)), version: 99 });
    const store = fakeStorage({ [SAVE_KEY]: newer });
    vi.stubGlobal('localStorage', store);
    const storage = await import('../src/ui/storage.ts');
    const loaded = storage.loadStoredSave();
    expect(loaded.state).toBeNull();
    expect(loaded.error).toContain('새로고침');
    expect([...store.map.keys()]).toEqual([SAVE_KEY]);
    expect(storage.savingBlocked()).toBe(true);
    expect(storage.storeSave(new Game(2).s)).toBe(true);
    expect(store.map.get(SAVE_KEY)).toBe(newer);
  });

  it('정말 손상된 저장은 기존처럼 백업으로 옮긴다', async () => {
    const store = fakeStorage({ [SAVE_KEY]: '{not json' });
    vi.stubGlobal('localStorage', store);
    const storage = await import('../src/ui/storage.ts');
    expect(storage.loadStoredSave().error).toContain('손상');
    expect(store.map.has(SAVE_KEY)).toBe(false);
    expect(storage.savingBlocked()).toBe(false);
  });
});
