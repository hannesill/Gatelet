import type { ResponsePolicy } from '../policy/types.js';

export function applyResponsePolicy(
  result: unknown,
  responsePolicy: ResponsePolicy,
): unknown {
  let filtered = result;

  if (responsePolicy.allowed_fields || responsePolicy.denied_fields) {
    filtered = filterFields(filtered, responsePolicy);
  }

  if (responsePolicy.redact_patterns?.length) {
    filtered = redactStrings(filtered, responsePolicy.redact_patterns);
  }

  return filtered;
}

function filterFields(value: unknown, policy: ResponsePolicy): unknown {
  if (Array.isArray(value)) {
    return value.map(item => filterFields(item, policy));
  }

  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;

    if (policy.allowed_fields) {
      const allowed = new Set(policy.allowed_fields);
      const result: Record<string, unknown> = {};
      for (const key of Object.keys(obj)) {
        if (allowed.has(key)) {
          result[key] = filterFields(obj[key], policy);
        }
      }
      return result;
    }

    if (policy.denied_fields) {
      const denied = new Set(policy.denied_fields);
      const result: Record<string, unknown> = {};
      for (const key of Object.keys(obj)) {
        if (!denied.has(key)) {
          result[key] = filterFields(obj[key], policy);
        }
      }
      return result;
    }
  }

  return value;
}

function redactStrings(
  value: unknown,
  patterns: Array<{ pattern: string; replace: string }>,
): unknown {
  if (typeof value === 'string') {
    let result = value;
    for (const rule of patterns) {
      try {
        const re = new RegExp(rule.pattern, 'gi');
        result = result.replace(re, rule.replace);
      } catch {
        // skip invalid regex (defense-in-depth; parser already validates)
      }
    }
    return result;
  }

  if (Array.isArray(value)) {
    return value.map(item => redactStrings(item, patterns));
  }

  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      result[k] = redactStrings(v, patterns);
    }
    return result;
  }

  return value;
}
