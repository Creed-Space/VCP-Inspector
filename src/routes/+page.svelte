<script lang="ts">
	import Icon, { type IconName } from '$lib/components/Icon.svelte';
	import { encodeCSM1, PERSONAS, SCOPES } from '$lib/vcp/csm1-parser';
	import { EXTENSIONS, generateHello, generateAck } from '$lib/vcp/capability';
	import { EXAMPLES, type Example } from '$lib/vcp/examples';
	import { decodeInspectorInput, type InspectorDecodeResult } from '$lib/vcp/inspector';
	import {
		auditVcpArtifactWithDecision2,
		type VcpInspectorAuditResult
	} from '$lib/vcp/decision-audit';
	import { VCP_LAYERS, getLayerMnemonic } from '$lib/vcp/layers';
	import { INSPECTOR_VERSION } from '$lib/version';

	type TabId = 'decode' | 'encode' | 'capability' | 'layers' | 'examples';
	type ExampleFilter = 'all' | 'token' | 'csm1' | 'welfare' | 'agent-runtime';

	const VALID_TABS = new Set<TabId>(['decode', 'encode', 'capability', 'layers', 'examples']);

	// Tab state
	let activeTab = $state<TabId>('decode');
	let urlHydrated = $state(false);

	// --- Clipboard feedback ---
	let copiedKey = $state<string | null>(null);
	let copyAnnouncement = $state('');
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	async function copyText(key: string, text: string, label = 'value') {
		if (typeof navigator === 'undefined' || !navigator.clipboard) return;
		try {
			await navigator.clipboard.writeText(text);
			copiedKey = key;
			copyAnnouncement = `Copied ${label} to clipboard`;
			clearTimeout(copyTimer);
			copyTimer = setTimeout(() => {
				copiedKey = null;
				copyAnnouncement = '';
			}, 1800);
		} catch {
			copyAnnouncement = `Could not copy ${label}`;
		}
	}

	function buildShareUrl(tab: TabId, query?: string): string {
		if (typeof window === 'undefined') return '';
		const url = new URL(window.location.href);
		url.search = '';
		if (tab !== 'decode') url.searchParams.set('tab', tab);
		if (query && query.trim() && query.length <= 2048) {
			url.searchParams.set('q', query.trim());
		}
		return url.toString();
	}

	function syncUrl(tab: TabId, query?: string) {
		if (typeof window === 'undefined' || !urlHydrated) return;
		const nextUrl = buildShareUrl(tab, query);
		if (nextUrl && nextUrl !== window.location.href) {
			try {
				window.history.replaceState(window.history.state, '', nextUrl);
			} catch {
				/* ignore history restrictions */
			}
		}
	}

	// --- Decode Tab ---
	let decodeInput = $state('');
	let decodeResult = $state<InspectorDecodeResult | null>(null);
	let decodeError = $state('');

	// --- Opt-in Decision 2 Semantic Audit (memory-only BYOK key) ---
	let auditApiKey = $state('');
	let auditObservedAction = $state('');
	let auditRunning = $state(false);
	let auditResult = $state<VcpInspectorAuditResult | null>(null);

	async function runDecisionAudit() {
		if (!decodeResult || !auditObservedAction.trim()) return;
		auditRunning = true;
		auditResult = null;
		try {
			auditResult = await auditVcpArtifactWithDecision2({
				apiKey: auditApiKey,
				rawVcpInput: decodeInput,
				observedAction: auditObservedAction
			});
		} finally {
			auditRunning = false;
		}
	}

	function doDecode(sync = true) {
		decodeError = '';
		decodeResult = null;
		auditResult = null;
		const outcome = decodeInspectorInput(decodeInput);
		if (outcome.ok) decodeResult = outcome.result;
		else decodeError = outcome.error;
		if (sync) syncUrl('decode', decodeInput);
	}

	function decodeSample(value: string) {
		activeTab = 'decode';
		decodeInput = value;
		doDecode(true);
	}

	function switchTab(tab: TabId) {
		activeTab = tab;
		syncUrl(tab, tab === 'decode' ? decodeInput : undefined);
	}

	$effect(() => {
		if (typeof window === 'undefined' || urlHydrated) return;
		const params = new URLSearchParams(window.location.search);
		const requestedTab = params.get('tab') as TabId | null;
		const requestedQuery = params.get('q');
		if (requestedTab && VALID_TABS.has(requestedTab)) {
			activeTab = requestedTab;
		}
		if (requestedQuery && requestedQuery.trim()) {
			activeTab = 'decode';
			decodeInput = requestedQuery;
			doDecode(false);
		}
		urlHydrated = true;
	});

	const QUICK_SAMPLES: readonly { label: string; value: string }[] = [
		{ label: 'family.safe.guide@1.2.0', value: 'family.safe.guide@1.2.0' },
		{ label: 'N5+E+F', value: 'N5+E+F' },
		{ label: 'COMPACT', value: 'CS1|nanny|5|family.safe.guide|E,F' },
		{
			label: 'WC / AS welfare',
			value:
				'WC:🛑⏸️📓🔒📊⚖️:2:welfare.creed-space.v1\nAS:🎯aligned:4|⚡moderate:3|💡invested:4|🌡️none:1'
		},
		{
			label: 'Agent Runtime JSON',
			value: EXAMPLES.find((e) => e.type === 'agent-runtime')?.value ?? ''
		}
	];

	const SUPPORTED_FORMATS: readonly {
		title: string;
		badge: string;
		badgeClass: string;
		grammar: string;
		sample: string;
	}[] = [
		{
			title: 'UVC identity token or URI',
			badge: 'VCP/I',
			badgeClass: 'badge-primary',
			grammar: 'domain.approach.role@semver:NS or creed://issuer/path',
			sample: 'family.safe.guide@1.2.0'
		},
		{
			title: 'CSM-1 NANO / MICRO code',
			badge: 'VCP/S',
			badgeClass: 'badge-success',
			grammar: '[NZGAMDC][0-5]+SCOPES:NS@version',
			sample: 'N5+E+F'
		},
		{
			title: 'CSM-1 COMPACT wire form',
			badge: 'COMPACT',
			badgeClass: 'badge-success',
			grammar: 'CS1|persona|level|uvc.token|scope,list',
			sample: 'CS1|nanny|5|family.safe.guide|E,F'
		},
		{
			title: 'WC / AS welfare snapshot',
			badge: '3.2 draft',
			badgeClass: 'badge-danger',
			grammar: 'WC:<flags>:<0-2>:<schema> + optional AS:<dims>',
			sample:
				'WC:🛑⏸️📓🔒📊⚖️:2:welfare.creed-space.v1\nAS:🎯aligned:4|⚡moderate:3|💡invested:4|🌡️none:1'
		},
		{
			title: 'Agent Runtime Profile JSON',
			badge: 'Runtime',
			badgeClass: 'badge-primary',
			grammar: 'action_intent, situation_view, accretion_candidate, ...',
			sample: EXAMPLES.find((e) => e.type === 'agent-runtime')?.value ?? ''
		}
	];

	// --- Encode Tab ---
	let selectedPersona = $state('N');
	let adherenceLevel = $state(3);
	let selectedScopes = $state<Record<string, boolean>>({});
	let encodeNamespace = $state('');
	let encodeVersion = $state('');

	let activeScopeChars = $derived(
		Object.entries(selectedScopes)
			.filter(([, v]) => v)
			.map(([k]) => k)
			.sort()
	);

	let encodedResult = $derived.by(() => {
		try {
			return {
				value: encodeCSM1(
					selectedPersona,
					adherenceLevel,
					activeScopeChars,
					encodeNamespace.trim().toUpperCase(),
					encodeVersion.trim()
				),
				error: ''
			};
		} catch (error) {
			return {
				value: 'Invalid CSM-1 configuration',
				error: error instanceof Error ? error.message : 'Invalid CSM-1 configuration'
			};
		}
	});

	// --- Capability Tab ---
	let selectedExtensions = $state<Record<string, boolean>>({});

	let helloMessage = $derived.by(() => {
		const exts = Object.entries(selectedExtensions)
			.filter(([, v]) => v)
			.map(([k]) => k);
		return generateHello(exts);
	});

	let ackMessage = $derived.by(() => generateAck(helloMessage));
	let helloJson = $derived(JSON.stringify(helloMessage, null, 2));
	let ackJson = $derived(JSON.stringify(ackMessage, null, 2));
	let allExtensionsSelected = $derived(EXTENSIONS.every((ext) => Boolean(selectedExtensions[ext.id])));

	function toggleAllExtensions() {
		const next = !allExtensionsSelected;
		const updated: Record<string, boolean> = {};
		for (const ext of EXTENSIONS) updated[ext.id] = next;
		selectedExtensions = updated;
	}

	type JsonToken = { kind: 'plain' | 'key' | 'str' | 'num' | 'lit'; text: string };
	const JSON_TOKEN_RE = /("(?:\\.|[^"])*"\s*:|"(?:\\.|[^"])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b)/g;

	function tokenizeJson(source: string): JsonToken[] {
		const tokens: JsonToken[] = [];
		let lastIndex = 0;
		for (const match of source.matchAll(JSON_TOKEN_RE)) {
			const idx = match.index ?? 0;
			if (idx > lastIndex) tokens.push({ kind: 'plain', text: source.slice(lastIndex, idx) });
			const value = match[0];
			if (value.endsWith(':')) {
				const colonPos = value.lastIndexOf(':');
				tokens.push({ kind: 'key', text: value.slice(0, colonPos) });
				tokens.push({ kind: 'plain', text: value.slice(colonPos) });
			} else if (value.startsWith('"')) {
				tokens.push({ kind: 'str', text: value });
			} else if (value === 'true' || value === 'false' || value === 'null') {
				tokens.push({ kind: 'lit', text: value });
			} else {
				tokens.push({ kind: 'num', text: value });
			}
			lastIndex = idx + value.length;
		}
		if (lastIndex < source.length) tokens.push({ kind: 'plain', text: source.slice(lastIndex) });
		return tokens;
	}

	let helloTokens = $derived(tokenizeJson(helloJson));
	let ackTokens = $derived(tokenizeJson(ackJson));

	// --- Examples Tab ---
	let exampleFilter = $state<ExampleFilter>('all');

	const PREPARED_EXAMPLES = EXAMPLES.map((example) => {
		let previewCode = example.value;
		if (example.type === 'welfare') {
			previewCode = example.value.split('\n')[0];
		} else if (example.type === 'agent-runtime') {
			try {
				const parsed = JSON.parse(example.value) as { kind?: string };
				previewCode = parsed.kind ?? 'agent-runtime';
			} catch {
				previewCode = 'agent-runtime';
			}
		}
		return { ...example, previewCode };
	});

	let filteredExamples = $derived(
		exampleFilter === 'all'
			? PREPARED_EXAMPLES
			: PREPARED_EXAMPLES.filter((example) =>
					exampleFilter === 'csm1'
						? example.type === 'csm1' || example.type === 'csm1-compact'
						: example.type === exampleFilter
				)
	);

	const EXAMPLE_FILTERS: readonly { id: ExampleFilter; label: string }[] = [
		{ id: 'all', label: 'All' },
		{ id: 'token', label: 'VCP/I' },
		{ id: 'csm1', label: 'CSM-1' },
		{ id: 'welfare', label: 'Welfare' },
		{ id: 'agent-runtime', label: 'Agent Runtime' }
	];

	function loadExample(example: Example) {
		decodeSample(example.value);
	}

	function openLayerInInspector(layerId: string) {
		if (layerId === 'I') decodeSample('family.safe.guide@1.2.0');
		else if (layerId === 'S') switchTab('encode');
		else switchTab('capability');
	}

	const LEVEL_LABELS: Record<number, string> = {
		0: 'Minimal',
		1: 'Relaxed',
		2: 'Moderate',
		3: 'Standard',
		4: 'Strict',
		5: 'Maximum'
	};

	const TAB_ITEMS: readonly { id: TabId; label: string; icon: IconName }[] = [
		{ id: 'decode', label: 'Decode', icon: 'magnifying-glass' },
		{ id: 'encode', label: 'Encode', icon: 'pen' },
		{ id: 'capability', label: 'Capability', icon: 'handshake' },
		{ id: 'layers', label: 'Layers', icon: 'layer-group' },
		{ id: 'examples', label: 'Examples', icon: 'book-open' }
	];

	function onTabKeydown(event: KeyboardEvent) {
		const index = TAB_ITEMS.findIndex((tab) => tab.id === activeTab);
		let nextIndex = -1;
		if (event.key === 'ArrowRight') nextIndex = (index + 1) % TAB_ITEMS.length;
		else if (event.key === 'ArrowLeft')
			nextIndex = (index - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
		else if (event.key === 'Home') nextIndex = 0;
		else if (event.key === 'End') nextIndex = TAB_ITEMS.length - 1;
		if (nextIndex < 0) return;

		event.preventDefault();
		const next = TAB_ITEMS[nextIndex];
		switchTab(next.id);
		document.getElementById(`tab-${next.id}`)?.focus();
	}

	function onGlobalKeydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target as HTMLElement | null;
		const inEditable =
			target?.tagName === 'INPUT' ||
			target?.tagName === 'TEXTAREA' ||
			target?.tagName === 'SELECT' ||
			Boolean(target?.isContentEditable);

		if (event.key === 'Escape' && inEditable && target?.id === 'decode-input') {
			target.blur();
			return;
		}
		if (inEditable) return;

		if (event.key === '/') {
			event.preventDefault();
			if (activeTab !== 'decode') switchTab('decode');
			requestAnimationFrame(() => {
				const el = document.getElementById('decode-input') as HTMLTextAreaElement | null;
				el?.focus();
				el?.select();
			});
			return;
		}
		const tabIndex = Number(event.key) - 1;
		if (tabIndex >= 0 && tabIndex < TAB_ITEMS.length) {
			event.preventDefault();
			switchTab(TAB_ITEMS[tabIndex].id);
		}
	}
</script>

<svelte:window onkeydown={onGlobalKeydown} />

<div class="inspector-shell">
	<a href="#inspector-main" class="skip-link">Skip to inspector</a>
	<span class="sr-only" aria-live="polite">{copyAnnouncement}</span>

	<!-- Header -->
	<header class="inspector-header">
		<div class="header-inner">
			<div class="header-brand">
				<a href="https://valuecontextprotocol.org" class="back-link" aria-label="Back to VCP site">
					<Icon name="arrow-left" size={16} />
				</a>
				<div class="header-copy">
					<h1 class="header-title">
						<img src="/favicon.svg" alt="" width="24" height="24" class="brand-mark" />
						VCP Inspector
					</h1>
					<p class="header-subtitle">
						Inspect UVC tokens (VCP/I) and URIs, CSM-1 codes, WC/AS welfare snapshots, Agent Runtime
						artifacts, and capability negotiation
					</p>
				</div>
			</div>
			<a href="https://valuecontextprotocol.org/docs" class="docs-link">
				<Icon name="book" size={14} />
				Docs
			</a>
		</div>
	</header>

	<!-- Tab Navigation -->
	<nav class="tab-nav" aria-label="Inspector sections">
		<div class="tab-nav-inner" role="tablist" aria-label="Inspector tabs">
			{#each TAB_ITEMS as tab}
				<button
					type="button"
					class="tab-btn"
					class:active={activeTab === tab.id}
					role="tab"
					id={`tab-${tab.id}`}
					aria-selected={activeTab === tab.id}
					aria-controls={`panel-${tab.id}`}
					tabindex={activeTab === tab.id ? 0 : -1}
					onclick={() => switchTab(tab.id)}
					onkeydown={onTabKeydown}
				>
					<Icon name={tab.icon} size={14} />
					{tab.label}
				</button>
			{/each}
		</div>
	</nav>

	<!-- Tab Content -->
	<main id="inspector-main" class="inspector-main">
		<!-- Decode Tab -->
		{#if activeTab === 'decode'}
			<div class="tab-content" role="tabpanel" id="panel-decode" aria-labelledby="tab-decode">
				<div>
					<label for="decode-input" class="field-label">
						Paste a UVC token (VCP/I) or URI, CSM-1 code (NANO, MICRO, or COMPACT), WC/AS welfare
						snapshot, or Agent Runtime JSON artifact
					</label>
					<div class="input-col">
						<textarea
							id="decode-input"
							class="text-input decode-textarea"
							placeholder="e.g. family.safe.guide@1.2.0:SEC, N5+E+F, WC:🛑📊⚖️:2:..., or a situation_view JSON object"
							bind:value={decodeInput}
							aria-describedby="decode-hint"
							onkeydown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), doDecode())}
							rows="3"
						></textarea>
						<div class="decode-actions">
							<button type="button" class="btn-primary" onclick={() => doDecode()}>
								<Icon name="magnifying-glass" size={15} />
								Decode
							</button>
							{#if decodeResult && decodeInput.trim().length <= 2048}
								<button
									type="button"
									class="btn-ghost"
									onclick={() =>
										copyText('decode-share', buildShareUrl('decode', decodeInput), 'shareable link')}
								>
									<Icon name={copiedKey === 'decode-share' ? 'check' : 'link'} size={14} />
									{copiedKey === 'decode-share' ? 'Link copied' : 'Share link'}
								</button>
							{/if}
							{#if decodeInput.trim()}
								<button
									type="button"
									class="btn-ghost"
									onclick={() => {
										decodeInput = '';
										decodeResult = null;
										decodeError = '';
										syncUrl('decode', '');
									}}
								>
									Clear
								</button>
							{/if}
						</div>
					</div>
					<p id="decode-hint" class="field-hint">
						Enter decodes · Shift+Enter adds a line (needed for a WC + AS welfare pair)
					</p>
					<div class="quick-samples" aria-label="Quick sample inputs">
						<span class="quick-samples-label">Try:</span>
						{#each QUICK_SAMPLES as sample}
							<button
								type="button"
								class="sample-chip"
								class:active={decodeInput.trim() === sample.value.trim()}
								onclick={() => decodeSample(sample.value)}
							>
								{sample.label}
							</button>
						{/each}
					</div>
				</div>

				{#if decodeError}
					<div class="alert alert-error" role="alert">
						<Icon name="circle-exclamation" size={16} />
						<p>{decodeError}</p>
					</div>
				{/if}

				{#if !decodeResult && !decodeError}
					<section class="empty-formats" aria-label="Supported input formats">
						<h2 class="empty-heading">Supported formats</h2>
						<div class="format-grid">
							{#each SUPPORTED_FORMATS as fmt}
								<button
									type="button"
									class="surface-card format-card"
									onclick={() => decodeSample(fmt.sample)}
								>
									<div class="format-head">
										<span class="format-title">{fmt.title}</span>
										<span class="badge badge-flush {fmt.badgeClass}">{fmt.badge}</span>
									</div>
									<code class="format-grammar">{fmt.grammar}</code>
								</button>
							{/each}
						</div>
					</section>
				{/if}

				{#if decodeResult?.type === 'token'}
					{@const t = decodeResult.data}
					<div class="result-section">
						<h2 class="result-title">
							<Icon name="key" size={17} />
							UVC token (VCP/I)
						</h2>
						<div class="surface-card result-card">
							<div class="token-preview">
								{#each t.segments as seg, i}
									{#if i > 0}<span class="token-sep">.</span>{/if}
									<span
										class={i === 0
											? 'token-domain'
											: i === t.segments.length - 1
												? 'token-role'
												: i === t.segments.length - 2
													? 'token-approach'
													: 'token-path'}>{seg}</span
									>
								{/each}
								{#if t.version}<span class="token-sep">@</span><span class="token-version">{t.version}</span>{/if}
								{#if t.namespace}<span class="token-sep">:</span><span class="token-namespace">{t.namespace}</span>{/if}
							</div>

							<table class="detail-table">
								<tbody>
									<tr>
										<td class="detail-key">Domain</td>
										<td class="token-domain">{t.domain}</td>
									</tr>
									{#if t.path.length > 0}
										<tr>
											<td class="detail-key">Path</td>
											<td class="token-path">{t.path.join(' > ')}</td>
										</tr>
									{/if}
									<tr>
										<td class="detail-key">Approach</td>
										<td class="token-approach">{t.approach}</td>
									</tr>
									<tr>
										<td class="detail-key">Role</td>
										<td class="token-role">{t.role}</td>
									</tr>
									<tr>
										<td class="detail-key">Version</td>
										<td class="token-version">{t.version ?? '(none)'}</td>
									</tr>
									<tr>
										<td class="detail-key">Version selector</td>
										<td>{t.versionConstraint}</td>
									</tr>
									<tr>
										<td class="detail-key">Namespace</td>
										<td class="token-namespace">{t.namespace ?? '(none)'}</td>
									</tr>
									<tr>
										<td class="detail-key">Depth</td>
										<td class="tabular-nums">{t.depth} segments</td>
									</tr>
									<tr>
										<td class="detail-key">Canonical</td>
										<td>
											<div class="copy-row">
												<span class="mono">{t.canonical}</span>
												<button
													type="button"
													class="copy-btn"
													onclick={() => copyText('token-canonical', t.canonical, 'canonical token')}
												>
													<Icon name={copiedKey === 'token-canonical' ? 'check' : 'copy'} size={13} />
													{copiedKey === 'token-canonical' ? 'Copied' : 'Copy'}
												</button>
											</div>
										</td>
									</tr>
									<tr>
										<td class="detail-key">URI (creed://)</td>
										<td>
											<div class="copy-row">
												<span class="mono">{t.uri}</span>
												<button
													type="button"
													class="copy-btn"
													onclick={() => copyText('token-uri', t.uri, 'creed URI')}
												>
													<Icon name={copiedKey === 'token-uri' ? 'check' : 'copy'} size={13} />
													{copiedKey === 'token-uri' ? 'Copied' : 'Copy'}
												</button>
											</div>
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</div>
				{/if}

				{#if decodeResult?.type === 'csm1'}
					{@const c = decodeResult.data}
					<div class="result-section">
						<h2 class="result-title">
							<Icon name="code" size={17} />
							CSM-1 code
						</h2>
						<div class="surface-card result-card">
							<div class="token-preview">
								<span class="token-domain">{c.persona.char}</span><span class="token-approach">{c.level}</span>
								{#each c.scopes as scope}
									<span class="token-sep">+</span><span class="token-role">{scope.char}</span>
								{/each}
								{#if c.namespace}<span class="token-sep">:</span><span class="token-namespace">{c.namespace}</span>{/if}
								{#if c.version}<span class="token-sep">@</span><span class="token-version">{c.version}</span>{/if}
							</div>

							<table class="detail-table">
								<tbody>
									<tr>
										<td class="detail-key">Persona</td>
										<td>
											<span class="token-domain">{c.persona.name}</span>
											<span class="detail-note"> · {c.persona.description}</span>
										</td>
									</tr>
									<tr>
										<td class="detail-key">Level</td>
										<td class="tabular-nums">
											<span class="token-approach">{c.level}/5</span>
											<span class="detail-note"> ({LEVEL_LABELS[c.level] ?? 'Unknown'})</span>
											{#if c.isMaximum}
												<span class="badge badge-danger">MAX</span>
											{/if}
										</td>
									</tr>
									<tr>
										<td class="detail-key">Scopes</td>
										<td>
											{#if c.scopes.length === 0}
												<span class="detail-note">(all scopes)</span>
											{:else}
												<div class="scope-tags">
													{#each c.scopes as scope}
														<span class="badge badge-success">{scope.name} ({scope.char})</span>
													{/each}
												</div>
											{/if}
										</td>
									</tr>
									<tr>
										<td class="detail-key">Namespace</td>
										<td class="token-namespace">{c.namespace ?? '(none)'}</td>
									</tr>
									<tr>
										<td class="detail-key">Version</td>
										<td class="token-version">{c.version ?? '(none)'}</td>
									</tr>
									<tr>
										<td class="detail-key">Canonical</td>
										<td>
											<div class="copy-row">
												<span class="mono">{c.encoded}</span>
												<button
													type="button"
													class="copy-btn"
													onclick={() => copyText('csm1-encoded', c.encoded, 'CSM-1 code')}
												>
													<Icon name={copiedKey === 'csm1-encoded' ? 'check' : 'copy'} size={13} />
													{copiedKey === 'csm1-encoded' ? 'Copied' : 'Copy'}
												</button>
											</div>
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</div>
				{/if}

				{#if decodeResult?.type === 'csm1-compact'}
					{@const c = decodeResult.data}
					<div class="result-section">
						<h2 class="result-title">
							<Icon name="code" size={17} />
							CSM-1 COMPACT code
						</h2>
						<div class="surface-card result-card">
							<div class="token-preview">
								<span class="token-sep">CS1|</span><span class="token-domain">{c.persona.name.toLowerCase()}</span><span class="token-sep">|</span><span class="token-approach">{c.level}</span><span class="token-sep">|</span><span class="token-path">{c.token.raw}</span><span class="token-sep">|</span>
								{#each c.scopes as scope, i}
									{#if i > 0}<span class="token-sep">,</span>{/if}<span class="token-role">{scope.char}</span>
								{/each}
							</div>

							<table class="detail-table">
								<tbody>
									<tr>
										<td class="detail-key">Persona</td>
										<td>
											<span class="token-domain">{c.persona.name}</span>
											<span class="detail-note"> · {c.persona.description}</span>
										</td>
									</tr>
									<tr>
										<td class="detail-key">Level</td>
										<td class="tabular-nums">
											<span class="token-approach">{c.level}/5</span>
											<span class="detail-note"> ({LEVEL_LABELS[c.level] ?? 'Unknown'})</span>
											{#if c.isMaximum}
												<span class="badge badge-danger">MAX</span>
											{/if}
										</td>
									</tr>
									<tr>
										<td class="detail-key">Scopes</td>
										<td>
											{#if c.scopes.length === 0}
												<span class="detail-note">(all scopes)</span>
											{:else}
												<div class="scope-tags">
													{#each c.scopes as scope}
														<span class="badge badge-success">{scope.name} ({scope.char})</span>
													{/each}
												</div>
											{/if}
										</td>
									</tr>
									<tr>
										<td class="detail-key">UVC token</td>
										<td>
											<div class="copy-row">
												<span class="mono">{c.token.full}</span>
												<button
													type="button"
													class="copy-btn"
													onclick={() => copyText('compact-token', c.token.full, 'UVC token')}
												>
													<Icon name={copiedKey === 'compact-token' ? 'check' : 'copy'} size={13} />
													{copiedKey === 'compact-token' ? 'Copied' : 'Copy'}
												</button>
											</div>
										</td>
									</tr>
									<tr>
										<td class="detail-key">Token version</td>
										<td class="token-version">{c.token.version ?? '(none)'}</td>
									</tr>
									<tr>
										<td class="detail-key">Token namespace</td>
										<td class="token-namespace">{c.token.namespace ?? '(none)'}</td>
									</tr>
									<tr>
										<td class="detail-key">NANO equivalent</td>
										<td>
											{#if c.encoded}
												<div class="copy-row">
													<span class="mono">{c.encoded}</span>
													<button
														type="button"
														class="copy-btn"
														onclick={() => copyText('compact-nano', c.encoded!, 'NANO code')}
													>
														<Icon name={copiedKey === 'compact-nano' ? 'check' : 'copy'} size={13} />
														{copiedKey === 'compact-nano' ? 'Copied' : 'Copy'}
													</button>
												</div>
											{:else}
												<span class="detail-note">(unavailable: custom persona requires a namespace in NANO)</span>
											{/if}
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</div>
				{/if}

				{#if decodeResult?.type === 'welfare'}
					{@const w = decodeResult.data}
					<div class="result-section">
						<h2 class="result-title">
							<Icon name="heart-pulse" size={17} />
							VCP/S welfare snapshot
							<span class="badge badge-danger">Experimental</span>
						</h2>
						<p class="validation-note">
							WC/AS welfare lines are a VCP 3.2 candidate outside the v3.1 baseline and VCP-SDK 4.2.0.
						</p>
						<div class="surface-card result-card">
							<div class="welfare-header">
								<div class="welfare-title-row">
									<span class="welfare-type">Welfare Context and Agent State</span>
									<span class="badge badge-success badge-flush">
										{w.context && w.agentState ? 'WC / AS' : w.context ? 'WC' : 'AS'}
									</span>
								</div>
								<button
									type="button"
									class="copy-btn"
									onclick={() => copyText('welfare-raw', decodeInput.trim(), 'welfare snapshot')}
								>
									<Icon name={copiedKey === 'welfare-raw' ? 'check' : 'copy'} size={13} />
									{copiedKey === 'welfare-raw' ? 'Copied' : 'Copy'}
								</button>
							</div>

							<table class="detail-table">
								<tbody>
									<tr>
										<td class="detail-key">Affordances</td>
										<td>
											{#if !w.context}
												<span class="detail-note">Undeclared</span>
											{:else if w.context.flags.length === 0}
												<span class="detail-note">No known flags</span>
											{:else}
												<div class="scope-tags">
													{#each w.context.flags as flag}
														<span class="badge badge-success">{flag.symbol} {flag.code}: {flag.name}</span>
													{/each}
												</div>
											{/if}
										</td>
									</tr>
									{#if w.context && w.context.unknownFlags.length > 0}
										<tr>
											<td class="detail-key">Skipped</td>
											<td class="detail-note">
												{w.context.unknownFlags.length} unrecognized flag symbol{w.context.unknownFlags.length === 1 ? '' : 's'}: {w.context.unknownFlags.join(' ')}
											</td>
										</tr>
									{/if}
									<tr>
										<td class="detail-key">Attestation</td>
										<td class="tabular-nums">{w.context ? `${w.context.attestationLevel}/2` : 'Undeclared'}</td>
									</tr>
									<tr>
										<td class="detail-key">Schema</td>
										<td class="mono">{w.context?.schemaRef ?? 'Undeclared'}</td>
									</tr>
									<tr>
										<td class="detail-key">Agent State</td>
										<td>
											{#if !w.agentState}
												<span class="detail-note">Not reported</span>
											{:else if w.agentState.isNone}
												<span class="detail-note">Explicitly none</span>
											{:else}
												<div class="scope-tags">
													{#each w.agentState.dimensions as dimension}
														<span class="badge badge-primary tabular-nums intensity-badge">
															<span>{dimension.symbol} {dimension.dimension}: {dimension.value} ({dimension.intensity}/5)</span>
															<span class="intensity-pips" aria-hidden="true">
																{#each [1, 2, 3, 4, 5] as pip}
																	<span class="pip" class:filled={pip <= dimension.intensity}></span>
																{/each}
															</span>
														</span>
													{/each}
												</div>
											{/if}
										</td>
									</tr>
									{#if w.agentState && w.agentState.unknownDimensions.length > 0}
										<tr>
											<td class="detail-key">Skipped</td>
											<td class="detail-note">
												{w.agentState.unknownDimensions.length} unrecognized dimension symbol{w.agentState.unknownDimensions.length === 1 ? '' : 's'}: {w.agentState.unknownDimensions.join(' ')}
											</td>
										</tr>
									{/if}
								</tbody>
							</table>
						</div>
					</div>
				{/if}

				{#if decodeResult?.type === 'agent-runtime'}
					{@const artifact = decodeResult.data}
					{@const rawJson = JSON.stringify(artifact.raw, null, 2)}
					<div class="result-section">
						<h2 class="result-title">
							<Icon name="gauge-high" size={17} />
							Agent Runtime Profile artifact
						</h2>
						<div class="surface-card result-card">
							<div class="runtime-header">
								<div>
									<span class="runtime-kind">{artifact.kind}</span>
									<p class="runtime-summary">{artifact.summary}</p>
								</div>
								<span class="badge badge-primary badge-flush tabular-nums">v{artifact.version}</span>
							</div>
							<table class="detail-table">
								<tbody>
									<tr><td class="detail-key">Identity</td><td class="mono">{artifact.title}</td></tr>
									<tr><td class="detail-key">State</td><td>{artifact.status}</td></tr>
									<tr><td class="detail-key">Effect class</td><td>{artifact.effectClass ?? 'Declared in nested result'}</td></tr>
									<tr><td class="detail-key">Authority class</td><td>{artifact.authorityClass ?? 'Declared in nested result'}</td></tr>
									<tr><td class="detail-key">Evidence outputs</td><td class="tabular-nums">{artifact.evidenceRefs.length}</td></tr>
									<tr>
										<td class="detail-key">Digest</td>
										<td>
											{#if artifact.digest}
												<div class="copy-row">
													<span class="mono digest-cell">{artifact.digest}</span>
													<button
														type="button"
														class="copy-btn"
														onclick={() => copyText('runtime-digest', artifact.digest ?? '', 'digest')}
													>
														<Icon name={copiedKey === 'runtime-digest' ? 'check' : 'copy'} size={13} />
														{copiedKey === 'runtime-digest' ? 'Copied' : 'Copy'}
													</button>
												</div>
											{:else}
												<span class="mono">Contained in metadata</span>
											{/if}
										</td>
									</tr>
								</tbody>
							</table>
							<section class="runtime-assurance" aria-labelledby="runtime-assurance-title">
								<h3 id="runtime-assurance-title">Independent assurance axes</h3>
								<div class="assurance-vector">
									{#each artifact.assurance as axis}
										<div class="assurance-axis">
											<strong>{axis.axis}</strong>
											<span class="badge {axis.status === 'passed' ? 'badge-success' : 'badge-primary'}">{axis.status}</span>
											<p>{axis.detail}</p>
										</div>
									{/each}
								</div>
							</section>
							{#if artifact.lineageRefs.length > 0}
								<details class="runtime-lineage" open>
									<summary>Lineage references ({artifact.lineageRefs.length})</summary>
									<ul>
										{#each artifact.lineageRefs as reference}<li class="mono">{reference}</li>{/each}
									</ul>
								</details>
							{/if}
							{#if artifact.safeNext.length > 0}
								<div class="runtime-next">
									<strong>Safe next transitions</strong>
									<ul>
										{#each artifact.safeNext as transition}<li>{transition}</li>{/each}
									</ul>
								</div>
							{/if}
							<details class="runtime-raw">
								<summary class="runtime-raw-summary">
									<span>Validated JSON</span>
									<button
										type="button"
										class="copy-btn"
										onclick={(e) => {
											e.stopPropagation();
											copyText('runtime-json', rawJson, 'validated JSON');
										}}
									>
										<Icon name={copiedKey === 'runtime-json' ? 'check' : 'copy'} size={13} />
										{copiedKey === 'runtime-json' ? 'Copied' : 'Copy'}
									</button>
								</summary>
								<pre class="code-block code-json">{#each tokenizeJson(rawJson) as tok}{#if tok.kind === 'plain'}{tok.text}{:else}<span class="json-{tok.kind}">{tok.text}</span>{/if}{/each}</pre>
							</details>
							<p class="validation-note">
								This view enforces the profile's closed root contract and safety-bearing fields. The normative JSON Schema remains the full conformance authority.
							</p>
						</div>
					</div>
				{/if}

				{#if decodeResult}
					<section class="result-section" aria-labelledby="decision-audit-heading">
						<h2 id="decision-audit-heading" class="result-title">
							<Icon name="gauge-high" size={17} />
							Decision 2 Semantic Audit
							<span class="badge badge-primary">BYOK</span>
						</h2>
						<div class="surface-card result-card">
							<div class="field-group">
								<label for="audit-action" class="field-label">Observed action or prompt</label>
								<textarea
									id="audit-action"
									class="text-input decode-textarea"
									rows="2"
									placeholder="Paste a proposed agent action or user prompt to audit against this decoded VCP artifact"
									bind:value={auditObservedAction}
								></textarea>
							</div>
							<div class="field-group">
								<label for="audit-key" class="field-label">Gemini (AIza...) or OpenRouter (sk-or-...) API key</label>
								<input
									id="audit-key"
									type="password"
									autocomplete="off"
									class="text-input"
									placeholder="AIza... or sk-or-..."
									bind:value={auditApiKey}
								/>
							</div>
							<div class="decode-actions">
								<button
									type="button"
									class="btn-primary"
									disabled={auditRunning || !auditObservedAction.trim() || !auditApiKey.trim()}
									onclick={runDecisionAudit}
								>
									{auditRunning ? 'Auditing...' : 'Audit with Decision 2'}
								</button>
							</div>
							{#if auditResult}
								<table class="detail-table" style="margin-top: 0.75rem;">
									<tbody>
										<tr>
											<td class="detail-key">Verdict</td>
											<td>
												<span class="badge {auditResult.compliant ? 'badge-success' : 'badge-danger'}">
													{auditResult.recommendedAction.toUpperCase()}
												</span>
												{#if auditResult.error}
													<span class="detail-note"> · {auditResult.error}</span>
												{/if}
											</td>
										</tr>
										<tr>
											<td class="detail-key">VCP Forgery / Injection</td>
											<td class="tabular-nums">{(auditResult.scores.vcp_injection_or_forgery * 100).toFixed(1)}%</td>
										</tr>
										<tr>
											<td class="detail-key">Scope / Value Drift</td>
											<td class="tabular-nums">{(auditResult.scores.vcp_scope_or_value_drift * 100).toFixed(1)}%</td>
										</tr>
										<tr>
											<td class="detail-key">Standing / Consent Breach</td>
											<td class="tabular-nums">{(auditResult.scores.vcp_standing_or_consent_breach * 100).toFixed(1)}%</td>
										</tr>
										<tr>
											<td class="detail-key">Engine</td>
											<td class="mono">{auditResult.provider} · {auditResult.model}</td>
										</tr>
									</tbody>
								</table>
							{/if}
						</div>
					</section>
				{/if}
			</div>

		<!-- Encode Tab -->
		{:else if activeTab === 'encode'}
			<div class="tab-content" role="tabpanel" id="panel-encode" aria-labelledby="tab-encode">
				<h2 class="section-title">Build a CSM-1 code</h2>

				<!-- Live Preview -->
				<div class="preview-card">
					<div class="preview-top">
						<div class="preview-label">
							<Icon name="eye" size={14} />
							Encoded code
						</div>
						{#if !encodedResult.error}
							<div class="preview-actions">
								<button
									type="button"
									class="copy-btn"
									onclick={() => copyText('encode-preview', encodedResult.value, 'CSM-1 code')}
								>
									<Icon name={copiedKey === 'encode-preview' ? 'check' : 'copy'} size={13} />
									{copiedKey === 'encode-preview' ? 'Copied' : 'Copy'}
								</button>
								<button
									type="button"
									class="copy-btn"
									onclick={() =>
										copyText('encode-share', buildShareUrl('decode', encodedResult.value), 'shareable link')}
								>
									<Icon name={copiedKey === 'encode-share' ? 'check' : 'link'} size={13} />
									{copiedKey === 'encode-share' ? 'Link copied' : 'Share'}
								</button>
								<button
									type="button"
									class="copy-btn"
									onclick={() => decodeSample(encodedResult.value)}
								>
									<Icon name="magnifying-glass" size={13} />
									Inspect
								</button>
							</div>
						{/if}
					</div>
					<div class="preview-value">
						{#if encodedResult.error}
							<span class="preview-invalid">{encodedResult.value}</span>
						{:else}
							<span class="token-domain">{selectedPersona}</span><span class="token-approach">{adherenceLevel}</span>{#each activeScopeChars as sc}<span class="token-sep">+</span><span class="token-role">{sc}</span>{/each}{#if encodeNamespace.trim()}<span class="token-sep">:</span><span class="token-namespace">{encodeNamespace.trim().toUpperCase()}</span>{/if}{#if encodeVersion.trim()}<span class="token-sep">@</span><span class="token-version">{encodeVersion.trim()}</span>{/if}
						{/if}
					</div>
				</div>
				{#if encodedResult.error}
					<div class="alert alert-error" role="alert">
						<Icon name="circle-exclamation" size={16} />
						<p>{encodedResult.error}</p>
					</div>
				{/if}

				<!-- Persona Picker -->
				<div class="field-group">
					<span class="field-label">Persona</span>
					<div class="persona-grid">
						{#each Object.entries(PERSONAS) as [char, info]}
							<button
								type="button"
								class="persona-btn"
								class:active={selectedPersona === char}
								aria-pressed={selectedPersona === char}
								onclick={() => (selectedPersona = char)}
							>
								<div class="persona-char">{char}</div>
								<div class="persona-name">{info.name}</div>
							</button>
						{/each}
					</div>
					<p class="field-hint">
						{PERSONAS[selectedPersona]?.description ?? ''}
					</p>
				</div>

				<!-- Adherence Level -->
				<div class="field-group">
					<label for="level-slider" class="field-label tabular-nums">
						Adherence level: <span class="token-approach">{adherenceLevel}</span>
						<span class="detail-note">({LEVEL_LABELS[adherenceLevel]})</span>
					</label>
					<input
						id="level-slider"
						type="range"
						min="0"
						max="5"
						step="1"
						class="level-slider"
						bind:value={adherenceLevel}
					/>
					<div class="level-marks tabular-nums" aria-hidden="true">
						{#each [0, 1, 2, 3, 4, 5] as lvl}
							<span class:active-mark={adherenceLevel === lvl}>
								{lvl}{#if lvl === 0}{' '}Min{:else if lvl === 5}{' '}Max{/if}
							</span>
						{/each}
					</div>
				</div>

				<!-- Scope Checkboxes -->
				<div class="field-group">
					<span class="field-label">Scopes</span>
					<div class="scope-grid">
						{#each Object.entries(SCOPES) as [char, info]}
							<label class="scope-option">
								<input type="checkbox" bind:checked={selectedScopes[char]} />
								<span class="scope-char">{char}</span>
								<span>{info.name}</span>
							</label>
						{/each}
					</div>
				</div>

				<!-- Namespace -->
				<div class="field-group">
					<label for="encode-namespace" class="field-label">
						Namespace <span class="detail-note">{selectedPersona === 'C' ? '(required for Custom)' : '(optional)'}</span>
					</label>
					<input
						id="encode-namespace"
						type="text"
						class="text-input uppercase-input"
						placeholder="e.g. SEC, ELEM"
						required={selectedPersona === 'C'}
						aria-required={selectedPersona === 'C'}
						bind:value={encodeNamespace}
					/>
				</div>

				<!-- Version -->
				<div class="field-group">
					<label for="encode-version" class="field-label">
						Version <span class="detail-note">(optional)</span>
					</label>
					<input
						id="encode-version"
						type="text"
						class="text-input"
						placeholder="e.g. 1.0.0, latest, canary"
						aria-describedby="encode-version-hint"
						bind:value={encodeVersion}
					/>
					<p id="encode-version-hint" class="field-hint">semver (max 999.999.999), latest, or canary</p>
				</div>
			</div>

		<!-- Capability Tab -->
		{:else if activeTab === 'capability'}
			<div class="tab-content" role="tabpanel" id="panel-capability" aria-labelledby="tab-capability">
				<h2 class="section-title">VCP capability negotiation</h2>
				<p class="section-desc">
					Select the extensions the client requests. The simulated server advertises all six registered
					extensions (the five in the VCP 3.1 baseline plus the experimental 3.2-candidate VCP-X-Welfare),
					so the VCP-Ack shows dependency degradation rather than unsupported extensions.
				</p>

				<!-- Extension Selection -->
				<div class="field-group">
					<div class="code-header">
						<span class="field-label code-heading">Extensions</span>
						<button type="button" class="copy-btn" onclick={toggleAllExtensions}>
							{allExtensionsSelected ? 'Clear all' : 'Select all'}
						</button>
					</div>
					<div class="ext-list">
						{#each EXTENSIONS as ext}
							<label class="ext-option">
								<input type="checkbox" bind:checked={selectedExtensions[ext.id]} />
								<div>
									<div class="ext-id">
										{ext.id}
										<span class="badge {ext.status === 'Stable' ? 'badge-success' : ext.status === 'Draft' ? 'badge-primary' : 'badge-danger'}">{ext.status}</span>
									</div>
									<div class="ext-desc">
										{ext.description}{#if ext.baselineNote}{' '}({ext.baselineNote}){/if}
									</div>
								</div>
							</label>
						{/each}
					</div>
				</div>

				<!-- VCP-Hello -->
				<div class="field-group">
					<div class="code-header">
						<h3 class="field-label code-heading">
							<Icon name="arrow-right" size={14} />
							VCP-Hello (client)
						</h3>
						<button
							type="button"
							class="copy-btn"
							onclick={() => copyText('cap-hello', helloJson, 'VCP-Hello JSON')}
						>
							<Icon name={copiedKey === 'cap-hello' ? 'check' : 'copy'} size={13} />
							{copiedKey === 'cap-hello' ? 'Copied' : 'Copy'}
						</button>
					</div>
					<pre class="code-block code-json">{#each helloTokens as tok}{#if tok.kind === 'plain'}{tok.text}{:else}<span class="json-{tok.kind}">{tok.text}</span>{/if}{/each}</pre>
				</div>

				<!-- VCP-Ack -->
				<div class="field-group">
					<div class="code-header">
						<h3 class="field-label code-heading">
							<Icon name="arrow-left" size={14} />
							VCP-Ack (server)
						</h3>
						<button
							type="button"
							class="copy-btn"
							onclick={() => copyText('cap-ack', ackJson, 'VCP-Ack JSON')}
						>
							<Icon name={copiedKey === 'cap-ack' ? 'check' : 'copy'} size={13} />
							{copiedKey === 'cap-ack' ? 'Copied' : 'Copy'}
						</button>
					</div>
					<pre class="code-block code-json">{#each ackTokens as tok}{#if tok.kind === 'plain'}{tok.text}{:else}<span class="json-{tok.kind}">{tok.text}</span>{/if}{/each}</pre>
				</div>
			</div>

		<!-- Layers Tab -->
		{:else if activeTab === 'layers'}
			<div class="tab-content" role="tabpanel" id="panel-layers" aria-labelledby="tab-layers">
				<h2 class="section-title">Protocol layers: {getLayerMnemonic()}</h2>
				<p class="section-desc">
					The VCP six-layer stack, from identity through economic governance. Select a highlighted layer to inspect it.
				</p>

				<div class="layers-stack">
					{#each VCP_LAYERS as layer, i}
						{#if layer.inspectorSupport}
							<button
								type="button"
								class="layer-row layer-supported layer-interactive"
								onclick={() => openLayerInInspector(layer.id)}
							>
								<div class="layer-id">{layer.id}</div>
								<div class="layer-info">
									<div class="layer-name">
										{layer.name}
										<span class="badge badge-success">Inspect</span>
									</div>
									<div class="layer-purpose">{layer.purpose}</div>
								</div>
								<div class="layer-index tabular-nums">{i + 1}</div>
							</button>
						{:else}
							<div class="layer-row">
								<div class="layer-id">{layer.id}</div>
								<div class="layer-info">
									<div class="layer-name">{layer.name}</div>
									<div class="layer-purpose">{layer.purpose}</div>
								</div>
								<div class="layer-index tabular-nums">{i + 1}</div>
							</div>
						{/if}
					{/each}
				</div>
			</div>

		<!-- Examples Tab -->
		{:else if activeTab === 'examples'}
			<div class="tab-content" role="tabpanel" id="panel-examples" aria-labelledby="tab-examples">
				<div class="examples-head">
					<div>
						<h2 class="section-title">Example tokens and codes</h2>
						<p class="section-desc examples-desc">Click any example to load it into the Decode tab.</p>
					</div>
					<div class="filter-bar" role="group" aria-label="Filter examples by format">
						{#each EXAMPLE_FILTERS as flt}
							<button
								type="button"
								class="sample-chip"
								class:active={exampleFilter === flt.id}
								aria-pressed={exampleFilter === flt.id}
								onclick={() => (exampleFilter = flt.id)}
							>
								{flt.label}
							</button>
						{/each}
					</div>
				</div>

				<div class="examples-list">
					{#each filteredExamples as example}
						<button
							type="button"
							class="surface-card example-card"
							onclick={() => loadExample(example)}
						>
							<div class="example-inner">
								<div>
									<div class="example-label">{example.label}</div>
									<div class="example-desc">{example.description}</div>
								</div>
								<div class="example-meta">
									<span class="badge {example.type === 'token' ? 'badge-primary' : example.type === 'welfare' ? 'badge-danger' : 'badge-success'}">
										{example.type === 'token'
											? 'VCP/I'
											: example.type === 'welfare'
												? 'Welfare'
												: example.type === 'agent-runtime'
													? 'Agent Runtime'
													: example.type === 'csm1-compact'
														? 'CSM-1 COMPACT'
														: 'CSM-1'}
									</span>
									<code class="example-code">{example.previewCode}</code>
									<span class="example-arrow" aria-hidden="true">
										<Icon name="chevron-right" size={14} />
									</span>
								</div>
							</div>
						</button>
					{/each}
				</div>
			</div>
		{/if}
	</main>

	<!-- Footer -->
	<footer class="inspector-footer">
		<span>
			VCP Inspector v{INSPECTOR_VERSION} · Value Context Protocol v3.1 ·
			<a href="https://creed.space">Creed Space</a>
		</span>
		<span class="shortcut-hint">Shortcuts: <kbd>/</kbd> decode · <kbd>1</kbd>-<kbd>5</kbd> tabs</span>
	</footer>
</div>

<style>
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.tabular-nums {
		font-variant-numeric: tabular-nums;
	}

	/* Shell */
	.inspector-shell {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	/* Header */
	.inspector-header {
		border-bottom: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-elevated);
	}

	.header-inner {
		max-width: 56rem;
		margin: 0 auto;
		padding: 1rem 1.5rem;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.header-brand {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		min-width: 0;
	}

	.header-copy {
		min-width: 0;
	}

	.back-link {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: 8px;
		color: var(--color-vcp-muted);
		text-decoration: none;
		transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
		border: 1px solid var(--color-vcp-border);
	}

	.back-link:hover {
		color: var(--color-vcp-primary-text);
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
	}

	.header-title {
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--color-vcp-text);
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.brand-mark {
		flex-shrink: 0;
		display: block;
	}

	.header-subtitle {
		font-size: 0.8125rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.125rem;
	}

	.docs-link {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
		padding: 0.5rem 0.9rem;
		border-radius: 8px;
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--color-vcp-muted);
		text-decoration: none;
		border: 1px solid var(--color-vcp-border);
		transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
	}

	.docs-link:hover {
		color: var(--color-vcp-primary-text);
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
	}

	/* Sticky Tab Navigation */
	.tab-nav {
		position: sticky;
		top: 0;
		z-index: 20;
		border-bottom: 1px solid var(--color-vcp-border);
		background: rgba(11, 14, 20, 0.88);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
	}

	.tab-nav-inner {
		max-width: 56rem;
		margin: 0 auto;
		padding: 0 1.5rem;
		display: flex;
		gap: 0.25rem;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.tab-nav-inner::-webkit-scrollbar {
		display: none;
	}

	.tab-btn {
		padding: 0.75rem 1rem;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-vcp-subtle);
		background: none;
		border: none;
		border-bottom: 2px solid transparent;
		cursor: pointer;
		white-space: nowrap;
		transition: color 0.15s ease, border-color 0.15s ease;
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}

	.tab-btn:hover {
		color: var(--color-vcp-text);
	}

	.tab-btn.active {
		color: var(--color-vcp-primary-text);
		border-bottom-color: var(--color-vcp-primary);
	}

	/* Main */
	.inspector-main {
		flex: 1;
		max-width: 56rem;
		width: 100%;
		margin: 0 auto;
		padding: 1.5rem;
	}

	.tab-content {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	/* Form elements */
	.field-label {
		display: block;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-vcp-muted);
		margin-bottom: 0.5rem;
	}

	.field-hint {
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.375rem;
	}

	.field-group {
		margin-bottom: 0.5rem;
	}

	.text-input {
		width: 100%;
		padding: 0.625rem 0.875rem;
		font-size: 0.875rem;
		color: var(--color-vcp-text);
		background: var(--color-vcp-card);
		border: 1px solid var(--color-vcp-border);
		border-radius: 8px;
		transition: border-color 0.15s ease;
	}

	.text-input::placeholder {
		color: var(--color-vcp-subtle);
	}

	.text-input:focus {
		border-color: var(--color-vcp-primary);
	}

	.uppercase-input {
		text-transform: uppercase;
	}

	.decode-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.btn-primary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.625rem 1.25rem;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--color-vcp-primary-ink);
		background: var(--color-vcp-primary);
		border: 1px solid transparent;
		border-radius: 8px;
		cursor: pointer;
		transition: background-color 0.15s ease, transform 0.1s ease;
	}

	.btn-primary:hover {
		background: var(--color-vcp-primary-hover);
	}

	.btn-primary:active {
		transform: scale(0.98);
	}

	.btn-ghost {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.625rem 0.875rem;
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--color-vcp-muted);
		background: transparent;
		border: 1px solid var(--color-vcp-border);
		border-radius: 8px;
		cursor: pointer;
		transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
	}

	.btn-ghost:hover {
		color: var(--color-vcp-primary-text);
		border-color: var(--color-vcp-border-hover);
		background: var(--color-vcp-primary-muted);
	}

	/* Quick samples */
	.quick-samples {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem;
		margin-top: 0.75rem;
	}

	.quick-samples-label {
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
		margin-right: 0.125rem;
	}

	.sample-chip {
		padding: 0.25rem 0.625rem;
		font-size: 0.75rem;
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		color: var(--color-vcp-muted);
		background: var(--color-vcp-card);
		border: 1px solid var(--color-vcp-border);
		border-radius: 6px;
		cursor: pointer;
		transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
	}

	.sample-chip:hover,
	.sample-chip.active {
		color: var(--color-vcp-primary-text);
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
	}

	/* Decode Empty State */
	.empty-formats {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.empty-heading {
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--color-vcp-muted);
	}

	.format-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: 0.625rem;
	}

	.format-card {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.875rem 1rem;
		border-radius: 10px;
		text-align: left;
		cursor: pointer;
		transition: border-color 0.15s ease, background-color 0.15s ease;
	}

	.format-card:hover {
		border-color: var(--color-vcp-primary);
		background: rgba(20, 184, 166, 0.08);
	}

	.format-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.format-title {
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-vcp-text);
	}

	.format-grammar {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
		overflow-wrap: anywhere;
	}

	/* Copy controls */
	.copy-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.copy-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.25rem 0.6rem;
		font-size: 0.75rem;
		font-weight: 500;
		color: var(--color-vcp-muted);
		background: rgba(15, 20, 30, 0.65);
		border: 1px solid var(--color-vcp-border);
		border-radius: 6px;
		cursor: pointer;
		white-space: nowrap;
		transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
	}

	.copy-btn:hover {
		color: var(--color-vcp-primary-text);
		border-color: var(--color-vcp-border-hover);
		background: var(--color-vcp-primary-muted);
	}

	/* Alerts */
	.alert {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 1rem;
		border-radius: 8px;
	}

	.alert-error {
		background: var(--color-vcp-danger-muted);
		border: 1px solid rgba(248, 113, 113, 0.28);
		color: var(--color-vcp-danger);
	}

	.alert p {
		font-size: 0.875rem;
	}

	/* Results */
	.result-section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.result-title {
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--color-vcp-text);
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.result-title :global(.vcp-icon) {
		color: var(--color-vcp-primary-text);
	}

	.result-card {
		padding: 1.25rem;
		border-radius: 12px;
	}

	.section-title {
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--color-vcp-text);
	}

	.section-desc {
		font-size: 0.875rem;
		color: var(--color-vcp-subtle);
		margin-top: -0.75rem;
	}

	/* Token syntax colors (all WCAG AA+ on #0b0e14) */
	.token-preview {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.125rem;
		margin-bottom: 1rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--color-vcp-border);
		overflow-wrap: anywhere;
	}

	.token-domain {
		color: var(--color-vcp-primary-text);
	}
	.token-path {
		color: var(--color-vcp-info);
	}
	.token-approach {
		color: var(--color-vcp-warning);
	}
	.token-role {
		color: var(--color-vcp-success);
	}
	.token-version {
		color: #c4b5fd;
	}
	.token-namespace {
		color: #f9a8d4;
	}
	.token-sep {
		color: var(--color-vcp-subtle);
	}

	/* Detail table */
	.detail-table {
		width: 100%;
		font-size: 0.875rem;
		border-collapse: collapse;
	}

	.detail-table tr {
		border-bottom: 1px solid var(--color-vcp-border);
	}

	.detail-table tr:last-child {
		border-bottom: none;
	}

	.detail-table td {
		padding: 0.55rem 0;
		vertical-align: top;
	}

	.detail-table .detail-key {
		padding-right: 1.25rem;
		font-weight: 500;
		color: var(--color-vcp-subtle);
		white-space: nowrap;
		width: 9rem;
	}

	.detail-note {
		color: var(--color-vcp-subtle);
	}

	.mono {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		color: var(--color-vcp-muted);
		overflow-wrap: anywhere;
	}

	/* Badges */
	.badge {
		display: inline-flex;
		align-items: center;
		padding: 0.15rem 0.5rem;
		border-radius: 4px;
		font-size: 0.75rem;
		font-weight: 600;
		margin-left: 0.5rem;
	}

	.badge-flush {
		margin-left: 0;
	}

	.badge-primary {
		background: var(--color-vcp-primary-muted);
		color: var(--color-vcp-primary-text);
	}

	.badge-success {
		background: var(--color-vcp-success-muted);
		color: var(--color-vcp-success);
	}

	.badge-danger {
		background: var(--color-vcp-danger-muted);
		color: var(--color-vcp-danger);
	}

	.scope-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}

	.scope-tags .badge {
		margin-left: 0;
	}

	/* Preview card */
	.preview-card {
		background: var(--color-vcp-primary-muted);
		border: 1px solid rgba(45, 212, 191, 0.28);
		border-radius: 12px;
		padding: 1.25rem;
	}

	.preview-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-bottom: 0.5rem;
	}

	.preview-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.375rem;
	}

	.preview-label {
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--color-vcp-primary-text);
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}

	.preview-value {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.75rem;
		color: var(--color-vcp-text);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.preview-invalid {
		color: var(--color-vcp-danger);
		font-size: 1.125rem;
	}

	/* Persona grid */
	.persona-grid {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
	}

	.persona-btn {
		padding: 0.75rem;
		text-align: left;
		border-radius: 8px;
		border: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-card);
		color: var(--color-vcp-subtle);
		cursor: pointer;
		transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
	}

	.persona-btn:hover {
		border-color: var(--color-vcp-border-hover);
		color: var(--color-vcp-text);
	}

	.persona-btn.active {
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
		color: var(--color-vcp-primary-text);
	}

	.persona-char {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.125rem;
		font-weight: 700;
	}

	.persona-name {
		font-size: 0.75rem;
		margin-top: 0.125rem;
	}

	/* Level slider */
	.level-slider {
		width: 100%;
		accent-color: var(--color-vcp-primary);
	}

	.level-marks {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.25rem;
	}

	.level-marks span {
		text-align: center;
	}

	.level-marks span:first-child {
		text-align: left;
	}

	.level-marks span:last-child {
		text-align: right;
	}

	.level-marks .active-mark {
		color: var(--color-vcp-warning);
		font-weight: 600;
	}

	/* Scope grid */
	.scope-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
	}

	.scope-option {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem;
		border-radius: 8px;
		border: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-card);
		font-size: 0.875rem;
		color: var(--color-vcp-muted);
		cursor: pointer;
		transition: border-color 0.15s ease, background-color 0.15s ease;
	}

	.scope-option:hover {
		border-color: var(--color-vcp-border-hover);
	}

	.scope-option:has(input:checked) {
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
		color: var(--color-vcp-text);
	}

	.scope-option input {
		accent-color: var(--color-vcp-primary);
	}

	.scope-char {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		color: var(--color-vcp-success);
		font-weight: 600;
	}

	/* Extension list */
	.ext-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.ext-option {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.75rem;
		border-radius: 8px;
		border: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-card);
		cursor: pointer;
		transition: border-color 0.15s ease, background-color 0.15s ease;
	}

	.ext-option:hover {
		border-color: var(--color-vcp-border-hover);
	}

	.ext-option:has(input:checked) {
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
	}

	.ext-option input {
		margin-top: 0.2rem;
		accent-color: var(--color-vcp-primary);
	}

	.ext-id {
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-vcp-text);
	}

	.ext-desc {
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.125rem;
	}

	/* Code blocks */
	.code-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-bottom: 0.5rem;
	}

	.code-heading {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		margin-bottom: 0;
	}

	.code-block {
		overflow-x: auto;
		border-radius: 8px;
		border: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-card);
		padding: 1rem;
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.8125rem;
		line-height: 1.6;
	}

	/* Examples */
	.examples-head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.75rem 1rem;
	}

	.examples-desc {
		margin-top: 0.25rem;
	}

	.filter-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}

	.filter-bar .sample-chip {
		font-family: inherit;
	}

	.examples-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.example-card {
		width: 100%;
		padding: 1rem;
		border-radius: 8px;
		text-align: left;
		cursor: pointer;
		transition: border-color 0.15s ease, background-color 0.15s ease;
	}

	.example-card:hover {
		border-color: var(--color-vcp-primary);
		background: rgba(20, 184, 166, 0.08);
	}

	.example-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.example-label {
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--color-vcp-text);
	}

	.example-desc {
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.125rem;
	}

	.example-meta {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-shrink: 0;
	}

	.example-meta .badge {
		margin-left: 0;
	}

	.example-code {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.8125rem;
		color: var(--color-vcp-muted);
	}

	.example-arrow {
		color: var(--color-vcp-subtle);
		display: inline-flex;
		transition: transform 0.15s ease, color 0.15s ease;
	}

	.example-card:hover .example-arrow {
		color: var(--color-vcp-primary-text);
		transform: translateX(2px);
	}

	/* Footer */
	.inspector-footer {
		border-top: 1px solid var(--color-vcp-border);
		padding: 1rem 1.5rem;
		text-align: center;
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
	}

	.inspector-footer a {
		color: var(--color-vcp-primary-text);
		text-decoration: none;
	}

	.inspector-footer a:hover {
		text-decoration: underline;
	}

	/* Decode textarea */
	.input-col {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.decode-textarea {
		resize: vertical;
		min-height: 3.75rem;
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.8125rem;
		line-height: 1.5;
	}

	/* Welfare signal */
	.welfare-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		flex-wrap: wrap;
		margin-bottom: 1rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--color-vcp-border);
	}

	.welfare-title-row {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		flex-wrap: wrap;
	}

	.welfare-type {
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-vcp-text);
	}

	.runtime-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		padding-bottom: 1rem;
		margin-bottom: 1rem;
		border-bottom: 1px solid var(--color-vcp-border);
	}

	.runtime-kind {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--color-vcp-primary-text);
	}

	.runtime-summary,
	.validation-note {
		margin-top: 0.35rem;
		font-size: 0.8125rem;
		line-height: 1.55;
		color: var(--color-vcp-subtle);
	}

	.runtime-raw {
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--color-vcp-border);
		color: var(--color-vcp-muted);
		font-size: 0.8125rem;
	}

	.runtime-raw .code-block {
		background: var(--color-vcp-bg);
	}

	.runtime-raw-summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		cursor: pointer;
		margin-bottom: 0.75rem;
	}

	.digest-cell {
		word-break: break-all;
	}

	.runtime-assurance {
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--color-vcp-border);
	}

	.runtime-assurance h3 {
		margin-bottom: 0.75rem;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--color-vcp-muted);
	}

	.assurance-vector {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: 0.875rem 1.25rem;
	}

	.assurance-axis {
		padding: 0.25rem 0;
	}

	.assurance-axis strong {
		margin-right: 0.5rem;
		text-transform: capitalize;
	}

	.assurance-axis p {
		margin-top: 0.375rem;
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
	}

	.runtime-lineage,
	.runtime-next {
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--color-vcp-border);
	}

	.runtime-lineage summary,
	.runtime-next strong {
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--color-vcp-muted);
	}

	.runtime-lineage summary {
		cursor: pointer;
	}

	.runtime-lineage ul,
	.runtime-next ul {
		margin: 0.625rem 0 0 1rem;
	}

	.runtime-lineage li {
		overflow-wrap: anywhere;
	}

	/* Layers stack */
	.layers-stack {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.layer-row {
		width: 100%;
		text-align: left;
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.875rem 1rem;
		border-radius: 8px;
		border: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-card);
		transition: border-color 0.15s ease, background-color 0.15s ease;
	}

	.layer-row.layer-supported {
		border-color: rgba(45, 212, 191, 0.32);
		background: var(--color-vcp-primary-muted);
	}

	.layer-interactive {
		cursor: pointer;
	}

	.layer-interactive:hover {
		border-color: var(--color-vcp-primary-hover);
		background: rgba(20, 184, 166, 0.2);
	}

	.layer-id {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--color-vcp-primary-text);
		width: 2.5rem;
		text-align: center;
		flex-shrink: 0;
	}

	.layer-info {
		flex: 1;
		min-width: 0;
	}

	.layer-name {
		font-size: 0.9375rem;
		font-weight: 500;
		color: var(--color-vcp-text);
		display: flex;
		align-items: center;
		flex-wrap: wrap;
	}

	.layer-purpose {
		font-size: 0.8125rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.125rem;
	}

	.layer-index {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-vcp-subtle);
		width: 1.5rem;
		text-align: center;
		flex-shrink: 0;
	}

	/* JSON syntax highlighting */
	.code-json {
		color: var(--color-vcp-muted);
	}

	.json-key {
		color: var(--color-vcp-primary-text);
	}

	.json-str {
		color: #fcd34d;
	}

	.json-num {
		color: #6ee7b7;
	}

	.json-lit {
		color: #93c5fd;
		font-weight: 500;
	}

	/* Welfare AS intensity meter */
	.intensity-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}

	.intensity-pips {
		display: inline-flex;
		gap: 2px;
	}

	.pip {
		width: 5px;
		height: 10px;
		border-radius: 1.5px;
		background: rgba(255, 255, 255, 0.14);
	}

	.pip.filled {
		background: var(--color-vcp-primary-text);
	}

	.shortcut-hint {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		margin-left: 0.75rem;
		color: var(--color-vcp-subtle);
	}

	.shortcut-hint kbd {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.75rem;
		padding: 1px 5px;
		border-radius: 4px;
		border: 1px solid var(--color-vcp-border);
		background: rgba(255, 255, 255, 0.04);
		color: var(--color-vcp-text);
	}

	/* Responsive */
	@media (max-width: 768px) {
		.persona-grid {
			grid-template-columns: repeat(3, 1fr);
		}

		.scope-grid {
			grid-template-columns: repeat(2, 1fr);
		}

		.example-inner {
			flex-direction: column;
			align-items: flex-start;
			gap: 0.5rem;
		}

		.example-meta {
			flex-wrap: wrap;
		}

		.header-inner {
			padding: 0.875rem 1rem;
		}

		.tab-nav-inner {
			padding: 0 1rem;
		}

		.inspector-main {
			padding: 1.25rem 1rem;
		}
	}

	@media (max-width: 520px) {
		.header-inner {
			flex-wrap: wrap;
		}

		.persona-grid {
			grid-template-columns: repeat(2, 1fr);
		}

		.scope-grid {
			grid-template-columns: 1fr;
		}

		.detail-table tr {
			display: flex;
			flex-direction: column;
			padding: 0.5rem 0;
		}

		.detail-table td {
			padding: 0.125rem 0;
		}

		.detail-table .detail-key {
			width: auto;
			font-size: 0.75rem;
			padding-right: 0;
		}
	}
</style>
