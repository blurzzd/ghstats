import { describe, expect, it } from 'vitest';
import {
  GHSTATS_END_MARKER,
  GHSTATS_START_MARKER,
  mergeMarkedReadmeSection,
} from '@/services/github/profile-readme';

describe('mergeMarkedReadmeSection', () => {
  it('preserves all surrounding content when updating existing GHSTATS markers', () => {
    const existing = [
      '# Hi there!',
      '',
      'My hand-written intro.',
      '',
      GHSTATS_START_MARKER,
      'Old stats block',
      GHSTATS_END_MARKER,
      '',
      '## Contact Me',
      'Email: hello@example.com',
      '',
    ].join('\n');

    const result = mergeMarkedReadmeSection(existing, '## Fresh Stats\nCommits: 123');
    expect(result.hadExistingMarkers).toBe(true);
    expect(result.hasChanges).toBe(true);
    expect(result.mergedContent).toContain('My hand-written intro.');
    expect(result.mergedContent).toContain('## Contact Me\nEmail: hello@example.com');
    expect(result.mergedContent).toContain('## Fresh Stats\nCommits: 123');
    expect(result.mergedContent).not.toContain('Old stats block');
    expect(result.addedCount).toBeGreaterThan(0);
    expect(result.removedCount).toBe(1);
  });

  it('safely appends wrapped markers when README has no existing markers', () => {
    const existing = '# Welcome to my profile\n\nI build cool things.';
    const result = mergeMarkedReadmeSection(existing, '### Stats\nStars: 99');

    expect(result.hadExistingMarkers).toBe(false);
    expect(result.hasChanges).toBe(true);
    expect(
      result.mergedContent.startsWith('# Welcome to my profile\n\nI build cool things.\n\n'),
    ).toBe(true);
    expect(result.mergedContent).toContain(
      `${GHSTATS_START_MARKER}\n### Stats\nStars: 99\n${GHSTATS_END_MARKER}`,
    );
  });

  it('reports hasChanges=false when content inside markers is identical', () => {
    const existing = `${GHSTATS_START_MARKER}\nSame content\n${GHSTATS_END_MARKER}\n`;
    const result = mergeMarkedReadmeSection(
      existing,
      `${GHSTATS_START_MARKER}\nSame content\n${GHSTATS_END_MARKER}`,
    );
    expect(result.hasChanges).toBe(false);
    expect(result.addedCount).toBe(0);
    expect(result.removedCount).toBe(0);
  });
});
