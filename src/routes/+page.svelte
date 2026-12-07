<script lang="ts">
	import { encodeCSM1, PERSONAS, SCOPES } from '$lib/vcp/csm1-parser';
	import { EXTENSIONS, generateHello, generateAck } from '$lib/vcp/capability';
	import { EXAMPLES, type Example } from '$lib/vcp/examples';
	import { decodeInspectorInput, type InspectorDecodeResult } from '$lib/vcp/inspector';
	import { VCP_LAYERS, getLayerMnemonic } from '$lib/vcp/layers';
	import { INSPECTOR_VERSION } from '$lib/version';


	// Tab state
	let activeTab = $state<'decode' | 'encode' | 'capability' | 'examples' | 'layers'>('decode');

	// --- Decode Tab ---
	let decodeInput = $state('');
	let decodeResult = $state<InspectorDecodeResult | null>(null);
	let decodeError = $state('');

	function doDecode() {
		decodeError = '';
		decodeResult = null;
		const outcome = decodeInspectorInput(decodeInput);
		if (outcome.ok) decodeResult = outcome.result;
		else decodeError = outcome.error;
	}

	// --- Encode Tab ---
	let selectedPersona = $state('N');
	let adherenceLevel = $state(3);
	let selectedScopes = $state<Record<string, boolean>>({});
	let encodeNamespace = $state('');
	let encodeVersion = $state('');

	let encodedResult = $derived.by(() => {
		const scopeChars = Object.entries(selectedScopes)
			.filter(([, v]) => v)
			.map(([k]) => k);
		try {
			return {
				value: encodeCSM1(
					selectedPersona,
					adherenceLevel,
					scopeChars,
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

	let ackMessage = $derived.by(() => {
		return generateAck(helloMessage);
	});

	// --- Examples Tab ---
	function loadExample(example: Example) {
		activeTab = 'decode';
		decodeInput = example.value;
		doDecode();
	}

	const LEVEL_LABELS: Record<number, string> = {
		0: 'Minimal',
		1: 'Relaxed',
		2: 'Moderate',
		3: 'Standard',
		4: 'Strict',
		5: 'Maximum'
	};

	const TAB_ITEMS = [
		{ id: 'decode' as const, label: 'Decode', icon: 'fa-magnifying-glass' },
		{ id: 'encode' as const, label: 'Encode', icon: 'fa-pen' },
		{ id: 'capability' as const, label: 'Capability', icon: 'fa-handshake' },
		{ id: 'layers' as const, label: 'Layers', icon: 'fa-layer-group' },
		{ id: 'examples' as const, label: 'Examples', icon: 'fa-book-open' }
	];

	function onTabKeydown(event: KeyboardEvent) {
		const index = TAB_ITEMS.findIndex((tab) => tab.id === activeTab);
		let nextIndex = -1;
		if (event.key === 'ArrowRight') nextIndex = (index + 1) % TAB_ITEMS.length;
		else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
		else if (event.key === 'Home') nextIndex = 0;
		else if (event.key === 'End') nextIndex = TAB_ITEMS.length - 1;
		if (nextIndex < 0) return;
		event.preventDefault();
		const next = TAB_ITEMS[nextIndex];
		activeTab = next.id;
		document.getElementById(`tab-${next.id}`)?.focus();
	}

	function assuranceBadgeClass(status: string): string {
		if (status === 'passed') return 'badge-success';
		if (status === 'failed') return 'badge-danger';
		if (status === 'not_applicable') return 'badge-muted';
		return 'badge-primary';
	}
</script>


<div class="inspector-shell">
	<a href="#inspector-main" class="skip-link">Skip to main content</a>
	<!-- Header -->
	<header class="inspector-header">
		<div class="header-inner">
			<div class="header-brand">
				<a
					href="https://valuecontextprotocol.org"
					class="back-link"
					rel="noopener noreferrer"
					aria-label="Back to VCP site"
				>
					<i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
				</a>
				<div>
					<h1 class="header-title">
						<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
						VCP Inspector
					</h1>
					<p class="header-subtitle">
						Inspect UVC tokens (VCP/I) and URIs, CSM-1 codes, WC/AS welfare snapshots, Agent Runtime
						artifacts, and capability negotiation
					</p>
				</div>
			</div>
			<a href="https://valuecontextprotocol.org/docs" class="docs-link" rel="noopener noreferrer">
				<i class="fa-solid fa-book" aria-hidden="true"></i>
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
					onclick={() => (activeTab = tab.id)}
					onkeydown={onTabKeydown}
				>
					<i class="fa-solid {tab.icon}" aria-hidden="true"></i>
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
							aria-invalid={Boolean(decodeError)}
							onkeydown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), doDecode())}
							rows="3"
						></textarea>
						<button type="button" class="btn-primary" onclick={doDecode}>
							<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
							Decode
						</button>
					</div>
					<p id="decode-hint" class="field-hint">
						Enter decodes · Shift+Enter adds a line (needed for a WC + AS welfare pair)
					</p>
				</div>

				{#if decodeError}
					<div class="alert alert-error" role="alert">
						<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
						<p>{decodeError}</p>
					</div>
				{/if}

				{#if decodeResult?.type === 'token'}
					{@const t = decodeResult.data}
					<div class="result-section">
						<h2 class="result-title">
							<i class="fa-solid fa-key" aria-hidden="true"></i>
							UVC token (VCP/I)
						</h2>
						<div class="glass-card result-card">
							<!-- Syntax highlighted token -->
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

							<!-- Breakdown table -->
							<table class="detail-table">
								<tbody>
									<tr>
										<th scope="row" class="detail-key">Domain</th>
										<td class="token-domain">{t.domain}</td>
									</tr>
									{#if t.path.length > 0}
										<tr>
											<th scope="row" class="detail-key">Path</th>
											<td class="token-path">{t.path.join(' > ')}</td>
										</tr>
									{/if}
									<tr>
										<th scope="row" class="detail-key">Approach</th>
										<td class="token-approach">{t.approach}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Role</th>
										<td class="token-role">{t.role}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Version</th>
										<td class="token-version">{t.version ?? '(none)'}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Version selector</th>
										<td>{t.versionConstraint}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Namespace</th>
										<td class="token-namespace">{t.namespace ?? '(none)'}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Depth</th>
										<td>{t.depth} segments</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Canonical</th>
										<td class="mono">{t.canonical}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">URI (creed://, example issuer creed.space)</th>
										<td class="mono">{t.uri}</td>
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
							<i class="fa-solid fa-code" aria-hidden="true"></i>
							CSM-1 code
						</h2>
						<div class="glass-card result-card">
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
										<th scope="row" class="detail-key">Persona</th>
										<td>
											<span class="token-domain">{c.persona.name}</span>
											<span class="detail-note"> — {c.persona.description}</span>
										</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Level</th>
										<td>
											<span class="token-approach">{c.level}/5</span>
											<span class="detail-note"> ({LEVEL_LABELS[c.level] ?? 'Unknown'})</span>
											{#if c.isMaximum}
												<span class="badge badge-danger">MAX</span>
											{/if}
										</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Scopes</th>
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
										<th scope="row" class="detail-key">Namespace</th>
										<td class="token-namespace">{c.namespace ?? '(none)'}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Version</th>
										<td class="token-version">{c.version ?? '(none)'}</td>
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
							<i class="fa-solid fa-code" aria-hidden="true"></i>
							CSM-1 COMPACT code
						</h2>
						<div class="glass-card result-card">
							<div class="token-preview">
								<span class="token-sep">CS1|</span><span class="token-domain">{c.persona.name.toLowerCase()}</span><span class="token-sep">|</span><span class="token-approach">{c.level}</span><span class="token-sep">|</span><span class="token-path">{c.token.raw}</span><span class="token-sep">|</span>
								{#each c.scopes as scope, i}
									{#if i > 0}<span class="token-sep">,</span>{/if}<span class="token-role">{scope.char}</span>
								{/each}
							</div>

							<table class="detail-table">
								<tbody>
									<tr>
										<th scope="row" class="detail-key">Persona</th>
										<td>
											<span class="token-domain">{c.persona.name}</span>
											<span class="detail-note"> — {c.persona.description}</span>
										</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Level</th>
										<td>
											<span class="token-approach">{c.level}/5</span>
											<span class="detail-note"> ({LEVEL_LABELS[c.level] ?? 'Unknown'})</span>
											{#if c.isMaximum}
												<span class="badge badge-danger">MAX</span>
											{/if}
										</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Scopes</th>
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
										<th scope="row" class="detail-key">UVC token</th>
										<td class="mono">{c.token.full}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Token version</th>
										<td class="token-version">{c.token.version ?? '(none)'}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Token namespace</th>
										<td class="token-namespace">{c.token.namespace ?? '(none)'}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">NANO equivalent</th>
										<td class="mono">{c.encoded}</td>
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
							<i class="fa-solid fa-heart-pulse" aria-hidden="true"></i>
							VCP/S welfare snapshot
							<span class="badge badge-danger">Experimental</span>
						</h2>
						<p class="validation-note">
							WC/AS welfare lines are a VCP 3.2 candidate, not part of the v3.1 baseline, and not
							implemented in VCP-SDK 4.2.0.
						</p>
						<div class="glass-card result-card">
							<div class="welfare-header">
								<span class="welfare-type">Welfare Context and Agent State</span>
								<span class="badge badge-success" style="margin-left: 0;">
									{w.context && w.agentState ? 'WC / AS' : w.context ? 'WC' : 'AS'}
								</span>
							</div>

							<table class="detail-table">
								<tbody>
									<tr>
										<th scope="row" class="detail-key">Affordances</th>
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
											<th scope="row" class="detail-key">Skipped</th>
											<td class="detail-note">
												{w.context.unknownFlags.length} unrecognized flag symbol{w.context.unknownFlags.length === 1 ? '' : 's'}: {w.context.unknownFlags.join(' ')}
											</td>
										</tr>
									{/if}
									<tr>
										<th scope="row" class="detail-key">Attestation</th>
										<td>{w.context ? `${w.context.attestationLevel}/2` : 'Undeclared'}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Schema</th>
										<td class="mono">{w.context?.schemaRef ?? 'Undeclared'}</td>
									</tr>
									<tr>
										<th scope="row" class="detail-key">Agent State</th>
										<td>
											{#if !w.agentState}
												<span class="detail-note">Not reported</span>
											{:else if w.agentState.isNone}
												<span class="detail-note">Explicitly none</span>
											{:else}
												<div class="scope-tags">
													{#each w.agentState.dimensions as dimension}
														<span class="badge badge-primary">
															{dimension.symbol} {dimension.dimension}: {dimension.value} ({dimension.intensity}/5)
														</span>
													{/each}
												</div>
											{/if}
										</td>
									</tr>
									{#if w.agentState && w.agentState.unknownDimensions.length > 0}
										<tr>
											<th scope="row" class="detail-key">Skipped</th>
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
					<div class="result-section">
						<h2 class="result-title">
							<i class="fa-solid fa-gauge-high" aria-hidden="true"></i>
							Agent Runtime Profile artifact
						</h2>
						<div class="glass-card result-card">
							<div class="runtime-header">
								<div>
									<span class="runtime-kind">{artifact.kind}</span>
									<p class="runtime-summary">{artifact.summary}</p>
								</div>
								<span class="badge badge-primary">v{artifact.version}</span>
							</div>
							<table class="detail-table">
								<tbody>
									<tr><th scope="row" class="detail-key">Identity</th><td class="mono">{artifact.title}</td></tr>
									<tr><th scope="row" class="detail-key">State</th><td>{artifact.status}</td></tr>
									<tr><th scope="row" class="detail-key">Effect class</th><td>{artifact.effectClass ?? 'Declared in nested result'}</td></tr>
									<tr><th scope="row" class="detail-key">Authority class</th><td>{artifact.authorityClass ?? 'Declared in nested result'}</td></tr>
									<tr><th scope="row" class="detail-key">Evidence outputs</th><td>{artifact.evidenceRefs.length}</td></tr>
									<tr><th scope="row" class="detail-key">Digest</th><td class="mono digest-cell">{artifact.digest ?? 'Contained in metadata'}</td></tr>
								</tbody>
							</table>
							<section class="runtime-assurance" aria-labelledby="runtime-assurance-title">
								<h3 id="runtime-assurance-title">Independent assurance axes</h3>
								<div class="assurance-vector">
									{#each artifact.assurance as axis}
										<div class="assurance-axis">
											<strong>{axis.axis}</strong>
											<span class="badge {assuranceBadgeClass(axis.status)}">{axis.status}</span>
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
								<summary>Validated JSON</summary>
								<pre class="code-block code-indigo">{JSON.stringify(artifact.raw, null, 2)}</pre>
							</details>
							<p class="validation-note">
								This view enforces the profile's closed root contract and safety-bearing fields. The normative JSON Schema remains the full conformance authority.
							</p>
						</div>
					</div>
				{/if}
			</div>

		<!-- Encode Tab -->
		{:else if activeTab === 'encode'}
			<div class="tab-content" role="tabpanel" id="panel-encode" aria-labelledby="tab-encode">
				<h2 class="section-title">Build a CSM-1 code</h2>

				<!-- Live Preview -->
				<div class="preview-card" role="status" aria-live="polite">
					<div class="preview-label">
						<i class="fa-solid fa-eye" aria-hidden="true"></i>
						Live preview
					</div>
					<div class="preview-value">{encodedResult.value}</div>
				</div>
				{#if encodedResult.error}
					<div class="alert alert-error" role="alert">
						<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
						<p>{encodedResult.error}</p>
					</div>
				{/if}

				<!-- Persona Picker -->
				<div class="field-group">
					<span id="persona-group-label" class="field-label">Persona</span>
					<div class="persona-grid" role="group" aria-labelledby="persona-group-label">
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
					<label for="level-slider" class="field-label">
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
					<div class="level-marks">
						<span>0 Minimal</span>
						<span>1</span>
						<span>2</span>
						<span>3</span>
						<span>4</span>
						<span>5 Maximum</span>
					</div>
				</div>

				<!-- Scope Checkboxes -->
				<div class="field-group">
					<span id="scopes-group-label" class="field-label">Scopes</span>
					<div class="scope-grid" role="group" aria-labelledby="scopes-group-label">
						{#each Object.entries(SCOPES) as [char, info]}
							<label class="scope-option">
								<input
									type="checkbox"
									bind:checked={selectedScopes[char]}
								/>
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
						class="text-input"
						style="text-transform: uppercase;"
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
					<span id="extensions-group-label" class="field-label">Extensions</span>
					<div class="ext-list" role="group" aria-labelledby="extensions-group-label">
						{#each EXTENSIONS as ext}
							<label class="ext-option">
								<input
									type="checkbox"
									bind:checked={selectedExtensions[ext.id]}
								/>
								<div>
									<div class="ext-id">
										{ext.id}
										<span class="badge {ext.status === 'Stable' ? 'badge-success' : ext.status === 'Draft' ? 'badge-primary' : 'badge-danger'}">{ext.status}</span>
									</div>
									<div class="ext-desc">
										{ext.description}{#if ext.baselineNote} ({ext.baselineNote}){/if}
									</div>
								</div>
							</label>
						{/each}
					</div>
				</div>

				<!-- VCP-Hello -->
				<div class="field-group">
					<h3 class="field-label">
						<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
						VCP-Hello (client)
					</h3>
					<pre class="code-block code-green">{JSON.stringify(helloMessage, null, 2)}</pre>
				</div>

				<!-- VCP-Ack -->
				<div class="field-group">
					<h3 class="field-label">
						<i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
						VCP-Ack (server)
					</h3>
					<pre class="code-block code-indigo">{JSON.stringify(ackMessage, null, 2)}</pre>
				</div>
			</div>

		<!-- Layers Tab -->
		{:else if activeTab === 'layers'}
			<div class="tab-content" role="tabpanel" id="panel-layers" aria-labelledby="tab-layers">
				<h2 class="section-title">Protocol layers: {getLayerMnemonic()}</h2>
				<p class="section-desc">
					The VCP six-layer stack, from identity through economic governance.
				</p>

				<div class="layers-stack">
					{#each VCP_LAYERS as layer, i}
						<div class="layer-row" class:layer-supported={layer.inspectorSupport}>
							<div class="layer-id">{layer.id}</div>
							<div class="layer-info">
								<div class="layer-name">
									{layer.name}
									{#if layer.inspectorSupport}
										<span class="badge badge-success" style="margin-left: 0.5rem;">Inspector</span>
									{/if}
								</div>
								<div class="layer-purpose">{layer.purpose}</div>
							</div>
							<div class="layer-index">{i + 1}</div>
						</div>
					{/each}
				</div>
			</div>

		<!-- Examples Tab -->
		{:else if activeTab === 'examples'}
			<div class="tab-content" role="tabpanel" id="panel-examples" aria-labelledby="tab-examples">
				<h2 class="section-title">Example tokens and codes</h2>
				<p class="section-desc">Click any example to load it into the Decode tab.</p>

				<div class="examples-list">
					{#each EXAMPLES as example}
						<button
							type="button"
							class="glass-card example-card"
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
									<code class="example-code">{example.type === 'welfare' ? example.value.split('\n')[0] : example.value}</code>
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
		VCP Inspector v{INSPECTOR_VERSION} &mdash; Value Context Protocol v3.1 &mdash;
		<a href="https://creed.space" rel="noopener noreferrer">Creed Space</a>
	</footer>
</div>

<style>
	/* Shell */
	.inspector-shell {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	.skip-link {
		position: absolute;
		left: -9999px;
		top: 0.75rem;
		z-index: 50;
		padding: 0.5rem 0.875rem;
		border-radius: 8px;
		background: var(--color-vcp-primary);
		color: white;
		font-size: 0.875rem;
		font-weight: 600;
		text-decoration: none;
	}

	.skip-link:focus {
		left: 1rem;
		outline: 2px solid white;
		outline-offset: 2px;
	}

	.back-link:focus-visible,
	.docs-link:focus-visible,
	.tab-btn:focus-visible,
	.btn-primary:focus-visible,
	.persona-btn:focus-visible,
	.example-card:focus-visible,
	.scope-option:focus-within,
	.ext-option:focus-within,
	.runtime-lineage summary:focus-visible,
	.runtime-raw summary:focus-visible {
		outline: 2px solid var(--color-vcp-primary-hover);
		outline-offset: 2px;
	}

	/* Header */
	.inspector-header {
		border-bottom: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-elevated);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
	}

	.header-inner {
		max-width: 56rem;
		margin: 0 auto;
		padding: 1rem 1.5rem;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.header-brand {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.back-link {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 8px;
		color: var(--color-vcp-muted);
		text-decoration: none;
		transition: all 0.15s ease;
		border: 1px solid var(--color-vcp-border);
	}

	.back-link:hover {
		color: var(--color-vcp-primary);
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
		text-decoration: none;
	}

	.header-title {
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--color-vcp-text);
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.header-title i {
		color: var(--color-vcp-primary);
		font-size: 1rem;
	}

	.header-subtitle {
		font-size: 0.8125rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.125rem;
	}

	.docs-link {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 1rem;
		border-radius: 8px;
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--color-vcp-muted);
		text-decoration: none;
		border: 1px solid var(--color-vcp-border);
		transition: all 0.15s ease;
	}

	.docs-link:hover {
		color: var(--color-vcp-primary);
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
		text-decoration: none;
	}

	/* Tab Navigation */
	.tab-nav {
		border-bottom: 1px solid var(--color-vcp-border);
		background: rgba(22, 22, 35, 0.5);
	}

	.tab-nav-inner {
		max-width: 56rem;
		margin: 0 auto;
		padding: 0 1.5rem;
		display: flex;
		gap: 0.25rem;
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
		transition: all 0.15s ease;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.tab-btn:hover {
		color: var(--color-vcp-muted);
	}

	.tab-btn.active {
		color: var(--color-vcp-primary);
		border-bottom-color: var(--color-vcp-primary);
	}

	.tab-btn i {
		font-size: 0.75rem;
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
		margin-top: 0.25rem;
	}

	.field-group {
		margin-bottom: 0.5rem;
	}

	.input-row {
		display: flex;
		gap: 0.5rem;
	}

	.text-input {
		flex: 1;
		padding: 0.625rem 1rem;
		font-size: 0.875rem;
		color: var(--color-vcp-text);
		background: var(--color-vcp-card);
		border: 1px solid var(--color-vcp-border);
		border-radius: 8px;
		outline: none;
		transition: border-color 0.15s ease;
	}

	.text-input::placeholder {
		color: var(--color-vcp-subtle);
	}

	.text-input:focus {
		border-color: var(--color-vcp-primary);
		box-shadow: 0 0 0 1px var(--color-vcp-primary-muted);
	}

	.btn-primary {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem 1.25rem;
		font-size: 0.875rem;
		font-weight: 500;
		color: white;
		background: linear-gradient(135deg, var(--color-vcp-primary), #8b5cf6);
		border: none;
		border-radius: 8px;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.btn-primary:hover {
		transform: translateY(-1px);
		box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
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
		background: rgba(239, 68, 68, 0.08);
		border: 1px solid rgba(239, 68, 68, 0.2);
		color: #f87171;
	}

	.alert-error i {
		margin-top: 0.125rem;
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
		font-weight: 500;
		color: var(--color-vcp-text);
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.result-title i {
		color: var(--color-vcp-primary);
	}

	.result-card {
		padding: 1.25rem;
		border-radius: 12px;
	}

	.section-title {
		font-size: 1.125rem;
		font-weight: 500;
		color: var(--color-vcp-text);
	}

	.section-desc {
		font-size: 0.875rem;
		color: var(--color-vcp-subtle);
		margin-top: -0.75rem;
	}

	/* Token syntax colors */
	.token-preview {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.125rem;
		margin-bottom: 1rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--color-vcp-border);
	}

	.token-domain { color: #818cf8; }
	.token-path { color: #a78bfa; }
	.token-approach { color: #fbbf24; }
	.token-role { color: #34d399; }
	.token-version { color: #a78bfa; }
	.token-namespace { color: #f472b6; }
	.token-sep { color: var(--color-vcp-subtle); }

	/* Detail table */
	.detail-table {
		width: 100%;
		font-size: 0.875rem;
	}

	.detail-table tr {
		border-bottom: 1px solid var(--color-vcp-border);
	}

	.detail-table tr:last-child {
		border-bottom: none;
	}

	.detail-table th,
	.detail-table td {
		padding: 0.5rem 0;
		text-align: left;
	}

	.detail-table .detail-key {
		padding-right: 1rem;
		font-weight: 500;
		color: var(--color-vcp-subtle);
		white-space: nowrap;
		width: 100px;
	}

	.detail-note {
		color: var(--color-vcp-subtle);
	}

	.mono {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		color: var(--color-vcp-muted);
	}

	/* Badges */
	.badge {
		display: inline-flex;
		align-items: center;
		padding: 0.125rem 0.5rem;
		border-radius: 4px;
		font-size: 0.6875rem;
		font-weight: 600;
		margin-left: 0.5rem;
	}

	.badge-primary {
		background: var(--color-vcp-primary-muted);
		color: var(--color-vcp-primary);
	}

	.badge-success {
		background: rgba(34, 197, 94, 0.15);
		color: #34d399;
	}

	.badge-danger {
		background: rgba(239, 68, 68, 0.15);
		color: #f87171;
	}

	.badge-muted {
		background: rgba(255, 255, 255, 0.08);
		color: var(--color-vcp-subtle);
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
		border: 1px solid rgba(99, 102, 241, 0.25);
		border-radius: 12px;
		padding: 1.25rem;
	}

	.preview-label {
		font-size: 0.6875rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--color-vcp-primary);
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-bottom: 0.375rem;
	}

	.preview-value {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.75rem;
		color: var(--color-vcp-text);
		font-weight: 600;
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
		transition: all 0.15s ease;
	}

	.persona-btn:hover {
		border-color: var(--color-vcp-border-hover);
	}

	.persona-btn.active {
		border-color: var(--color-vcp-primary);
		background: var(--color-vcp-primary-muted);
		color: var(--color-vcp-primary-hover);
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
		display: flex;
		justify-content: space-between;
		font-size: 0.6875rem;
		color: var(--color-vcp-subtle);
		margin-top: 0.25rem;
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
		transition: border-color 0.15s ease;
	}

	.scope-option:hover {
		border-color: var(--color-vcp-border-hover);
	}

	.scope-char {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		color: #34d399;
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
		transition: border-color 0.15s ease;
	}

	.ext-option:hover {
		border-color: var(--color-vcp-border-hover);
	}

	.ext-option input {
		margin-top: 0.125rem;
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
	}

	/* Code blocks */
	.code-block {
		overflow-x: auto;
		border-radius: 8px;
		border: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-card);
		padding: 1rem;
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.75rem;
		line-height: 1.6;
	}

	.code-green { color: #34d399; }
	.code-indigo { color: #818cf8; }

	/* Examples */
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
		transition: all 0.15s ease;
	}

	.example-card:hover {
		transform: translateY(-1px);
		border-color: var(--color-vcp-primary) !important;
	}

	.example-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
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
	}

	.example-meta .badge {
		margin-left: 0;
	}

	.example-code {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.8125rem;
		color: var(--color-vcp-muted);
	}

	/* Footer */
	.inspector-footer {
		border-top: 1px solid var(--color-vcp-border);
		padding: 1rem;
		text-align: center;
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
	}

	.inspector-footer a {
		color: var(--color-vcp-primary);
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
		min-height: 3.5rem;
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 0.8125rem;
		line-height: 1.5;
	}

	/* Welfare signal */
	.welfare-header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 1rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--color-vcp-border);
	}

	.welfare-type {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--color-vcp-text);
		text-transform: uppercase;
		letter-spacing: 0.02em;
	}

	.welfare-type-cell {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		color: #f472b6;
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
		color: #818cf8;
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
		color: var(--color-vcp-muted);
		font-size: 0.8125rem;
	}

	.runtime-raw summary {
		cursor: pointer;
		margin-bottom: 0.75rem;
	}

	.digest-cell {
		word-break: break-all;
	}

	.runtime-assurance {
		margin-top: 1rem;
	}

	.runtime-assurance h3 {
		margin-bottom: 0.75rem;
		font-size: 0.875rem;
		color: var(--color-vcp-muted);
	}

	.assurance-vector {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: 0.75rem;
	}

	.assurance-axis {
		padding: 0.75rem;
		border: 1px solid var(--color-vcp-border);
		border-radius: 8px;
	}

	.assurance-axis strong {
		margin-right: 0.5rem;
		text-transform: capitalize;
	}

	.assurance-axis p {
		margin-top: 0.5rem;
		font-size: 0.75rem;
		color: var(--color-vcp-subtle);
	}

	.runtime-lineage,
	.runtime-next {
		margin-top: 1rem;
		padding: 0.75rem;
		border: 1px solid var(--color-vcp-border);
		border-radius: 8px;
	}

	.runtime-lineage ul,
	.runtime-next ul {
		margin: 0.75rem 0 0 1rem;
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
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.875rem 1rem;
		border-radius: 8px;
		border: 1px solid var(--color-vcp-border);
		background: var(--color-vcp-card);
		transition: border-color 0.15s ease;
	}

	.layer-row.layer-supported {
		border-color: rgba(99, 102, 241, 0.3);
		background: var(--color-vcp-primary-muted);
	}

	.layer-id {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--color-vcp-primary);
		width: 2.5rem;
		text-align: center;
		flex-shrink: 0;
	}

	.layer-info {
		flex: 1;
	}

	.layer-name {
		font-size: 0.9375rem;
		font-weight: 500;
		color: var(--color-vcp-text);
		display: flex;
		align-items: center;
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

		.header-inner {
			padding: 0.75rem 1rem;
		}
	}

	@media (max-width: 480px) {
		.persona-grid {
			grid-template-columns: repeat(2, 1fr);
		}

		.scope-grid {
			grid-template-columns: 1fr;
		}

		.input-row {
			flex-direction: column;
		}
	}
</style>
