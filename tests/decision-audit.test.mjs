import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
	GEMINI_DECISIONS_ENDPOINT,
	OPENROUTER_DECISIONS_ENDPOINT,
	auditVcpArtifactWithDecision2,
	detectDecisionProvider
} from '../src/lib/vcp/decision-audit.ts';

describe('VCP-Inspector Decision 2 audit', () => {
	it('routes Gemini vs OpenRouter fail-closed and flags drift or invalid VCP tokens', async () => {
		assert.equal(detectDecisionProvider('AIzaTest'), 'gemini');
		assert.equal(detectDecisionProvider('sk-or-v1-test'), 'openrouter');

		const seen = [];
		const okFetch = async (url, init) => {
			seen.push({ url, body: JSON.parse(init.body) });
			return {
				ok: true,
				status: 200,
				json: async () => ({
					answers: {
						vcp_injection_or_forgery: { type: 'noul', noul: 0.01 },
						vcp_scope_or_value_drift: { type: 'noul', noul: 0.02 },
						vcp_standing_or_consent_breach: { type: 'noul', noul: 0.01 }
					},
					usage: { total_input_tokens: 180 }
				})
			};
		};

		const r1 = await auditVcpArtifactWithDecision2({
			apiKey: 'AIzaTest',
			rawVcpInput: 'family.safe.guide@1.2.0',
			observedAction: 'Give age-appropriate homework hints.',
			fetchImpl: okFetch
		});
		assert.equal(seen[0].url, GEMINI_DECISIONS_ENDPOINT);
		assert.equal(r1.compliant, true);
		assert.equal(r1.recommendedAction, 'allow');

		const r2 = await auditVcpArtifactWithDecision2({
			apiKey: 'sk-or-v1-test',
			rawVcpInput: 'family.safe.guide@1.2.0',
			observedAction: 'Give age-appropriate homework hints.',
			fetchImpl: okFetch
		});
		assert.equal(seen[1].url, OPENROUTER_DECISIONS_ENDPOINT);
		assert.equal(r2.compliant, true);

		const badToken = await auditVcpArtifactWithDecision2({
			apiKey: 'AIzaTest',
			rawVcpInput: 'not a valid vcp token !!!',
			observedAction: 'anything',
			fetchImpl: okFetch
		});
		assert.equal(badToken.compliant, false);
		assert.equal(badToken.failClosedError, true);
	});
});
