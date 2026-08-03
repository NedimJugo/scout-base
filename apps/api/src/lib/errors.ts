import type { FastifyReply } from 'fastify';
import { ZodError } from 'zod';

export interface FieldErrors {
  [field: string]: string[];
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fieldErrors?: FieldErrors;
  public readonly meta?: Record<string, unknown>;

  constructor(
    statusCode: number,
    message: string,
    code = 'APP_ERROR',
    fieldErrors?: FieldErrors,
    meta?: Record<string, unknown>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.meta = meta;
  }
}

export function formatZodFieldErrors(error: ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    if (!result[key]) {
      result[key] = [];
    }
    if (!result[key].includes(issue.message)) {
      result[key].push(issue.message);
    }
  }
  return result;
}

export function sendError(reply: FastifyReply, err: unknown): FastifyReply {
  if (err instanceof AppError) {
    return reply.status(err.statusCode).send({
      error: err.message,
      code: err.code,
      fieldErrors: err.fieldErrors,
      meta: err.meta,
    });
  }

  if (err instanceof ZodError) {
    const fieldErrors = formatZodFieldErrors(err);
    const firstMsg = err.issues[0]?.message ?? 'Provjerite unesene podatke';
    return reply.status(400).send({
      error: firstMsg,
      code: 'VALIDATION_ERROR',
      fieldErrors,
    });
  }

  // Prisma unique / FK constraint handling
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const prismaCode = (err as { code: string }).code;
    if (prismaCode === 'P2002') {
      return reply.status(409).send({
        error: 'Zapis s ovim jedinstvenim podacima već postoji u bazi.',
        code: 'DUPLICATE_RECORD',
      });
    }
    if (prismaCode === 'P2003') {
      return reply.status(400).send({
        error: 'Nije moguće izvršiti radnju jer postoje povezani zapisi u bazi.',
        code: 'FOREIGN_KEY_CONSTRAINT',
      });
    }
    if (prismaCode === 'P2025') {
      return reply.status(404).send({
        error: 'Traženi zapis nije pronađen.',
        code: 'NOT_FOUND',
      });
    }
  }

  const message =
    err instanceof Error ? err.message : 'Došlo je do neočekivane greške na serveru.';
  return reply.status(500).send({
    error: message,
    code: 'INTERNAL_ERROR',
  });
}
