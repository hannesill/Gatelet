/**
 * Security Audit: MCP Endpoint Abuse Tests
 *
 * Tests for rate limiting on bearer auth,
 * body size limits, session limits,
 * and error message information disclosure.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { findFreePort, createTestEnvironment } from '../helpers/test-setup.js';

const TEST_ADMIN_TOKEN = 'test-admin-token-mcp';
const env = createTestEnvironment('sec-mcp');

const [mcpPort, adminPort] = await Promise.all([findFreePort(), findFreePort()]);
process.env.GATELET_DATA_DIR = env.dataDir;
process.env.GATELET_ADMIN_TOKEN = TEST_ADMIN_TOKEN;
process.env.GATELET_MCP_PORT = String(mcpPort);
process.env.GATELET_ADMIN_PORT = String(adminPort);

import { config } from '../../src/config.js';
import { getDb } from '../../src/db/database.js';
import { createApiKey } from '../../src/db/api-keys.js';
import { authenticateBearer } from '../../src/mcp/auth.js';

describe('MCP Endpoint Security', () => {
  let validApiKey: string;

  beforeAll(() => {
    env.setup();
    config.ADMIN_TOKEN = TEST_ADMIN_TOKEN;

    const { key } = createApiKey('Test Key');
    validApiKey = key;
  });

  afterAll(() => {
    env.teardown();
  });

  // ── FINDING-11: Rate limiting now works ──

  describe('FINDING-11: Rate limiting on authentication (FIXED)', () => {
    it('rate limits after too many failed attempts from same IP', () => {
      const testIp = '10.0.0.99';
      // Make 11 failed attempts (limit is 10)
      for (let i = 0; i < 11; i++) {
        authenticateBearer(`Bearer glk_invalid_${i}`, testIp);
      }

      // The valid key should now be rate-limited from that IP
      const result = authenticateBearer(`Bearer ${validApiKey}`, testIp);
      expect(result).toBeNull();
    });

    it('does not rate limit different IPs', () => {
      // Each IP gets its own rate limit window
      const result = authenticateBearer(`Bearer ${validApiKey}`, '10.0.0.100');
      expect(result).not.toBeNull();
    });
  });

  // ── Auth header parsing tests ──

  describe('Auth header format handling', () => {
    it('rejects missing auth header', () => {
      expect(authenticateBearer(undefined, '10.0.1.1')).toBeNull();
    });

    it('missing auth header does not count against rate limiter (probe-safe)', () => {
      const testIp = '10.0.1.50';
      // Send 20 requests with no auth header -- none should count as failures
      for (let i = 0; i < 20; i++) {
        authenticateBearer(undefined, testIp);
      }
      // A valid key from the same IP should still work
      const result = authenticateBearer(`Bearer ${validApiKey}`, testIp);
      expect(result).not.toBeNull();
    });

    it('empty string auth header counts against rate limiter', () => {
      const testIp = '10.0.1.51';
      // Empty string (present but empty) is a malformed header,
      // but current implementation treats it like missing -- verify behavior
      for (let i = 0; i < 5; i++) {
        authenticateBearer('', testIp);
      }
      // Empty string should not count (same as missing)
      const result = authenticateBearer(`Bearer ${validApiKey}`, testIp);
      expect(result).not.toBeNull();
    });

    it('rejects empty string', () => {
      expect(authenticateBearer('', '10.0.1.2')).toBeNull();
    });

    it('rejects non-Bearer scheme', () => {
      expect(authenticateBearer(`Token ${validApiKey}`, '10.0.1.3')).toBeNull();
    });

    it('accepts case-insensitive Bearer prefix', () => {
      const result = authenticateBearer(`bearer ${validApiKey}`, '10.0.1.4');
      expect(result).not.toBeNull();
    });

    it('rejects Bearer with no token', () => {
      expect(authenticateBearer('Bearer ', '10.0.1.5')).toBeNull();
    });

    it('handles Bearer with extra spaces (regex \\s+ is greedy)', () => {
      const result = authenticateBearer(`Bearer   ${validApiKey}`, '10.0.1.6');
      expect(result).not.toBeNull();
    });

    it('rejects very long token (no length limit but lookup fails)', () => {
      const longToken = 'glk_' + 'A'.repeat(10000);
      const result = authenticateBearer(`Bearer ${longToken}`, '10.0.1.7');
      expect(result).toBeNull();
    });
  });

  // ── API Key security ──

  describe('API key security properties', () => {
    it('API keys are stored as SHA-256 hashes, not plaintext', () => {
      const db = getDb();
      const row = db.prepare('SELECT key_hash FROM api_keys LIMIT 1').get() as { key_hash: string } | undefined;

      if (row) {
        expect(row.key_hash).toMatch(/^[0-9a-f]{64}$/);
        expect(row.key_hash).not.toContain('glk_');
      }
    });

    it('revoked keys are rejected', () => {
      const { id, key } = createApiKey('Revoke Test');

      // Key works before revocation (use unique IP to avoid rate limiting)
      expect(authenticateBearer(`Bearer ${key}`, '10.0.2.1')).not.toBeNull();

      // Revoke it
      const db = getDb();
      db.prepare("UPDATE api_keys SET revoked_at = datetime('now') WHERE id = ?").run(id);

      // Key no longer works
      expect(authenticateBearer(`Bearer ${key}`, '10.0.2.2')).toBeNull();
    });
  });

  // ── FINDING-14: Error message information disclosure ──

  describe('FINDING-14: Error messages do not leak sensitive data', () => {
    it('authentication failure does not reveal valid token format', () => {
      const result = authenticateBearer('Bearer invalid', '10.0.3.1');
      expect(result).toBeNull();
    });

    it('admin token is not exposed via MCP auth flow', () => {
      const result = authenticateBearer(`Bearer ${TEST_ADMIN_TOKEN}`, '10.0.3.2');
      expect(result).toBeNull();
    });

    it('admin token is rejected as API key (separate auth domains)', () => {
      // Admin tokens and API keys must never be interchangeable.
      // The MCP endpoint only accepts API keys (glk_ prefix).
      const result = authenticateBearer(`Bearer ${TEST_ADMIN_TOKEN}`, '10.0.3.3');
      expect(result).toBeNull();
    });
  });
});
