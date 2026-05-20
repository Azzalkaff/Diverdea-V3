/**
 * Adaptive prompt assembly — scales verbosity & sections to user toggles.
 * Highest leverage: conditional inclusion + complexity budgets (token efficiency).
 */

const COMPLEXITY_PROFILES = {
    simple: {
        maxCategoryDirectives: 2,
        maxSecondaryDirectives: 0,
        includeDomainPsychology: false,
        maxNavPages: 3,
        responseSections: ['rationale', 'code'],
        tokenBudgetHint: '~4k output tokens — keep prototype minimal: 1 main view + 1 modal max, no extra libraries beyond spec.',
        scopeLine: 'SCOPE: MVP only. One primary user flow. Defer nice-to-haves.'
    },
    medium: {
        maxCategoryDirectives: 4,
        maxSecondaryDirectives: 2,
        includeDomainPsychology: true,
        maxNavPages: 4,
        responseSections: ['rationale', 'schema', 'code', 'testing'],
        tokenBudgetHint: '~6k output tokens — balanced prototype with clear SPA sections.',
        scopeLine: 'SCOPE: Production-ready feel with 3–4 connected features.'
    },
    advanced: {
        maxCategoryDirectives: 6,
        maxSecondaryDirectives: 4,
        includeDomainPsychology: true,
        maxNavPages: 5,
        responseSections: ['rationale', 'schema', 'code', 'testing'],
        tokenBudgetHint: '~8k output tokens — rich interactions OK if still single HTML file.',
        scopeLine: 'SCOPE: Full-featured demo with layered feature synergy.'
    }
};

const PLATFORM_LINES = {
    mobile: 'LAYOUT: Mobile-first (320–428px). Touch targets ≥44px. Bottom nav or compact top bar. No hover-only actions.',
    desktop: 'LAYOUT: Desktop web. Multi-column OK. Keyboard shortcuts for power users.',
    pwa: 'LAYOUT: PWA — offline-first cues, install prompt stub, sync status indicator.'
};

const LANGUAGE_LINES = {
    id: 'COPY: All UI strings & placeholders in Bahasa Indonesia (casual, clear).',
    en: 'COPY: All UI strings & placeholders in English.',
    bilingual: 'COPY: App title in English; labels/descriptions in Bahasa Indonesia.'
};

const BUSINESS_LINES = {
    free: 'MONETIZATION: Free — no paywalls.',
    freemium: 'MONETIZATION: Freemium — mark 1–2 Pro features with upgrade CTA.',
    subscription: 'MONETIZATION: Subscription — show tier/monthly value, trial state.',
    onetime: 'MONETIZATION: One-time purchase — unlock language, no recurring billing UI.'
};

const STYLE_LINES = {
    'very-minimalist': 'DESIGN STYLE: Extreme minimalism — maximum whitespace, tiny text, zero distractions, absolute essentials only.',
    'minimalist': 'DESIGN STYLE: Minimalist — clean surfaces, restrained color palette, ample spacing, focus on clarity.',
    'standard': 'DESIGN STYLE: Standard — balanced UI with comfortable spacing, intuitive hierarchy, professional feel.',
    'elaborate': 'DESIGN STYLE: Elaborate — detailed, polished design; rich visual hierarchy; smooth micro-interactions; design-forward.'
};

const FONT_PAIRINGS = {
    'inter-open-sans': { primary: 'Inter (modern geometric)', secondary: 'Open Sans (clean readable)', feel: 'contemporary & accessible' },
    'roboto-merriweather': { primary: 'Roboto (warm friendly)', secondary: 'Merriweather (elegant serif)', feel: 'warm & sophisticated' },
    'poppins-quicksand': { primary: 'Poppins (playful rounded)', secondary: 'Quicksand (soft rounded)', feel: 'playful & approachable' },
    'playfair-display-libre-baskerville': { primary: 'Playfair Display (elegant serif)', secondary: 'Libre Baskerville (classic serif)', feel: 'luxury & traditional' },
    'space-mono-jetbrains-mono': { primary: 'Space Mono (monospace technical)', secondary: 'JetBrains Mono (code-inspired)', feel: 'technical & developer-focused' },
    'raleway-mulish': { primary: 'Raleway (thin sophisticated)', secondary: 'Mulish (soft humanist)', feel: 'minimal & refined' },
    'montserrat-sora': { primary: 'Montserrat (bold geometric)', secondary: 'Sora (modern minimal)', feel: 'bold & contemporary' },
    'dm-sans-source-serif-pro': { primary: 'DM Sans (humanist approachable)', secondary: 'Source Serif Pro (professional serif)', feel: 'professional & friendly' },
    'outfit-manrope': { primary: 'Outfit (contemporary trendy)', secondary: 'Manrope (geometric futuristic)', feel: 'trendy & futuristic' },
    'work-sans-ibm-plex-mono': { primary: 'Work Sans (functional versatile)', secondary: 'IBM Plex Mono (industrial mono)', feel: 'functional & industrial' }
};

