export interface PolicyConfig {
  provider: string;
  account: string;
  operations: Record<string, OperationPolicy>;
}

export interface OperationPolicy {
  allow: boolean;
  constraints?: Constraint[];
  mutations?: Mutation[];
  guards?: Record<string, unknown>;
  allowed_fields?: string[];
  denied_fields?: string[];
  response_policy?: ResponsePolicy;
}

export interface Constraint {
  field: string;
  rule: 'must_equal' | 'must_be_one_of' | 'must_not_be_empty' | 'must_match';
  value?: unknown;
}

export interface Mutation {
  field: string;
  action: 'set' | 'delete' | 'cap';
  value?: unknown;
}

export interface RedactPattern {
  pattern: string;
  replace: string;
}

export interface ResponsePolicy {
  allowed_fields?: string[];
  denied_fields?: string[];
  redact_patterns?: RedactPattern[];
}

export interface ParseResult {
  policy: PolicyConfig;
  warnings: string[];
}

export type PolicyResult =
  | { action: 'deny'; reason: string }
  | {
      action: 'allow';
      mutatedParams: Record<string, unknown>;
      guards?: Record<string, unknown>;
      fieldPolicy?: { allowed_fields?: string[]; denied_fields?: string[] };
      responsePolicy?: ResponsePolicy;
    };
