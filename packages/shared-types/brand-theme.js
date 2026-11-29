export const BRAND_COLORS = { petrol: '#123B3A', ivory: '#F3EDE1', coral: '#F27A5E', lime: '#D9F36A' };
export const THEME_ROLES = ['headerBackground', 'headerText', 'footerBackground', 'footerText', 'headingText', 'bodyText', 'mutedText', 'linkText', 'primaryButtonBackground', 'primaryButtonText', 'secondaryButtonBackground', 'secondaryButtonText', 'cardBackground', 'cardText', 'cardBorder', 'sectionBackground', 'fieldBackground', 'fieldText', 'fieldBorder', 'decoration', 'gameFrame'];
const palette = Object.values(BRAND_COLORS);
export function createDefaultSiteTheme() { return { version: 1, background: BRAND_COLORS.ivory, roles: Object.fromEntries(THEME_ROLES.map(role => [role, { mode: 'auto', color: null }])) }; }
function luminance(hex) { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
export function contrast(a, b) { const [x, y] = [luminance(a), luminance(b)].sort((u, v) => v - u); return (x + .05) / (y + .05); }
function bestText(bg) { return contrast(bg, BRAND_COLORS.petrol) >= contrast(bg, BRAND_COLORS.ivory) ? BRAND_COLORS.petrol : BRAND_COLORS.ivory; }
function pick(bg, candidates, min = 0) { return [...candidates].sort((a, b) => contrast(bg, b) - contrast(bg, a)).find(c => contrast(bg, c) >= min) || candidates.reduce((a, b) => contrast(bg, a) > contrast(bg, b) ? a : b); }
export function resolveSiteTheme(input) {
    const bg = input.background, alternate = bg === BRAND_COLORS.petrol ? BRAND_COLORS.lime : BRAND_COLORS.petrol;
    const auto = { headerBackground: bg, headerText: bestText(bg), footerBackground: bg, footerText: bestText(bg), headingText: bestText(bg), bodyText: bestText(bg), mutedText: bestText(bg), linkText: pick(bg, [BRAND_COLORS.petrol, BRAND_COLORS.ivory, BRAND_COLORS.coral, BRAND_COLORS.lime], 4.5), primaryButtonBackground: pick(bg, palette.filter(c => c !== bg)), primaryButtonText: BRAND_COLORS.ivory, secondaryButtonBackground: bg, secondaryButtonText: bestText(bg), cardBackground: bg === BRAND_COLORS.coral || bg === BRAND_COLORS.lime ? BRAND_COLORS.petrol : bg, cardText: bg === BRAND_COLORS.coral || bg === BRAND_COLORS.lime ? BRAND_COLORS.ivory : bestText(bg), cardBorder: alternate, sectionBackground: bg, fieldBackground: bg === BRAND_COLORS.petrol ? BRAND_COLORS.petrol : BRAND_COLORS.ivory, fieldText: bg === BRAND_COLORS.petrol ? BRAND_COLORS.ivory : BRAND_COLORS.petrol, fieldBorder: bg === BRAND_COLORS.petrol ? BRAND_COLORS.lime : BRAND_COLORS.petrol, decoration: alternate, gameFrame: bg };
    // Keep automatic text pairs readable even when using accent backgrounds.
    auto.primaryButtonText = bestText(auto.primaryButtonBackground);
    auto.headerText = bestText(auto.headerBackground);
    auto.footerText = bestText(auto.footerBackground);
    auto.headingText = bestText(bg);
    auto.bodyText = bestText(bg);
    auto.mutedText = bestText(bg);
    auto.secondaryButtonText = bestText(auto.secondaryButtonBackground);
    auto.cardText = bestText(auto.cardBackground);
    auto.fieldText = bestText(auto.fieldBackground);
    return Object.fromEntries(THEME_ROLES.map(role => [role, input.roles[role]?.mode === 'manual' && input.roles[role].color ? input.roles[role].color : auto[role]]));
}
export const THEME_ROLE_META = { headerBackground: { label: 'خلفية الهيدر', variable: '--theme-header-bg', pair: 'headerText' }, headerText: { label: 'نص الهيدر', variable: '--theme-header-text', pair: 'headerBackground' }, footerBackground: { label: 'خلفية الفوتر', variable: '--theme-footer-bg', pair: 'footerText' }, footerText: { label: 'نص الفوتر', variable: '--theme-footer-text', pair: 'footerBackground' }, headingText: { label: 'العناوين', variable: '--theme-heading', pair: 'sectionBackground' }, bodyText: { label: 'النصوص', variable: '--theme-text', pair: 'sectionBackground' }, mutedText: { label: 'النصوص الثانوية', variable: '--theme-muted', pair: 'sectionBackground' }, linkText: { label: 'الروابط', variable: '--theme-link', pair: 'sectionBackground', threshold: 4.5 }, primaryButtonBackground: { label: 'خلفية الزر الأساسي', variable: '--theme-primary-bg', pair: 'primaryButtonText' }, primaryButtonText: { label: 'نص الزر الأساسي', variable: '--theme-primary-text', pair: 'primaryButtonBackground' }, secondaryButtonBackground: { label: 'خلفية الزر الثانوي', variable: '--theme-secondary-bg', pair: 'secondaryButtonText' }, secondaryButtonText: { label: 'نص الزر الثانوي', variable: '--theme-secondary-text', pair: 'secondaryButtonBackground' }, cardBackground: { label: 'خلفية البطاقات', variable: '--theme-card-bg', pair: 'cardText' }, cardText: { label: 'نص البطاقات', variable: '--theme-card-text', pair: 'cardBackground' }, cardBorder: { label: 'حدود البطاقات', variable: '--theme-card-border', pair: 'cardBackground', threshold: 3 }, sectionBackground: { label: 'خلفية الأقسام', variable: '--theme-section-bg', pair: 'bodyText' }, fieldBackground: { label: 'خلفية الحقول', variable: '--theme-field-bg', pair: 'fieldText' }, fieldText: { label: 'نص الحقول', variable: '--theme-field-text', pair: 'fieldBackground' }, fieldBorder: { label: 'حدود الحقول', variable: '--theme-field-border', pair: 'fieldBackground', threshold: 3 }, decoration: { label: 'الزخارف والرموز', variable: '--theme-decoration' }, gameFrame: { label: 'إطار الألعاب', variable: '--theme-game-frame' } };
export function siteThemeCssVars(theme) { const resolved = resolveSiteTheme(theme); const values = { '--color-background': theme.background, '--color-surface': resolved.cardBackground, '--color-text': resolved.bodyText, '--color-text-muted': resolved.mutedText, '--color-action': resolved.primaryButtonBackground, '--color-action-text': resolved.primaryButtonText, '--color-border': resolved.cardBorder, '--focus-color': resolved.linkText, '--theme-section-bg': resolved.sectionBackground, '--theme-decoration-text': bestText(resolved.decoration) }; for (const role of THEME_ROLES)
    values[THEME_ROLE_META[role].variable] = resolved[role]; return values; }
export function getThemeContrastWarnings(theme) { const colors = resolveSiteTheme(theme); return THEME_ROLES.flatMap(role => { const meta = THEME_ROLE_META[role]; if (theme.roles[role]?.mode !== 'manual' || !meta.pair)
    return []; const ratio = contrast(colors[role], colors[meta.pair]); return ratio < (meta.threshold || 4.5) ? [{ role, label: meta.label, ratio: ratio.toFixed(2), pair: THEME_ROLE_META[meta.pair].label }] : []; }); }
export function isBrandColor(value) { return typeof value === 'string' && palette.includes(value); }
export function normalizeSiteTheme(value) { const base = createDefaultSiteTheme(); if (!value || typeof value !== 'object')
    return base; const raw = value; if (!isBrandColor(raw.background) || !raw.roles || typeof raw.roles !== 'object')
    return base; for (const role of THEME_ROLES) {
    const item = raw.roles[role];
    if (!item || !['auto', 'manual'].includes(String(item.mode)) || (item.mode === 'manual' && !isBrandColor(item.color)) || (item.mode === 'auto' && item.color !== null))
        return base;
    base.roles[role] = { mode: item.mode, color: item.color };
} return { version: 1, background: raw.background, roles: base.roles }; }