const SCRIPTWRITING_TONES = {
    'professional': 'VOICE: Professional & formal tone — corporate language, precise terminology, no slang or humor.',
    'casual': 'VOICE: Casual & conversational — friendly, approachable, like talking to a friend.',
    'playful': 'VOICE: Playful & humorous — fun, witty, uses clever language and occasional jokes.',
    'technical': 'VOICE: Technical & developer-focused — precise, direct, assumes technical literacy.',
    'educational': 'VOICE: Educational & instructive — explanatory, teaches concepts, patience-focused.',
    'minimalist': 'VOICE: Minimalist — ultra-concise, no fluff, one-liners where possible.',
    'poetic': 'VOICE: Poetic & artistic — creative, metaphorical, inspired language.',
    'motivational': 'VOICE: Motivational & empowering — encouraging, energetic, confidence-building.'
};

const SCRIPTWRITING_MODIFIERS = {
    useEmojis: 'Include emoji in labels and buttons (use tastefully).',
    'dialogLength-short': 'Keep all text ultra-short (5–10 words max per label).',
    'dialogLength-medium': 'Balanced explanations (2–3 sentences max).',
    'dialogLength-long': 'Allow longer descriptions and explanatory text.',
    useErrorEncouragement: 'Make error messages friendly & encouraging, not harsh or strict.'
};

/** Labels that make every generated app look identical */
const GENERIC_NAV = new Set([
    'dashboard', 'features', 'settings', 'home', 'analytics', 'history',
    'profile', 'about', 'notifications', 'messages', 'calendar', 'scanner', 'map', 'character'
]);

function isGenericNav(label) {
    if (!label || typeof label !== 'string') return true;
    return GENERIC_NAV.has(label.trim().toLowerCase());
}

function shortenNavLabel(text, maxLen = 24) {
    if (!text) return '';
    const cleaned = String(text).replace(/[^\w\s\u00C0-\u024F-]/g, ' ').trim();
    const words = cleaned.split(/\s+/).filter(w => w.length > 1 && !/^(dan|atau|the|and|for|with|via)$/i.test(w));
    const label = (words.slice(0, 3).join(' ') || cleaned).slice(0, maxLen).trim();
    if (!label) return '';
    return label.charAt(0).toUpperCase() + label.slice(1);
}

