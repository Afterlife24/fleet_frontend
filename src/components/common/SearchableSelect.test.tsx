import { describe, expect, it } from 'vitest';
import { filterOptions } from './SearchableSelect';

const opts = [
  { value: '1', label: 'ABC-120 · JLG 600S' },
  { value: '2', label: 'XYZ-012 · Genie GS' },
  { value: '3', label: 'ABC-012 · Skyjack' },
  { value: '4', label: 'MNO-100 · Genie 12' },
];

describe('filterOptions', () => {
  it('lists everything alphabetically (numbers in order) when nothing is typed', () => {
    expect(filterOptions(opts, '').map((o) => o.value)).toEqual(['3', '1', '4', '2']);
  });
  it('keeps only matches, best match first, case-insensitively', () => {
    expect(filterOptions(opts, 'abc').map((o) => o.value)).toEqual(['3', '1']);
    expect(filterOptions(opts, 'GENIE').map((o) => o.value)).toEqual(['4', '2']);
    expect(filterOptions(opts, '12').map((o) => o.value)).toEqual(['1', '4', '3', '2']); // word starts first, then matches inside a word
  });
  it('returns nothing when no fleet matches', () => {
    expect(filterOptions(opts, 'zzz')).toEqual([]);
  });
});
