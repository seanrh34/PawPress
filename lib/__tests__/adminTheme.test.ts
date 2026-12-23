import { afterEach, describe, expect, it, vi } from 'vitest';

function installBrowser(storage: {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}) {
  const dataset: Record<string, string> = {};
  vi.stubGlobal('window', {
    localStorage: storage,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('document', { documentElement: { dataset } });
  return dataset;
}

describe('AdminTheme theme snapshot', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('toggles both ways when localStorage read and write are blocked', async () => {
    const blocked = () => {
      throw new Error('storage blocked');
    };
    const dataset = installBrowser({ getItem: blocked, setItem: blocked });
    vi.resetModules();
    const { applyAdminTheme, getThemeSnapshot } = await import('@/components/admin/AdminTheme');

    expect(getThemeSnapshot()).toBe('light');
    applyAdminTheme('dark');
    expect(getThemeSnapshot()).toBe('dark');
    expect(dataset.adminTheme).toBe('dark');

    applyAdminTheme('light');
    expect(getThemeSnapshot()).toBe('light');
    expect(dataset.adminTheme).toBe('light');
  });

  it('keeps the in-memory override when reads succeed but writes fail', async () => {
    let stored = 'light';
    installBrowser({
      getItem: () => stored,
      setItem: () => {
        throw new Error('quota blocked');
      },
    });
    vi.resetModules();
    const { applyAdminTheme, getThemeSnapshot } = await import('@/components/admin/AdminTheme');

    applyAdminTheme('dark');
    expect(getThemeSnapshot()).toBe('dark');
    applyAdminTheme('light');
    expect(getThemeSnapshot()).toBe('light');
    stored = 'dark';
    expect(getThemeSnapshot()).toBe('light');
  });
});
