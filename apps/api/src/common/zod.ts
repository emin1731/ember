import { Body, Injectable, type ArgumentMetadata, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { problems } from './problems.js';

export interface ZodDto<T extends z.ZodType> {
  new (): z.infer<T>;
  readonly schema: T;
}

/**
 * Turns a shared Zod schema into a class usable as a parameter type:
 * `class CreateFoodDto extends createZodDto(createFoodSchema) {}`.
 * The global ZodValidationPipe validates any parameter whose type carries a schema.
 */
export function createZodDto<T extends z.ZodType>(schema: T): ZodDto<T> {
  class Dto {
    static readonly schema = schema;
  }
  return Dto as unknown as ZodDto<T>;
}

function schemaOf(metatype: ArgumentMetadata['metatype']): z.ZodType | undefined {
  return (metatype as { schema?: z.ZodType } | undefined)?.schema;
}

function validate(schema: z.ZodType, value: unknown, metadata: ArgumentMetadata): unknown {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw problems.validation(
    result.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : (metadata.data ?? metadata.type),
      message: issue.message,
    })),
  );
}

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const schema = schemaOf(metadata.metatype);
    return schema ? validate(schema, value, metadata) : value;
  }
}

/**
 * Validates the body against a schema given directly, for bodies whose type is a union (a class
 * cannot stand for those): `@ZodBody(foodOrRecipeRequestSchema) body: FoodOrRecipeRequest`.
 */
export const ZodBody = (schema: z.ZodType) =>
  Body({
    transform: (value: unknown, metadata: ArgumentMetadata) => validate(schema, value, metadata),
  });
