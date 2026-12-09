export const ACTIVE_ATTR = 'data-dropdown-active';
export const DROPDOWN_ID = 'k3rn-dropdown-global';
export const STYLE_ID = `k3rn-dropdown-overhaul`;
export const EVENT_NAMESPACE = 'k3rn-dropdown-overhaul';
export const SCROLL_NAMESPACE = 'k3rn-dropdown-scroll';

export const SEARCH_THRESHOLD = 7; // 7是完美的数字哦 阿门

export const DEFAULT_THEME_NAME = '默认';
export const DEFAULT_STYLE = `\
#${DROPDOWN_ID} {
    margin: 0;
    position: absolute;
    z-index: 2147483648 !important;
    box-shadow: 0 4px 12px rgba(0,0,0,0.4);
    max-height: 400px;
    display: flex;
    flex-direction: column;
    background: var(--SmartThemeBlurTintColor);
    color: var(--SmartThemeBodyColor);
    border: 1px solid var(--SmartThemeBorderColor);
    border-radius: 4px;

    overflow: hidden;
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
}

#${DROPDOWN_ID} .search-wrapper {
    padding: 8px;
    flex-shrink: 0;
}

#${DROPDOWN_ID} .search-input {
    width: 100%;
    padding: 6px 8px;
    border-radius: 4px;
    border: 1px solid var(--SmartThemeQuoteColor);
    background: var(--SmartThemeBlurTintColor);
    color: inherit;
    outline: none;
    font-size: 0.9em;
}

#${DROPDOWN_ID} .options-list {
    overflow-y: auto;
    flex-grow: 1;
    max-height: 300px;
}

#${DROPDOWN_ID} .options-list::-webkit-scrollbar {
    width: 6px;
}
#${DROPDOWN_ID} .options-list::-webkit-scrollbar-thumb {
    background: color-mix(contrast-color(var(--SmartThemeBlurTintColor)) 20%,transparent);
    border-radius: 3px;
}

#${DROPDOWN_ID} .option-item {
    position: relative;
    padding: 8px 12px;
    cursor: pointer;
    transition: background 0.1s;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-sizing: border-box;
}
#${DROPDOWN_ID} .option-item:hover {
    background: color-mix(contrast-color(var(--SmartThemeBodyColor)) 30%,transparent);
}
#${DROPDOWN_ID} .option-item.selected {
    background: color-mix(contrast-color(var(--SmartThemeBodyColor)) 20%,transparent);
    font-weight: bold;
    border-left: 3px solid var(--SmartThemeQuoteColor);
}
#${DROPDOWN_ID} .option-item.disabled {
    opacity: 0.5;
    cursor: not-allowed;
    pointer-events: none;
}
#${DROPDOWN_ID}.is-multi .option-item::after {
    content: '';
    width: 14px;
    height: 14px;
    flex-shrink: 0;
    margin-left: 8px;
    border: 1.5px solid var(--SmartThemeBodyColor);
    border-radius: 3px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s ease;
    box-sizing: border-box;
}
#${DROPDOWN_ID}.is-multi .option-item.selected::before {
    content: '';
    width: 0.65em;
    height: 0.65em;
        content: "";
    box-shadow: inset 1em 1em var(--SmartThemeQuoteColor);
    transform-origin: bottom left;
    clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
    color: #fff;
    background: var(--SmartThemeQuoteColor);
    position: absolute;
    right: calc(12px + 0.65em / 4);
}
#${DROPDOWN_ID} .no-results {
    padding: 12px;
    text-align: center;
    color: var(--SmartThemeBodyColor);
    font-style: italic;
    display: none;
}
#${DROPDOWN_ID} .optgroup-header {
    padding: 3px 12px;
    font-size: 0.8em;
    color: var(--SmartThemeQuoteColor);
    pointer-events: none;
    background: rgba(128, 128, 128, 0.2);
}
#${DROPDOWN_ID} .option-item.grouped {
    padding-left: 24px;
}
`;

export const ThemePreset = z.object({
  name: z.string().min(1, '主题名称不能为空'),
  style: z.string(),
});
export type ThemePreset = z.infer<typeof ThemePreset>;

export const ThemeImportSchema = z.object({
  name: z.string().optional(),
  style: z.string({ error: '主题 JSON 中必须包含 style 字段' }),
});
export type ThemeImportSchema = z.infer<typeof ThemeImportSchema>;

export const Config = z
  .object({
    theme: z
      .object({
        current: z.string().default(DEFAULT_THEME_NAME),
        customThemes: z.array(ThemePreset).default([]),
      })
      .prefault({}),
    style: z.string().default(DEFAULT_STYLE),
    overrideSelect2: z.boolean().default(true),
    convertMultiToSelect2: z.boolean().default(true),
    filterMode: z.enum(['blacklist', 'whitelist']).default('blacklist'),
    blacklist: z.string().default('select:has(+ .luker-action-select2)'),
    whitelist: z.string().default(''),
  })
  .prefault({});

