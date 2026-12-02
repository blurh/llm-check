/**
 * Cross-channel token consensus logic.
 * Only applies to text-model token samples; image reports have no tokens array.
 */

import { observed } from './_shared.mjs';

export function compareTokens(reports) {
  const groups = new Map();
  for (const report of reports) {
    for (const token of (report.tokens ?? [])) {
      if (token.consensus === 'unsupported') continue;
      const key = JSON.stringify([report.provider, report.comparisonModel, token.sample]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ channel: report.id, token });
    }
  }
  for (const entries of groups.values()) {
    const votes = new Map();
    const voters = new Set();
    for (const { channel, token } of entries) {
      if (token.error || voters.has(channel)) continue;
      voters.add(channel);
      votes.set(token.input, (votes.get(token.input) ?? 0) + 1);
    }
    const majority = [...votes].find(([, count]) => count > voters.size / 2)?.[0];
    for (const { token } of entries) {
      token.voters = voters.size;
      token.consensusValue = voters.size >= 3 ? majority : undefined;
      token.consensus = token.error ? 'inconclusive'
        : voters.size < 3 ? 'insufficient_channels'
        : majority === undefined ? 'no_majority'
        : token.input === majority ? 'pass' : 'fail';
    }
  }
}
