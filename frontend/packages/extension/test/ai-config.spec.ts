import { describe, expect, it } from 'vitest';
import {
  normalizeAIConfig,
  saveAIConfig
} from '@nightingale/service-worker/chrome-api/ai-config';

describe('AI model configuration', () => {
  it('normalizes missing credentials to empty values', () => {
    const config = normalizeAIConfig({ provider: 'deepseek', modelId: 'deepseek-chat' });

    expect(config.deepseekAuthToken).toBe('');
    expect(config.deepseekCookies).toBe('');
  });

  it('preserves manually configured credentials', () => {
    const config = normalizeAIConfig({
      deepseekAuthToken: 'Bearer custom-token',
      deepseekCookies: 'session=custom-cookie'
    });

    expect(config.deepseekAuthToken).toBe('Bearer custom-token');
    expect(config.deepseekCookies).toBe('session=custom-cookie');
  });

  it('defaults older configurations to custom mode and preserves backend mode', () => {
    expect(normalizeAIConfig({ provider: 'openai' }).connectionMode).toBe('custom');
    expect(normalizeAIConfig({ connectionMode: 'backend' }).connectionMode).toBe('backend');
    expect(normalizeAIConfig({ connectionMode: 'unknown' }).connectionMode).toBe('custom');
  });

  it('keeps DeepSeek credentials when older settings screens save other fields', async () => {
    await chrome.storage.local.set({
      ai_assistant_config: {
        provider: 'deepseek',
        deepseekAuthToken: 'Bearer custom-token',
        deepseekCookies: 'session=custom-cookie'
      }
    });

    const config = await saveAIConfig({ provider: 'openai', apiKey: 'openai-key' });

    expect(config.deepseekAuthToken).toBe('Bearer custom-token');
    expect(config.deepseekCookies).toBe('session=custom-cookie');
  });

  it('preserves the global connection mode when older settings screens save other fields', async () => {
    await chrome.storage.local.set({
      ai_assistant_config: {
        connectionMode: 'backend',
        provider: 'openai',
        modelId: 'existing-model',
        apiKey: 'existing-key'
      }
    });

    const config = await saveAIConfig({ apiBaseUrl: 'https://proxy.example/v1' });

    expect(config.connectionMode).toBe('backend');
    expect(config.provider).toBe('openai');
    expect(config.modelId).toBe('existing-model');
    expect(config.apiKey).toBe('existing-key');
    expect(config.apiBaseUrl).toBe('https://proxy.example/v1');
  });
});
