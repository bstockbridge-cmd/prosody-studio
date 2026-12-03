import React from 'react';
import type { AnyProviderOption, ProviderHealth } from '../types/prosody';

interface ProviderSelectorProps<T extends AnyProviderOption> {
  options: T[];
  value: T;
  onChange: (next: T) => void;
  health: ProviderHealth | null;
  disabled?: boolean;
  size?: 'xs' | 'sm';
}

const LABELS: Record<AnyProviderOption, string> = {
  auto: 'Auto',
  groq: 'Groq',
  gemini: 'Gemini',
  apify: 'Apify',
};

export function ProviderSelector<T extends AnyProviderOption>({
  options,
  value,
  onChange,
  health,
  disabled = false,
  size = 'xs',
}: ProviderSelectorProps<T>) {
  const getKeyStatus = (opt: AnyProviderOption): { configured: boolean | null; tooltip: string } => {
    if (opt === 'auto') {
      return { configured: null, tooltip: 'Automatically picks best available provider & fallback' };
    }
    if (!health) {
      return { configured: null, tooltip: `Use ${LABELS[opt]}` };
    }
    if (opt === 'groq') {
      return health.groqConfigured
        ? { configured: true, tooltip: 'Groq (GROQ_API_KEY configured)' }
        : { configured: false, tooltip: 'Groq (GROQ_API_KEY not detected — set in .env or AI Studio Secrets)' };
    }
    if (opt === 'gemini') {
      return health.geminiConfigured
        ? { configured: true, tooltip: 'Gemini (GEMINI_API_KEY configured)' }
        : { configured: false, tooltip: 'Gemini (GEMINI_API_KEY not detected — set in .env or AI Studio Secrets)' };
    }
    return health.apifyConfigured
      ? { configured: true, tooltip: 'Apify (APIFY_API_TOKEN configured)' }
      : { configured: false, tooltip: 'Apify (APIFY_API_TOKEN not detected — set in .env or AI Studio Secrets)' };
  };

  return (
    <div
      className={`inline-flex items-center bg-gray-100 dark:bg-[#0b0b0e] p-0.5 rounded-lg border border-gray-200 dark:border-white/10 ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      }`}
    >
      {options.map((opt) => {
        const active = value === opt;
        const status = getKeyStatus(opt);
        return (
          <button
            key={opt}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt)}
            title={status.tooltip}
            className={`${
              size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
            } rounded-md font-bold transition-all flex items-center gap-1 cursor-pointer ${
              active
                ? 'bg-white dark:bg-[#23232b] text-gray-900 dark:text-white shadow-xs border border-gray-200/80 dark:border-white/15'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 border border-transparent'
            }`}
          >
            {status.configured !== null && (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  status.configured ? 'bg-emerald-500' : 'bg-amber-400/80'
                }`}
              />
            )}
            <span>{LABELS[opt]}</span>
          </button>
        );
      })}
    </div>
  );
}
