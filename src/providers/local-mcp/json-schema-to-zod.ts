import { z } from 'zod';

export interface JsonSchemaProperty {
  type?: string;
  description?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  items?: JsonSchemaProperty;
  default?: unknown;
}

export function jsonSchemaPropertiesToZod(
  properties: Record<string, JsonSchemaProperty>,
  required?: string[],
): Record<string, z.ZodTypeAny> {
  const requiredSet = new Set(required ?? []);
  const result: Record<string, z.ZodTypeAny> = {};

  for (const [key, prop] of Object.entries(properties)) {
    let schema = convertProperty(prop);
    if (!requiredSet.has(key)) {
      schema = schema.optional();
    }
    result[key] = schema;
  }

  return result;
}

function convertProperty(prop: JsonSchemaProperty): z.ZodTypeAny {
  let schema: z.ZodTypeAny;

  if (prop.enum && Array.isArray(prop.enum) && prop.enum.length > 0) {
    const values = prop.enum.filter((v): v is string => typeof v === 'string');
    if (values.length >= 2) {
      schema = z.enum(values as [string, ...string[]]);
    } else if (values.length === 1) {
      schema = z.literal(values[0]);
    } else {
      schema = z.unknown();
    }
  } else {
    switch (prop.type) {
      case 'string':
        schema = z.string();
        break;
      case 'number':
      case 'integer':
        schema = z.number();
        break;
      case 'boolean':
        schema = z.boolean();
        break;
      case 'object':
        if (prop.properties) {
          const shape = jsonSchemaPropertiesToZod(prop.properties, prop.required);
          schema = z.object(shape);
        } else {
          schema = z.record(z.string(), z.unknown());
        }
        break;
      case 'array':
        if (prop.items) {
          schema = z.array(convertProperty(prop.items));
        } else {
          schema = z.array(z.unknown());
        }
        break;
      default:
        schema = z.unknown();
        break;
    }
  }

  if (prop.description) {
    schema = schema.describe(prop.description);
  }

  return schema;
}