export const SettingsImportSchema = Config.unwrap()
  .pick({
    overrideSelect2: true,
    convertMultiToSelect2: true,
    filterMode: true,
    blacklist: true,
    whitelist: true,
  })
  .partial()
  .refine(data => Object.values(data).some(v => v !== undefined), '设置 JSON 中未包含有效配置字段');

export const normalizeStyle = (s?: string): string => {
  return (s ?? '').replace(/\r\n/g, '\n').trim();
};

export const useConfigStore = defineStore('settings', () => {
  let initial = Config.parse(getVariables({ type: 'script', script_id: getScriptId() }));

  // 1. 向下兼容：如果 customThemes 为空但已有 style 与 DEFAULT_STYLE 不同，自动迁入一个“我的主题”
  if (
    initial.theme.customThemes.length === 0 &&
    initial.style &&
    normalizeStyle(initial.style) !== normalizeStyle(DEFAULT_STYLE)
  ) {
    initial = {
      ...initial,
      theme: {
        current: '我的主题',
        customThemes: [{ name: '我的主题', style: initial.style }],
      },
    };
  } else if (initial.theme.current === DEFAULT_THEME_NAME) {
    // 2. 如果当前选中的是默认主题，强制保证 style 与内置 DEFAULT_STYLE 严格一致，清理历史残留
    initial.style = DEFAULT_STYLE;
  } else {
    // 3. 如果当前选中的是自定义主题，若该主题在库中不存在则安全回退到默认；若存在且当前使用中 style 为空才载入库中样式
    const found = initial.theme.customThemes.find(t => t.name === initial.theme.current);
    if (!found) {
      initial.theme.current = DEFAULT_THEME_NAME;
      initial.style = DEFAULT_STYLE;
    } else if (!initial.style) {
      initial.style = found.style;
    }
  }

  const settings = ref(initial);

  // 监听当前主题切换，从库中载入对应样式覆盖使用中样式（被动还原未保存修改）
  watch(
    () => settings.value.theme.current,
    newTheme => {
      if (newTheme === DEFAULT_THEME_NAME) {
        settings.value.style = DEFAULT_STYLE;
      } else {
        const found = settings.value.theme.customThemes.find(t => t.name === newTheme);
        if (found) {
          settings.value.style = found.style;
        }
      }
    },
  );

  watch(
    () => settings.value,
    val => {
      insertOrAssignVariables(klona(val), { type: 'script', script_id: getScriptId() });
      injectGlobalStyles(val.style);
    },
    { deep: true, immediate: true },
  );

  return { settings };
});

const getCurrentConfig = () => {
  if (getActivePinia()) {
    const store = useConfigStore();
    if (store?.settings) {
      return store.settings;
    }
  }
  try {
    return Config.parse(getVariables({ type: 'script', script_id: getScriptId() }));
  } catch {
    return Config.parse({});
  }
};

export interface ParsedSelectors {
  valid: string[];
  invalid: { line: number; selector: string }[];
}

let selectorTester: DocumentFragment | null = null;

export const parseSelectors = (raw: string): ParsedSelectors => {
  const valid: string[] = [];
  const invalid: { line: number; selector: string }[] = [];
  if (!selectorTester) {
    selectorTester = document.createDocumentFragment();
  }
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const selector = lines[i].trim();
    if (!selector) continue;
    try {
      selectorTester.querySelector(selector);
      valid.push(selector);
    } catch {
      invalid.push({ line: i + 1, selector });
    }
  }
  return { valid, invalid };
};

let cachedRaw = '';
let cachedValid: string[] = [];

const getValidSelectors = (raw: string): string[] => {
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValid = parseSelectors(raw).valid;
  }
  return cachedValid;
};

export const isSelectAllowed = (el: HTMLElement): boolean => {
  const cfg = getCurrentConfig();
  const raw = cfg.filterMode === 'whitelist' ? cfg.whitelist : cfg.blacklist;
  const selectors = getValidSelectors(raw);
  const matched = selectors.some(sel => el.closest(sel) !== null);
  return cfg.filterMode === 'whitelist' ? matched : !matched;
};

export const isTakeOverSelect2Enabled = (): boolean => getCurrentConfig().overrideSelect2;

export const isConvertMultiToSelect2Enabled = (): boolean => getCurrentConfig().convertMultiToSelect2;

export const injectGlobalStyles = (style?: string) => {
  $(`#${STYLE_ID}`).remove();
  const styleContent = style ?? getCurrentConfig().style ?? DEFAULT_STYLE;
  $(`<style id="${STYLE_ID}">${styleContent}</style>`).appendTo('head');
};
