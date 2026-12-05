// @vitest-environment happy-dom
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it } from 'vite-plus/test';
import { ApiContext, createApi } from '../../../shared/api/client';
import { UploadMeme } from './UploadMeme';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act } = React;

function paste(target: Element, files: File[]) {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files } });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

it('queues pasted images without submitting or interfering with text and audio mode', async () => {
  const api = createApi('/api');
  const requests: string[] = [];
  api.defaults.adapter = async (config) => {
    requests.push(config.method!);
    const data = config.url === 'auth/me' ? { id: 'owner' } : { packs: [] };
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  const client = new QueryClient();
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ApiContext.Provider value={api}>
          <QueryClientProvider client={client}>
            <UploadMeme />
          </QueryClientProvider>
        </ApiContext.Provider>,
      ),
    );
    await act(async () => host.querySelector('button')!.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    const image = new File(['png'], 'screenshot.png', { type: 'image/png' });
    await act(async () => expect(paste(dialog, [image])).toBe(true));
    expect(dialog.querySelectorAll('[aria-label="Upload queue"] li')).toHaveLength(1);
    expect(dialog.textContent).toContain('screenshot.png');
    expect(paste(dialog.querySelector('[placeholder="Give it a name"]')!, [])).toBe(false);
    const audio = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent === 'Audio',
    )!;
    await act(async () => audio.click());
    expect(paste(dialog, [image])).toBe(false);
    expect(requests.every((method) => method === 'get')).toBe(true);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
});
