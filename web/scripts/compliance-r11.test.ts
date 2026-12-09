import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// R10.1 (PR #18) checksums. Covers sources and generated static documents.
const protectedFiles = {
  'content/pages/pricing.json': '1c39a453edc61cf6d3406bf0492afa9431ae9f49924c50de57275515a0b3c2fa',
  'content/pages/refund.json': '83e6918c5dbcf35506953d220a1f168cbd520100afe439dc537c8add9d73c6f0',
  'content/pages/terms.json': '3b32c5255c4a6ce473b0e39922d759037ada9bcfc74eaad22839eec7dd32b0f6',
  'functions/api/waffo/access.ts': '260a7d05f66c3d689ea710405161151ea712ce8566a5284e60fb45d2a822d868',
  'functions/api/waffo/checkout.ts': '340bd07c40ec530117bad555b87c1b499cf180deffc729e90b4fb5f17e7b1487',
  'functions/api/waffo/restore.ts': 'f93b7345eee08c46a30f7790d6d1abacec3ba30837754af34f8907d31fc9af0f',
  'functions/api/waffo/webhook.ts': 'b9f78c30d50b08a169f3512c6a41d053fcb31d297ba74d2cc36f26ad8f9ba4f0',
  'functions/lib/waffo.ts': '296011fb433633661ea133a049e9d7de71f1df0bc9fd4dc46270357d31efd755',
  'pricing/index.html': '01538b74e265940885fc06f7a03547be7d07acaa6f737f23ee9404cc063e68bc',
  'refund/index.html': '6f5dda7050146fb7e3a40f5fd13510ee8752576c21c9e6109504468fe209e9fa',
  'terms/index.html': 'b8b93bb76b1def847c1d923fb7e44b46555f0dca8027ff5ef39279c3c83eed02',
  'public/ads.txt': '12c6a5786aee791c469fc66a85cf7b5db8f91d47e54dc9be3370fababc081584',
};

it.each(Object.entries(protectedFiles))('keeps %s byte-identical to PR #18', (path, sha) => {
  const bytes = readFileSync(new URL(`../${path}`, import.meta.url));
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha);
});
