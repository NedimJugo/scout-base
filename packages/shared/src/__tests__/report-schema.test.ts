import { describe, expect, it } from 'vitest';
import { reportDefinitionSchema } from '../schemas/report.schema.js';

describe('report definition schema', () => {
  it('rejects non-whitelisted report builder columns', () => {
    const res = reportDefinitionSchema.safeParse({
      entity: 'members',
      columns: ['fullName', 'passwordHash; DROP TABLE users;'],
      filterGroups: [],
    });
    expect(res.success).toBe(false);
  });
});
