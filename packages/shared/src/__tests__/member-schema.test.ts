import { describe, expect, it } from 'vitest';
import { createMemberSchema } from '../schemas/member.schema.js';

describe('member schema', () => {
  it('enforces minor guardian requirement and joinDate >= dateOfBirth', () => {
    const res = createMemberSchema.safeParse({
      firstName: 'Lejla',
      lastName: 'Hodžić',
      gender: 'FEMALE',
      dateOfBirth: '2012-05-10',
      joinDate: '2010-01-01',
      guardians: [],
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      const messages = res.error.issues.map((i) => i.message);
      expect(messages).toContain('Datum učlanjenja ne može biti prije datuma rođenja');
      expect(messages.some((m) => m.includes('Maloljetni član'))).toBe(true);
    }
  });

});
