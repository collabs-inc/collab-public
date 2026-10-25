const TEXT_INPUT = "input, textarea";
const CONTENT_SURFACE = ".embedded-view, .terminal-embed-container";

// The shell is application chrome, not a selectable web page. Guest webviews
// have their own documents; embedded panels must keep selection inside theirs.
export function initSelectionBoundaries(doc) {
	const onKeyDown = (event) => {
		if (event.defaultPrevented || event.altKey ||
			!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "a") return;
		const target = event.target;
		if (target?.isContentEditable || target?.closest?.(TEXT_INPUT)) return;
		event.preventDefault();
	};
	const onSelectionChange = () => {
		const selection = doc.getSelection();
		if (!selection || selection.isCollapsed || !selection.rangeCount) return;
		// Chromium exposes input/textarea selections differently from DOM ranges.
		if (doc.activeElement?.matches(TEXT_INPUT)) return;
		const node = selection.getRangeAt(0).commonAncestorContainer;
		const element = node.nodeType === 1 ? node : node.parentElement;
		if (!element?.closest(CONTENT_SURFACE)) selection.removeAllRanges();
	};
	doc.addEventListener("keydown", onKeyDown);
	// Native Edit > Select All bypasses keydown, so enforce the boundary here too.
	doc.addEventListener("selectionchange", onSelectionChange);
	onSelectionChange();
	return () => {
		doc.removeEventListener("keydown", onKeyDown);
		doc.removeEventListener("selectionchange", onSelectionChange);
	};
}
