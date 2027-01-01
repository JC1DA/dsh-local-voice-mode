/** Mount these styles with the idle slot so the Client needs no external stylesheet. */
export const voiceStyles = `
.ds-voice-toolbar,
.ds-voice-trigger,
.ds-voice-mic,
.ds-voice-preparation,
.ds-voice-search,
.ds-voice-search button,
.ds-voice-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ds-voice-toolbar button,
.ds-voice-menu button,
.ds-voice-search input {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
}

.ds-voice-toolbar button,
.ds-voice-menu button {
  cursor: pointer;
  border-radius: var(--dsw-radius-sm);
}

.ds-voice-toolbar button:disabled {
  color: var(--dsw-alias-label-dimmed);
  cursor: default;
}

.ds-voice-toolbar,
.ds-voice-menu {
  color: var(--dsw-alias-label-secondary);
  font: 400 13px/20px var(--dsw-font-family);
  white-space: nowrap;
}

.ds-voice-toolbar .ds-voice-trigger {
  anchor-name: var(--ds-voice-anchor);
  height: 28px;
  padding: 0 4px 0 8px;
}

.ds-voice-name,
.ds-voice-value {
  overflow: hidden;
  text-overflow: ellipsis;
}

.ds-voice-name { max-width: 124px; }
.ds-voice-code { display: none; }
.ds-voice-auto { color: var(--dsw-alias-button-info-fill); }
.ds-voice-chevron { flex: none; color: var(--dsw-alias-label-tertiary); }
.ds-voice-trigger .ds-voice-chevron { color: var(--dsw-alias-label-caption); }
.ds-voice-trigger[aria-expanded=true] .ds-voice-chevron { transform: rotate(180deg); }
.ds-voice-row .ds-voice-chevron { transform: rotate(-90deg); }
.ds-voice-search .ds-voice-chevron { transform: rotate(90deg); }

.ds-voice-mic,
.ds-voice-search button {
  width: 28px;
  height: 28px;
  justify-content: center;
}

.ds-voice-preparation {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}

.ds-voice-preparation button {
  color: var(--dsw-alias-brand-primary);
  padding: 0 2px;
}

@container (max-width: 560px) {
  .ds-voice-name,
  .ds-voice-preparation[data-phase=ready] { display: none; }
  .ds-voice-code { display: inline; }
  .ds-voice-preparation { max-width: 128px; flex-wrap: wrap; white-space: normal; }
}

.ds-voice-menu {
  --ds-voice-row-height: 34px;
  position: fixed;
  position-anchor: var(--ds-voice-anchor);
  position-area: top span-left;
  position-try-fallbacks: flip-inline, flip-block, flip-block flip-inline, --ds-voice-tall, --ds-voice-viewport;
  align-self: safe end;
  justify-self: safe end;
  margin: max(12px, var(--dsh-frame-overlay-top, 12px)) 0 8px 12px;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: min(240px, calc(100vw - 24px));
  height: fit-content;
  max-height: min(360px, calc(100dvh - 96px));
  overflow: auto;
  padding: 4px;
  border-radius: var(--dsw-radius-lg);
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-2));
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent);
}

@position-try --ds-voice-tall {
  position-area: span-all span-left;
  margin: 12px 0 12px 12px;
  align-self: safe start;
}

@position-try --ds-voice-viewport {
  position-area: span-all;
  margin: 12px;
}

@supports not (position-area: top span-left) {
  .ds-voice-menu { bottom: 64px; left: 50%; transform: translateX(-50%); margin: 0; }
}

.ds-voice-menu .ds-voice-row {
  width: 100%;
  min-height: var(--ds-voice-row-height);
  padding: 0 8px;
  gap: 6px;
  justify-content: space-between;
  border-radius: var(--dsw-radius-md);
}

.ds-voice-value {
  flex: 1;
  text-align: right;
  color: var(--dsw-alias-label-tertiary);
}

.ds-voice-chunks {
  margin: 4px 8px 3px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  font-variant-numeric: tabular-nums;
}

.ds-voice-chunks .ds-voice-row { padding: 0; }
.ds-voice-chunks input {
  display: block;
  width: 100%;
  height: 20px;
  margin: 0;
  cursor: pointer;
  accent-color: var(--dsw-alias-brand-primary);
}

.ds-voice-bounds,
.ds-voice-chunks [role=status] {
  display: flex;
  justify-content: space-between;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  white-space: normal;
}

.ds-voice-track {
  box-sizing: border-box;
  width: 36px;
  height: 20px;
  padding: 2px;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-border-l3);
}

.ds-voice-track::before {
  content: '';
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsw-alias-switch-thumb);
}

.ds-voice-row[aria-checked=true] .ds-voice-track { background: var(--dsw-alias-brand-primary); }
.ds-voice-row[aria-checked=true] .ds-voice-track::before {
  transform: translateX(16px);
  background: var(--dsw-alias-label-primary-foreground);
}

@media (prefers-reduced-motion: no-preference) {
  .ds-voice-track::before,
  .ds-voice-trigger .ds-voice-chevron { transition: transform 120ms ease; }
}

.ds-voice-search { flex: none; margin: 2px 0 3px; }
.ds-voice-search input { min-width: 0; flex: 1; font-size: 12px; outline: none; }
.ds-voice-search input::placeholder { color: var(--dsw-alias-label-caption); }
.ds-voice-options {
  max-height: calc(9 * var(--ds-voice-row-height));
  overflow-y: auto;
  overscroll-behavior: contain;
}
.ds-voice-empty { padding: 8px; color: var(--dsw-alias-label-tertiary); font-size: 12px; }
@media (pointer: coarse) {
  .ds-voice-search input { font-size: 16px; }
}

.ds-voice-toolbar button:focus-visible,
.ds-voice-chunks input:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
}

.ds-voice-menu button:focus-visible,
.ds-voice-options:not(:has(button:hover)) [data-active=true] {
  outline: none;
  background: var(--dsw-alias-interactive-bg-hover);
}

@media (hover: hover) {
  .ds-voice-toolbar button:hover:not(:disabled),
  .ds-voice-menu button:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
`
