/**
 * UIAutomation Utility
 * Provides methods for the AI to interact with the DOM, navigate tabs, and fill forms.
 */

type FormControlElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const isFormControl = (el: Element | null): el is FormControlElement =>
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement;

const getNativeValueSetter = (el: FormControlElement): ((v: string) => void) | undefined => {
    if (el instanceof HTMLTextAreaElement) {
        return Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
    }
    if (el instanceof HTMLSelectElement) {
        return Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
    }
    return Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
};

export const UIAutomation = {
    /**
     * Navigates to a specific tab by triggering its click event
     */
    navigate: (tabId: string): boolean => {
        if (!tabId || !tabId.trim()) return false;
        const normalizedTabId = tabId.trim().toLowerCase();
        console.log(`[UI_AUTO] Navigating to: ${tabId}`);
        // Try direct ID, then prefixed IDs
        const tabElement = document.getElementById(tabId) ||
            document.getElementById(`nav-tab-${tabId}`) ||
            document.getElementById(`admin-subtab-${tabId}`);

        if (tabElement) {
            tabElement.click();
            return true;
        }

        // Fallback search for buttons with text matches
        const buttons = Array.from(document.querySelectorAll('button, a'));
        const target = buttons.find(b =>
            b.textContent?.toLowerCase().includes(normalizedTabId) ||
            b.getAttribute('aria-label')?.toLowerCase().includes(normalizedTabId)
        );

        if (target instanceof HTMLElement) {
            target.click();
            return true;
        }

        return false;
    },

    /**
     * Clicks an element based on text, aria-label, or ID
     */
    clickElement: (identifier: string): boolean => {
        if (!identifier || !identifier.trim()) return false;
        const normalizedIdentifier = identifier.trim().toLowerCase();
        console.log(`[UI_AUTO] Attempting to click: ${identifier}`);

        // Try by ID first
        const byId = document.getElementById(identifier);
        if (byId) {
            byId.click();
            return true;
        }

        // Search all clickable elements
        const elements = Array.from(document.querySelectorAll('button, a, [role="button"]'));
        const target = elements.find(el =>
            el.textContent?.toLowerCase().includes(normalizedIdentifier) ||
            el.getAttribute('aria-label')?.toLowerCase().includes(normalizedIdentifier) ||
            el.getAttribute('title')?.toLowerCase().includes(normalizedIdentifier)
        );

        if (target instanceof HTMLElement) {
            target.click();
            return true;
        }

        return false;
    },

    /**
     * Fills a form field by searching for labels or placeholders
     */
    fillField: (fieldName: string, value: string): boolean => {
        if (!fieldName || !fieldName.trim()) return false;
        const normalizedField = fieldName.trim().toLowerCase();
        console.log(`[UI_AUTO] Filling field "${fieldName}" with: ${value}`);

        const inputs = Array.from(document.querySelectorAll('input, textarea, select')).filter(isFormControl);

        // 1. Try to find input associated with a label
        const labels = Array.from(document.querySelectorAll('label'));
        const targetLabel = labels.find(l => l.textContent?.toLowerCase().includes(normalizedField));

        let targetInput: FormControlElement | null = null;

        if (targetLabel) {
            const forId = targetLabel.getAttribute('for');
            if (forId) {
                const byFor = document.getElementById(forId);
                if (isFormControl(byFor)) targetInput = byFor;
            }
            if (!targetInput) {
                const candidate =
                    targetLabel.querySelector('input, textarea, select') ||
                    targetLabel.nextElementSibling?.querySelector('input, textarea, select') ||
                    targetLabel.nextElementSibling;
                if (isFormControl(candidate)) targetInput = candidate;
            }
        }

        // 2. Try by placeholder
        if (!targetInput) {
            targetInput = inputs.find(i =>
                !(i instanceof HTMLSelectElement) &&
                i.placeholder.toLowerCase().includes(normalizedField)
            ) || null;
        }

        // 3. Try by name or aria-label
        if (!targetInput) {
            targetInput = inputs.find(i =>
                i.getAttribute('name')?.toLowerCase().includes(normalizedField) ||
                i.getAttribute('aria-label')?.toLowerCase().includes(normalizedField)
            ) || null;
        }

        if (targetInput) {
            // Trigger React state update by dispatching an event
            const nativeValueSetter = getNativeValueSetter(targetInput);
            if (nativeValueSetter) {
                nativeValueSetter.call(targetInput, value);
                targetInput.dispatchEvent(new Event('input', { bubbles: true }));
                targetInput.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }
        }

        return false;
    },

    /**
     * Scans the current view for actionable items to provide context to AI
     */
    getVisibleContext: () => {
        const buttons = Array.from(document.querySelectorAll('button, a'))
            .map(el => el.textContent?.trim())
            .filter((text): text is string => Boolean(text && text.length > 0 && text.length < 30));

        const inputs = Array.from(document.querySelectorAll('input, textarea'))
            .filter((el): el is HTMLInputElement | HTMLTextAreaElement =>
                el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
            )
            .map(el => el.placeholder || el.name)
            .filter(Boolean);

        return {
            visibleButtons: [...new Set(buttons)],
            visibleFields: [...new Set(inputs)],
            currentUrl: window.location.href,
            timestamp: new Date().toISOString()
        };
    }
};