export const PromptComposer = {
    isGenericNav,

    /** Build route names from mechanics / product — not generic admin template */
    deriveNavigationLabels(source, profile) {
        const mechanics = (source.mechanics || []).map(m =>
            typeof m === 'string' ? m : (m?.name || '')
        ).filter(Boolean);

        const custom = (source.navigation || []).filter(n => n && !isGenericNav(n));
        const desiredCount = source.navigationCount
            || Math.min(Math.max(mechanics.length + 1, 2), profile?.maxNavPages ?? 5);
        const max = Math.min(Math.max(desiredCount, 2), profile?.maxNavPages ?? 5);

        if (custom.length >= 2) return custom.slice(0, max);

        const pages = [];
        const hub = shortenNavLabel(source.appName)
            || shortenNavLabel(source.product?.split(/[.!?]/)[0])
            || 'Beranda';
        pages.push(hub);

        for (const m of mechanics) {
            const label = shortenNavLabel(m);
            if (label && !pages.some(p => p.toLowerCase() === label.toLowerCase())) {
                pages.push(label);
            }
        }

        if (pages.length < 2) {
            pages.push(shortenNavLabel(source.category) || 'Eksplorasi');
        }

        return pages.slice(0, max);
    },

    resolveNavigationForPrompt(source, profile) {
        return PromptComposer.deriveNavigationLabels(source, profile);
    },

    suggestNavigationPosition(source) {
        if (['Game 2D', 'Game 3D'].includes(source.category)) return 'top';
        if (source.platform === 'mobile') return 'bottom';
        if (source.platform === 'pwa') return 'bottom';
        return source.navigationPosition || 'left';
    },

    layoutPatternLine(source) {
        const isGame = ['Game 2D', 'Game 3D'].includes(source.category);
        if (isGame) {
            return 'Use full-screen play area + HUD overlay — NOT admin sidebar template.';
        }
        if (!source.useNavigation) {
            return 'Single-screen flow — no boilerplate admin shell.';
        }
        const pos = PromptComposer.suggestNavigationPosition(source);
        if (source.platform === 'mobile' && (pos === 'bottom' || pos === 'top')) {
            return 'Mobile shell: each tab = ONE mechanic with unique UI (not copy-paste card dashboards).';
        }
        if (source.complexity === 'simple') {
            return 'Minimal chrome — avoid Dashboard/Features/Settings trio; one hero + mechanic panels.';
        }
        return 'Each route needs distinct layout tied to a mechanic; no identical grid pages.';
    },

    antiTemplateUxBlock(source) {
        if (['Game 2D', 'Game 3D'].includes(source.category)) return '';
        return `
- **ANTI-TEMPLATE (MANDATORY)**: Do NOT clone a generic SaaS admin (sidebar + 3 identical dashboard cards + Settings gear clone). Visual structure must reflect "${source.product}" and mechanics listed above.
- **Route ↔ Feature map**: Each navigation item implements ONE core mechanic with its own interaction pattern (form, map, chart, camera, timeline, etc.).`;
    },

    getProfile(source) {
        const key = COMPLEXITY_PROFILES[source.complexity] ? source.complexity : 'medium';
        return { key, ...COMPLEXITY_PROFILES[key] };
    },

    pickDirectives(directives, max) {
        if (!directives?.length) return [];
        return directives.slice(0, Math.max(1, max));
    },

    formatDirectives(directives) {
        return directives.map(d => {
            const i = d.indexOf(':');
            return i !== -1 ? `- **${d.slice(0, i)}:**${d.slice(i + 1)}` : `- ${d}`;
        }).join('\n');
    },

    buildAdaptiveProfileBlock(source, profile) {
        const lines = [
            '<generation-profile>',
            `- ${profile.scopeLine}`,
            `- ${profile.tokenBudgetHint}`,
            `- ${PLATFORM_LINES[source.platform] || PLATFORM_LINES.mobile}`,
            `- ${LANGUAGE_LINES[source.language] || LANGUAGE_LINES.id}`,
            `- ${BUSINESS_LINES[source.businessModel] || BUSINESS_LINES.free}`,
            `- ${STYLE_LINES[source.appStyle] || STYLE_LINES.standard}`,
            `- ${SCRIPTWRITING_TONES[source.scriptwritingTone] || SCRIPTWRITING_TONES.professional}`,
        ];
        
        // Add font pairing description
        const fontKey = `${source.primaryFont}-${source.secondaryFont}`;
        if (FONT_PAIRINGS[fontKey]) {
            const pairing = FONT_PAIRINGS[fontKey];
            lines.push(`- TYPOGRAPHY: Primary="${pairing.primary}" + Secondary="${pairing.secondary}" (${pairing.feel}).`);
        } else {
            lines.push(`- TYPOGRAPHY: Primary="${source.primaryFont}" headings + Secondary="${source.secondaryFont}" body text.`);
        }
        
        // Add scriptwriting modifiers
        const modifiers = [];
        if (source.useEmojis) modifiers.push(SCRIPTWRITING_MODIFIERS.useEmojis);
        const dialogKey = `dialogLength-${source.dialogLength}`;
        if (SCRIPTWRITING_MODIFIERS[dialogKey]) modifiers.push(SCRIPTWRITING_MODIFIERS[dialogKey]);
        if (source.useErrorEncouragement) modifiers.push(SCRIPTWRITING_MODIFIERS.useErrorEncouragement);
        
        if (modifiers.length > 0) {
            lines.push(`- MODIFIERS: ${modifiers.join(' ')} `);
        }
        
        lines.push(
            `- Mechanics to implement: ${(source.mechanics || []).length} (do not add extra features beyond this list).`,
            '</generation-profile>'
        );
        return lines.join('\n');
    },

    /** Short AI-integration block (full block still huge in synthesisEngine when useAI). */
    aiIntegrationBrief(source) {
        if (!source.useAI) return '';
        const provider = source.aiApi === 'groq' ? 'Groq (llama-3.1-8b-instant)' : 'Gemini (gemini-3.1-flash-lite)';
        return `- **Live AI (${provider})**: Settings panel for API key + provider. Real API calls only — no setTimeout mocks. Chat/agent may mutate app state via structured actions.`;
    },

    navigationSpec(source, profile) {
        if (!source.useNavigation && !(source.navigation?.length)) {
            return '- **Layout**: Single-screen app. No SPA tab bar required.';
        }
        const pages = PromptComposer.resolveNavigationForPrompt(source, profile);
        const pos = PromptComposer.suggestNavigationPosition(source);
        const layout = PromptComposer.layoutPatternLine(source);
        return `- **SPA routes (exact labels)**: ${pages.map(p => `"${p}"`).join(', ')}. Position: **${pos}**. ${layout} FORBIDDEN unless user chose them: Dashboard, Features, Settings.`;
    },

    buildPlanningExtras(source, profile) {
        return [
            `- **Complexity tier**: ${profile.key}`,
            `- **Platform**: ${source.platform || 'mobile'}`,
            `- **Output language**: ${source.language || 'id'}`,
            `- **Business model**: ${source.businessModel || 'free'}`,
            `- **Design style**: ${source.appStyle || 'standard'}`,
            `- **Font pairing**: ${source.primaryFont} (headings) + ${source.secondaryFont} (body)`,
            profile.key === 'simple'
                ? '- **Blueprint rule**: Nav count = mechanic count; unique labels from mechanics; minimalMockData=true.'
                : '- **Blueprint rule**: navigation[] length MUST equal mechanics count; each label names ONE mechanic (not generic admin words).'
        ].filter(Boolean).join('\n');
    }
};
