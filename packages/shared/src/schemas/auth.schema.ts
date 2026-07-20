import { z } from 'zod';
import { nameFieldSchema, userRoleEnum } from './common.schema.js';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Unesite ispravnu email adresu'),
  password: z.string().min(6, 'Lozinka mora imati najmanje 6 znakova'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Unesite ispravnu email adresu'),
  password: z
    .string()
    .min(8, 'Lozinka mora imati najmanje 8 znakova')
    .max(100, 'Lozinka je preduga'),
  firstName: nameFieldSchema('Ime'),
  lastName: nameFieldSchema('Prezime'),
  role: userRoleEnum,
  unitId: z.string().uuid('Neispravan ID voda').nullable().optional(),
  active: z.boolean().default(true),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = createUserSchema.partial().omit({ password: true }).extend({
  password: z.string().min(8, 'Lozinka mora imati najmanje 8 znakova').optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;
