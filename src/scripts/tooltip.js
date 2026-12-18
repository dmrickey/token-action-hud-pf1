const WIDTH_PROPERTY = '--tah-pf1-tooltip-width';

export function registerTooltipSizing() {
    const manager = game.tooltip;
    const setAnchor = manager._setAnchor;
    if (typeof setAnchor !== 'function') return;

    const document = manager.tooltip.ownerDocument;
    const style = document.createElement('style');
    style.textContent = `
        #tooltip.tah-tooltip,
        .locked-tooltip.tah-tooltip {
            width: var(${WIDTH_PROPERTY}, max-content);
        }
    `;
    document.head.append(style);

    // Foundry has rendered the content by this point. Size it before it reads the bounds.
    manager._setAnchor = function (...args) {
        const tooltip = this.tooltip;
        tooltip.style.removeProperty(WIDTH_PROPERTY);

        if (tooltip.classList.contains('tah-tooltip')) {
            const width = measureWrappedWidth(tooltip);
            if (width !== null) tooltip.style.setProperty(WIDTH_PROPERTY, `${width}px`);
        }

        return setAnchor.apply(this, args);
    };
}

function measureWrappedWidth(tooltip) {
    const content = tooltip.firstElementChild?.matches('.tah-tooltip-wrapper')
        ? tooltip.firstElementChild
        : tooltip;
    const text = content.firstChild;
    if (content.childNodes.length !== 1 || text.nodeType !== Node.TEXT_NODE) return null;

    const range = tooltip.ownerDocument.createRange();
    range.selectNodeContents(text);

    const lines = new Map();
    for (const { top, left, right, width } of range.getClientRects()) {
        if (!width) continue;
        const line = lines.get(top);
        lines.set(top, {
            left: Math.min(left, line?.left ?? left),
            right: Math.max(right, line?.right ?? right)
        });
    }
    if (lines.size < 2) return null;

    const lineWidth = Math.max(...Array.from(lines.values(), ({ left, right }) => right - left));
    const style = tooltip.ownerDocument.defaultView.getComputedStyle(tooltip);
    if (style.boxSizing === 'content-box') return Math.ceil(lineWidth);

    const insets = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
        + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
    return Math.ceil(lineWidth + insets);
}
