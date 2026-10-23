import { describe, expect, it } from 'vitest';
import { classifyEdit, isDirectlyEditable, requiresApprovalRoute } from '../lib/edit-classifier';

describe('lib/edit-classifier (FR-4.9)', () => {
  it('classifies a typo/summary/tag fix as minor', () => {
    expect(classifyEdit({ title: 'Fixed Title' })).toBe('MINOR');
    expect(classifyEdit({ summary: 'Updated summary wording.' })).toBe('MINOR');
    expect(classifyEdit({ tags: ['a', 'b'] })).toBe('MINOR');
    expect(classifyEdit({ functionalGroup: 'CYBERSECURITY' })).toBe('MINOR');
  });

  it('classifies a file replacement as substantive', () => {
    expect(classifyEdit({ fileReplaced: true })).toBe('SUBSTANTIVE');
    expect(classifyEdit({ title: 'x', fileReplaced: true })).toBe('SUBSTANTIVE');
  });

  it('classifies Category/Subcategory/Access Tier changes as substantive', () => {
    expect(classifyEdit({ module: 'BEST_PRACTICES' })).toBe('SUBSTANTIVE');
    expect(classifyEdit({ subcategoryId: 'new-id' })).toBe('SUBSTANTIVE');
    expect(classifyEdit({ accessTier: 'RESTRICTED' })).toBe('SUBSTANTIVE');
  });

  it('fails safe: an unrecognised field is treated as substantive', () => {
    expect(classifyEdit({ unknownField: true } as any)).toBe('SUBSTANTIVE');
  });

  it('a mixed patch with any substantive field is substantive overall', () => {
    expect(classifyEdit({ title: 'x', accessTier: 'PUBLIC' })).toBe('SUBSTANTIVE');
  });

  it('an empty patch is a no-op', () => {
    expect(classifyEdit({})).toBe('NO_OP');
  });

  it('isDirectlyEditable/requiresApprovalRoute agree with the classification', () => {
    expect(isDirectlyEditable({ title: 'x' })).toBe(true);
    expect(requiresApprovalRoute({ title: 'x' })).toBe(false);
    expect(isDirectlyEditable({ fileReplaced: true })).toBe(false);
    expect(requiresApprovalRoute({ fileReplaced: true })).toBe(true);
  });
});
