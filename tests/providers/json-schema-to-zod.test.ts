import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { jsonSchemaPropertiesToZod } from '../../src/providers/local-mcp/json-schema-to-zod.js';

describe('jsonSchemaPropertiesToZod', () => {
  it('converts string properties', () => {
    const result = jsonSchemaPropertiesToZod(
      { name: { type: 'string' } },
      ['name'],
    );
    expect(Object.keys(result)).toEqual(['name']);
    expect(() => result.name.parse('hello')).not.toThrow();
    expect(() => result.name.parse(123)).toThrow();
  });

  it('converts number and integer properties', () => {
    const result = jsonSchemaPropertiesToZod(
      { count: { type: 'number' }, index: { type: 'integer' } },
      ['count', 'index'],
    );
    expect(() => result.count.parse(42)).not.toThrow();
    expect(() => result.index.parse(10)).not.toThrow();
  });

  it('converts boolean properties', () => {
    const result = jsonSchemaPropertiesToZod(
      { active: { type: 'boolean' } },
      ['active'],
    );
    expect(() => result.active.parse(true)).not.toThrow();
    expect(() => result.active.parse('yes')).toThrow();
  });

  it('marks non-required fields as optional', () => {
    const result = jsonSchemaPropertiesToZod(
      { name: { type: 'string' }, bio: { type: 'string' } },
      ['name'], // bio is not required
    );
    expect(result.name.isOptional()).toBe(false);
    expect(result.bio.isOptional()).toBe(true);
  });

  it('all fields optional when no required array', () => {
    const result = jsonSchemaPropertiesToZod(
      { name: { type: 'string' }, age: { type: 'number' } },
    );
    expect(result.name.isOptional()).toBe(true);
    expect(result.age.isOptional()).toBe(true);
  });

  it('converts enum values to z.enum', () => {
    const result = jsonSchemaPropertiesToZod(
      { color: { type: 'string', enum: ['red', 'blue', 'green'] } },
      ['color'],
    );
    expect(() => result.color.parse('red')).not.toThrow();
    expect(() => result.color.parse('yellow')).toThrow();
  });

  it('converts single enum value to z.literal', () => {
    const result = jsonSchemaPropertiesToZod(
      { status: { type: 'string', enum: ['active'] } },
      ['status'],
    );
    expect(() => result.status.parse('active')).not.toThrow();
    expect(() => result.status.parse('inactive')).toThrow();
  });

  it('converts nested object properties', () => {
    const result = jsonSchemaPropertiesToZod(
      {
        address: {
          type: 'object',
          properties: {
            street: { type: 'string' },
            city: { type: 'string' },
          },
          required: ['street'],
        },
      },
      ['address'],
    );
    expect(() => result.address.parse({ street: '123 Main St', city: 'Springfield' })).not.toThrow();
    expect(() => result.address.parse({ city: 'Springfield' })).toThrow();
  });

  it('converts object without properties to z.record', () => {
    const result = jsonSchemaPropertiesToZod(
      { metadata: { type: 'object' } },
      ['metadata'],
    );
    expect(() => result.metadata.parse({ key: 'value' })).not.toThrow();
  });

  it('converts array with items', () => {
    const result = jsonSchemaPropertiesToZod(
      { tags: { type: 'array', items: { type: 'string' } } },
      ['tags'],
    );
    expect(() => result.tags.parse(['a', 'b'])).not.toThrow();
    expect(() => result.tags.parse([1, 2])).toThrow();
  });

  it('converts array without items to z.array(z.unknown())', () => {
    const result = jsonSchemaPropertiesToZod(
      { data: { type: 'array' } },
      ['data'],
    );
    expect(() => result.data.parse([1, 'two', true])).not.toThrow();
  });

  it('preserves description annotations', () => {
    const result = jsonSchemaPropertiesToZod(
      { name: { type: 'string', description: 'The user name' } },
      ['name'],
    );
    expect(result.name.description).toBe('The user name');
  });

  it('falls back to z.unknown for unsupported types', () => {
    const result = jsonSchemaPropertiesToZod(
      { custom: { type: 'null' as any } },
      ['custom'],
    );
    expect(() => result.custom.parse(null)).not.toThrow();
    expect(() => result.custom.parse('anything')).not.toThrow();
  });

  it('falls back to z.unknown when no type specified', () => {
    const result = jsonSchemaPropertiesToZod(
      { mystery: {} },
      ['mystery'],
    );
    expect(() => result.mystery.parse('anything')).not.toThrow();
  });

  it('handles empty properties', () => {
    const result = jsonSchemaPropertiesToZod({});
    expect(Object.keys(result)).toHaveLength(0);
  });

  it('handles complex nested structures (object with array of objects)', () => {
    const result = jsonSchemaPropertiesToZod(
      {
        events: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              date: { type: 'string' },
            },
            required: ['title'],
          },
        },
      },
      ['events'],
    );
    expect(() => result.events.parse([{ title: 'Meeting', date: '2026-01-01' }])).not.toThrow();
    expect(() => result.events.parse([{ date: '2026-01-01' }])).toThrow();
  });
});
