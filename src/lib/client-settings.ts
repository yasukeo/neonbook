"use client";

import { useEffect, useState } from "react";
import { DEFAULT_CLAUDE_MODEL } from "./types";

const KEY_STORAGE = "neonbook_anthropic_api_key";
const MODEL_STORAGE = "neonbook_claude_model";

export interface ClientSettings {
  apiKey: string;
  model: string;
  hasServerKey: boolean;
  setApiKey: (key: string) => void;
  setModel: (model: string) => void;
  getAuthHeaders: () => Record<string, string>;
}

export function useClientSettings(): ClientSettings {
  const [apiKey, setApiKeyState] = useState("");
  const [model, setModelState] = useState(DEFAULT_CLAUDE_MODEL);
  const [hasServerKey, setHasServerKey] = useState(false);

  useEffect(() => {
    try {
      const savedKey = localStorage.getItem(KEY_STORAGE) || "";
      const savedModel = localStorage.getItem(MODEL_STORAGE) || "";
      if (savedKey) setApiKeyState(savedKey);
      if (savedModel) setModelState(savedModel);
    } catch {
      // ignore storage errors
    }

    fetch("/api/status")
      .then((r) => r.json())
      .then((d: { hasServerKey?: boolean; defaultModel?: string }) => {
        setHasServerKey(Boolean(d.hasServerKey));
        try {
          if (!localStorage.getItem(MODEL_STORAGE) && d.defaultModel) {
            setModelState(d.defaultModel);
          }
        } catch {
          // ignore
        }
      })
      .catch(() => {});
  }, []);

  const setApiKey = (key: string) => {
    const trimmed = key.trim();
    setApiKeyState(trimmed);
    try {
      if (trimmed) {
        localStorage.setItem(KEY_STORAGE, trimmed);
      } else {
        localStorage.removeItem(KEY_STORAGE);
      }
    } catch {
      // ignore
    }
  };

  const setModel = (nextModel: string) => {
    const trimmed = nextModel.trim() || DEFAULT_CLAUDE_MODEL;
    setModelState(trimmed);
    try {
      localStorage.setItem(MODEL_STORAGE, trimmed);
    } catch {
      // ignore
    }
  };

  const getAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (apiKey.trim()) {
      headers["x-anthropic-api-key"] = apiKey.trim();
    }
    return headers;
  };

  return {
    apiKey,
    model,
    hasServerKey,
    setApiKey,
    setModel,
    getAuthHeaders,
  };
}
