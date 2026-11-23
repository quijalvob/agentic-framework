import type { Page } from '@playwright/test';

export interface DialogRecorder {
  /** Messages of every JavaScript dialog (alert, confirm, prompt, beforeunload) opened so far. */
  readonly messages: readonly string[];
}

/**
 * Record and dismiss every JavaScript dialog the page opens. Start it before the action:
 *
 *   const dialogs = recordDialogs(page);
 *   await page.goto('/');
 *   expect(dialogs.messages).toEqual([]);
 */
export function recordDialogs(page: Page): DialogRecorder {
  const messages: string[] = [];
  page.on('dialog', async (dialog) => {
    messages.push(`${dialog.type()}: ${dialog.message()}`);
    await dialog.dismiss();
  });
  return { messages };
}
