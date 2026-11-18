import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { groupPlacements } from '../src/shared/carriage';
import { validateCarriageMap } from '../src/shared/carriageMap';

const placements = validateCarriageMap({
  placements: JSON.parse(
    readFileSync(new URL('../config/carriage-placements.json', import.meta.url), 'utf8'),
  ),
  trips: [],
}).placements;

it('maps exactly the six owner-approved articles, including every approved stop', () => {
  const articles: Record<string, string[]> = {};
  for (const point of placements)
    for (const target of point.targets) {
      if (target.kind === 'post') (articles[target.slug] ??= []).push(point.id);
    }
  for (const stops of Object.values(articles)) stops.sort();
  expect(articles).toEqual({
    '202609.kailash': ['kailash'],
    '2016.turkey.12days': ['turkey'],
    '2019.LasVegas': ['las-vegas'],
    '2018.27days.journal': ['las-vegas', 'seattle', 'wacken'],
    '2014.summary.': ['hangzhou'],
    '2013.ACM.ICPC': ['changsha', 'chengdu'],
  });
});

it('includes all approved photographs, including the New Zealand additions without duplicate or missing mappings', () => {
  const photos: Record<string, string[]> = {};
  for (const point of placements)
    for (const target of point.targets) {
      if (target.kind === 'photo') (photos[target.id] ??= []).push(point.id);
    }
  expect(photos).toEqual({
    '1794325964341-3b42672d-af0': ['aoraki-mount-cook'],
    '1794326066250-a4be427d-380': ['aoraki-mount-cook'],
    '1785487906315-0f1516d5-911': ['kailash'],
    '1785488133451-2dd3635c-20e': ['namnani'],
    '1785487874588-100c266d-9c0': ['namnani'],
    '1785487817063-bef5dcc0-1d4': ['panyang'],
    '1785487765069-d90792fe-7a6': ['peikutso'],
    '1778412675967-ad466534d717b': ['meili'],
    '1778412619474-8bec4ba9a7c98': ['yubeng'],
    '1778412912658-da93140649751': ['kangding'],
    '1778412721400-6d6fe6978bb6e': ['gardens'],
    '1778085459303-dfe5a24ec0eeb': ['bukit-timah'],
    '1778087823724-bcc1bef78f39c': ['aiguille-du-midi'],
  });
});

it('places the Meili photo at the confirmed Feilai viewpoint and keeps Yunnan out of Tibet groups', () => {
  const meili = placements.find((point) => point.id === 'meili')!;
  expect(meili.longitude).toBeCloseTo(98.876, 2);
  expect(meili.latitude).toBeCloseTo(28.441, 2);
  const groups = groupPlacements(placements);
  for (const id of ['1778412675967-ad466534d717b', '1778412619474-8bec4ba9a7c98']) {
    const group = groups.find((point) =>
      point.targets.some((target) => target.kind === 'photo' && target.id === id),
    );
    expect(group).toBeDefined();
    expect(group!.longitude).toBeGreaterThan(98);
    expect(group!.longitude).toBeLessThan(100);
  }
});
