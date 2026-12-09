<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  DEFAULT_STYLE,
  DEFAULT_THEME_NAME,
  normalizeStyle,
  parseSelectors,
  SEARCH_THRESHOLD,
  SettingsImportSchema,
  ThemeImportSchema,
  useConfigStore,
} from './conf';

const { settings } = storeToRefs(useConfigStore());

const activeSelectorText = computed({
  get: () => (settings.value.filterMode === 'whitelist' ? settings.value.whitelist : settings.value.blacklist),
  set: val => {
    if (settings.value.filterMode === 'whitelist') {
      settings.value.whitelist = val;
    } else {
      settings.value.blacklist = val;
    }
  },
});

const invalidSelectors = computed(() => parseSelectors(activeSelectorText.value).invalid);

const isDefaultTheme = computed(() => settings.value.theme.current === DEFAULT_THEME_NAME);

const isStyleModified = computed(() => {
  if (isDefaultTheme.value) return false;
  const found = settings.value.theme.customThemes.find(t => t.name === settings.value.theme.current);
  if (!found) return false;
  return normalizeStyle(found.style) !== normalizeStyle(settings.value.style);
});

const saveCurrentTheme = () => {
  if (isDefaultTheme.value) {
    toastr.info('默认内置主题为只读，如需保存请点击 + 号创建新主题！');
    return;
  }
  const found = settings.value.theme.customThemes.find(t => t.name === settings.value.theme.current);
  if (found) {
    found.style = settings.value.style;
    toastr.success(`已保存当前样式至主题 "${found.name}"！`);
  }
};

const callPopupInput = async (title: string, defaultValue = ''): Promise<string | null> => {
  if (
    SillyTavern &&
    typeof SillyTavern.callGenericPopup === 'function' &&
    SillyTavern.POPUP_TYPE?.INPUT !== undefined
  ) {
    const res = await SillyTavern.callGenericPopup(title, SillyTavern.POPUP_TYPE.INPUT, defaultValue, {
      okButton: '确定',
      cancelButton: '取消',
    });
    if (typeof res === 'string') {
      return res.trim();
    }
    return null;
  }
  const res = window.prompt(title, defaultValue);
  return res ? res.trim() : null;
};

const callPopupConfirm = async (message: string, okText = '确定', cancelText = '取消'): Promise<boolean> => {
  if (
    SillyTavern &&
    typeof SillyTavern.callGenericPopup === 'function' &&
    SillyTavern.POPUP_TYPE?.CONFIRM !== undefined
  ) {
    const res = await SillyTavern.callGenericPopup(message, SillyTavern.POPUP_TYPE.CONFIRM, '', {
      okButton: okText,
      cancelButton: cancelText,
    });
    return res === SillyTavern.POPUP_RESULT?.AFFIRMATIVE || res === 1 || res === true;
  }
  return window.confirm(message);
};

const createNewTheme = async () => {
  const name = await callPopupInput('请输入新主题名称：', '');
  if (!name) return;

  if (name === DEFAULT_THEME_NAME || settings.value.theme.customThemes.some(t => t.name === name)) {
    toastr.warning(`主题名称 "${name}" 已存在，请使用其他名称！`);
    return;
  }

  const newTheme = {
    name,
    style: settings.value.style || DEFAULT_STYLE,
  };
  settings.value.theme.customThemes.push(newTheme);
  settings.value.theme.current = name;
  settings.value.style = newTheme.style;
  toastr.success(`已创建并切换至主题 "${name}"！`);
};

const renameCurrentTheme = async () => {
  if (isDefaultTheme.value) {
    toastr.info('默认内置主题不能重命名！');
    return;
  }
  const currentName = settings.value.theme.current;
  const newName = await callPopupInput('请输入新名称：', currentName);
  if (!newName || newName === currentName) return;

  if (newName === DEFAULT_THEME_NAME || settings.value.theme.customThemes.some(t => t.name === newName)) {
    toastr.warning(`主题名称 "${newName}" 已存在！`);
    return;
  }

  const found = settings.value.theme.customThemes.find(t => t.name === currentName);
  if (found) {
    found.name = newName;
  }
  settings.value.theme.current = newName;
  toastr.success(`主题已重命名为 "${newName}"！`);
};

const deleteCurrentTheme = async () => {
  if (isDefaultTheme.value) {
    toastr.info('默认内置主题不能删除！');
    return;
  }
  const themeName = settings.value.theme.current;
  const confirmed = await callPopupConfirm(`确定要删除主题 "${themeName}" 吗？`, '删除', '取消');
  if (!confirmed) return;

  settings.value.theme.customThemes = settings.value.theme.customThemes.filter(t => t.name !== themeName);
  settings.value.theme.current = DEFAULT_THEME_NAME;
  settings.value.style = DEFAULT_STYLE;
  toastr.success(`已删除主题 "${themeName}"，恢复为默认主题！`);
};

const downloadJson = (filename: string, data: unknown) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const readJsonFile = async (file: File): Promise<unknown> => {
  const text = await file.text();
  return JSON.parse(text);
};

const exportCurrentTheme = () => {
  const currentName = settings.value.theme.current;
  const currentStyle = isDefaultTheme.value ? DEFAULT_STYLE : settings.value.style;
  downloadJson(`下拉选项主题-${currentName}.json`, {
    name: currentName,
    style: currentStyle,
  });
  toastr.success(`已导出主题 "${currentName}"！`);
};

const fileInputRef = ref<HTMLInputElement | null>(null);
const settingsFileInputRef = ref<HTMLInputElement | null>(null);

const triggerFileInput = (inputRef: { value: HTMLInputElement | null }) => {
  if (inputRef.value) {
    inputRef.value.value = '';
    inputRef.value.click();
  }
};

const triggerImport = () => triggerFileInput(fileInputRef);
const triggerSettingsImport = () => triggerFileInput(settingsFileInputRef);

const exportSettings = () => {
  const { overrideSelect2, convertMultiToSelect2, filterMode, blacklist, whitelist } = settings.value;
  downloadJson('下拉选项大修-自定义配置.json', {
    overrideSelect2,
    convertMultiToSelect2,
    filterMode,
    blacklist,
    whitelist,
  });
  toastr.success('已导出配置！');
};

const handleSettingsImport = async (e: Event) => {
  const target = e.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  try {
    let json: unknown;
    try {
      json = await readJsonFile(file);
    } catch {
      toastr.error('无法解析 JSON 文件，请检查文件格式！');
      return;
    }

    const parsed = SettingsImportSchema.safeParse(json);
    if (!parsed.success) {
      const errMsg = parsed.error.issues.map(i => i.message).join('; ');
      toastr.error(`配置格式校验失败: ${errMsg}`);
      return;
    }

    const data = parsed.data;
    if (data.overrideSelect2 !== undefined) settings.value.overrideSelect2 = data.overrideSelect2;
    if (data.convertMultiToSelect2 !== undefined) settings.value.convertMultiToSelect2 = data.convertMultiToSelect2;
    if (data.filterMode !== undefined) settings.value.filterMode = data.filterMode;
    if (data.blacklist !== undefined) settings.value.blacklist = data.blacklist;
    if (data.whitelist !== undefined) settings.value.whitelist = data.whitelist;
    toastr.success('配置导入成功！');
  } catch (err) {
    console.error(err);
    toastr.error('导入配置时发生错误，请查看控制台！');
  } finally {
    target.value = '';
  }
};

const handleFileImport = async (e: Event) => {
  const target = e.target as HTMLInputElement;
  const files = target.files;
  if (!files || files.length === 0) return;
  const file = files[0];

  try {
    let json: unknown;
    try {
      json = await readJsonFile(file);
    } catch {
      toastr.error('无法解析 JSON 文件，请检查文件格式！');
      return;
    }

    const parsed = ThemeImportSchema.safeParse(json);
    if (!parsed.success) {
      const errMsg = parsed.error.issues.map(i => i.message).join('; ');
      toastr.error(`主题格式校验失败: ${errMsg}`);
      return;
    }

    const rawName =
      parsed.data.name?.trim() ||
      file.name
        .replace(/^下拉选项主题-/, '')
        .replace(/\.json$/i, '')
        .trim() ||
      '导入主题';
    const style = parsed.data.style;

    let targetName = rawName;
    if (targetName === DEFAULT_THEME_NAME) {
      targetName = `${rawName} (自定义)`;
    }

    const existingIndex = settings.value.theme.customThemes.findIndex(t => t.name === targetName);
    if (existingIndex !== -1) {
      const overwrite = await callPopupConfirm(
        `已存在同名主题 "${targetName}"，是否覆盖？点击“取消”将自动重命名导入。`,
        '覆盖',
        '重命名导入',
      );
      if (overwrite) {
        settings.value.theme.customThemes[existingIndex].style = style;
      } else {
        let counter = 1;
        while (settings.value.theme.customThemes.some(t => t.name === `${targetName} (${counter})`)) {
          counter++;
        }
        targetName = `${targetName} (${counter})`;
        settings.value.theme.customThemes.push({ name: targetName, style });
      }
    } else {
      settings.value.theme.customThemes.push({ name: targetName, style });
    }

    settings.value.theme.current = targetName;
    settings.value.style = style;
    toastr.success(`主题 "${targetName}" 导入成功！`);
  } catch (err) {
    console.error(err);
    toastr.error('导入主题时发生错误，请查看控制台！');
  } finally {
    target.value = '';
  }
};

const toggleExampleSearch = ref(false);
const toggleExampleMultiple = ref(false);
const toggleExampleSelect2 = ref(false);

const exampleTexts = [
  `示例选项 - EXAMPLE`,
  `那是很多年前的事了`,
  `有人用剪刀把时间线剪断`,
  `明天和昨天就连在一起了`,
  `我知道明天会发生什么`,
  `沙丁鱼从地里钻了出来`,
  `车站的月台开了个大洞`,
  `地上的木地板也消失了`,
  `昨天的记忆已淡然逝去`,
  `但何为逝去也不太清楚`,
  `天空之上大厦而立`,
  `眼睛什么都看不见了`,
];

const currentExampleTexts = computed(() =>
  toggleExampleSearch.value ? exampleTexts : exampleTexts.slice(0, SEARCH_THRESHOLD - 1),
);

const exampleSelectRef = ref<HTMLSelectElement | null>(null);

const initSelect2 = async () => {
  await nextTick();
  if (!exampleSelectRef.value) return;
  destroySelect2();
  const el: JQuery<HTMLSelectElement> & { select2: ((...args: any) => any) | undefined } = $(
    exampleSelectRef.value,
  ) as any;
  if (typeof el.select2 !== 'function') return;
  el.select2({ width: '100%' });
};

const destroySelect2 = () => {
  if (exampleSelectRef.value) {
    const el: JQuery<HTMLSelectElement> & { select2: ((...args: any) => any) | undefined } = $(
      exampleSelectRef.value,
    ) as any;
    if (typeof el.select2 === 'function' && el.data('select2')) {
      el.select2('destroy');
    }
  }
  $('#k3rn-dropdown_container .k3rn-example-select + .select2-container').remove();
};

watch(
  [toggleExampleSelect2, toggleExampleMultiple, currentExampleTexts],
  async ([s2]) => {
    if (s2) {
      await initSelect2();
    } else {
      destroySelect2();
    }
  },
  { flush: 'post' },
);

onBeforeUnmount(destroySelect2);
</script>
<template>
  <div id="k3rn-dropdown_container" class="extension_container">
    <div class="k3rn-dropdown-extension-setting">
      <div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header">
          <b>下拉选项大修</b>
          <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
          <div class="flex-container">
            <div class="flex-container">
              <h3>示例</h3>
            </div>
            <select ref="exampleSelectRef" class="wide100p" :multiple="toggleExampleMultiple">
              <option
                v-for="(value, index) in currentExampleTexts"
                :key="value"
                :selected="toggleExampleMultiple ? index === 0 : undefined"
              >
                {{ value }}
              </option>
            </select>
            <div class="flex-container">
              <label class="checkbox_label" type="checkbox" :title="`全量选项（${SEARCH_THRESHOLD}+）`">
                <input v-model="toggleExampleSearch" type="checkbox" />
                <span>显示搜索框</span>
              </label>
            </div>
            <div class="flex-container">
              <label class="checkbox_label" type="checkbox" title="多选（multiple）">
                <input v-model="toggleExampleMultiple" type="checkbox" />
                <span>多选</span>
              </label>
            </div>
            <div class="flex-container">
              <label class="checkbox_label" type="checkbox" title="Select2">
                <input v-model="toggleExampleSelect2" type="checkbox" />
                <span>Select2</span>
              </label>
            </div>
          </div>

          <hr class="sysHR" />
          <div class="flex-container">
            <h3>主题</h3>
          </div>

          <div class="flex-container k3rn-theme-toolbar">
            <select v-model="settings.theme.current" title="切换主题">
              <option :value="DEFAULT_THEME_NAME">默认 (内置)</option>
              <option v-for="t in settings.theme.customThemes" :key="t.name" :value="t.name">
                {{ t.name }}
              </option>
            </select>
            <div
              class="menu_button fa-solid fa-save"
              :class="{ disabled: isDefaultTheme, 'is-unsaved': isStyleModified }"
              :title="
                isDefaultTheme
                  ? '默认内置主题不可覆盖'
                  : isStyleModified
                    ? '保存当前样式修改到此主题'
                    : '当前样式与库中一致'
              "
              @click="saveCurrentTheme"
            ></div>
            <div class="menu_button fa-solid fa-plus" title="新建主题" @click="createNewTheme"></div>
            <div
              class="menu_button fa-solid fa-pen-to-square"
              :class="{ disabled: isDefaultTheme }"
              title="重命名当前主题"
              @click="renameCurrentTheme"
            ></div>
            <div
              class="menu_button red_button fa-solid fa-trash-can"
              :class="{ disabled: isDefaultTheme }"
              title="删除当前主题"
              @click="deleteCurrentTheme"
            ></div>
            <div
              class="menu_button fa-solid fa-file-export"
              title="导出当前主题为 JSON"
              @click="exportCurrentTheme"
            ></div>
            <div class="menu_button fa-solid fa-file-import" title="导入主题 JSON" @click="triggerImport"></div>
            <input ref="fileInputRef" type="file" accept=".json" style="display: none" @change="handleFileImport" />
          </div>

          <div v-if="isDefaultTheme" class="flex-container">
            <div class="info-block warning">
              <i class="fa-solid fa-lock"></i>
              <span>内置主题为只读。点击上方 <b>+</b> 号以基于此主题创建新主题。</span>
            </div>
          </div>

          <div>
            <b>{{ `主题色表 - 随酒馆主题变动` }}</b>
            <br />
            <span>CSS使用例：<code>var(--SmartThemeBodyColor)</code></span>
            <div class="k3rn-color-grid">
              <div>--SmartThemeBodyColor</div>
              <div></div>
              <div>--SmartThemeEmColor</div>
              <div></div>
              <div>--SmartThemeUnderlineColor</div>
              <div></div>
              <div>--SmartThemeQuoteColor</div>
              <div></div>
              <div>--SmartThemeBlurTintColor</div>
              <div></div>
              <div>--SmartThemeChatTintColor</div>
              <div></div>
              <div>--SmartThemeUserMesBlurTintColor</div>
              <div></div>
              <div>--SmartThemeBotMesBlurTintColor</div>
              <div></div>
              <div>--SmartThemeShadowColor</div>
              <div></div>
              <div>--SmartThemeBorderColor</div>
              <div></div>
            </div>
          </div>

          <div class="flex-container">
            <textarea
              v-model="settings.style"
              :readonly="isDefaultTheme"
              :class="{ 'is-readonly': isDefaultTheme }"
              :placeholder="DEFAULT_STYLE"
            ></textarea>
          </div>

          <hr class="sysHR" />
          <div class="flex-container k3rn-section-header">
            <h3>选项</h3>
            <div class="k3rn-section-actions">
              <div class="menu_button fa-solid fa-file-export" title="导出设置为JSON" @click="exportSettings"></div>
              <div
                class="menu_button fa-solid fa-file-import"
                title="导入设置JSON"
                @click="triggerSettingsImport"
              ></div>
              <input
                ref="settingsFileInputRef"
                type="file"
                accept=".json"
                style="display: none"
                @change="handleSettingsImport"
              />
            </div>
          </div>
          <div class="flex-container">
            <label class="checkbox_label" type="checkbox" title="接管如PC端世界书选择&多选框、附加世界书绑定框。">
              <input v-model="settings.overrideSelect2" type="checkbox" />
              <div>
                <span>接管Select2</span>
                <small>接管如PC端世界书选择&多选框、附加世界书绑定框。</small>
              </div>
            </label>
          </div>
          <div class="flex-container">
            <label class="checkbox_label" type="checkbox" title="自动将原生多选框转换为Select2：如移动端世界书多选框。">
              <input v-model="settings.convertMultiToSelect2" type="checkbox" />
              <div>
                <span>自动转换Select2</span>
                <small>自动将原生多选框转换为Select2：如移动端世界书多选框。</small>
              </div>
            </label>
          </div>
          <div class="flex-container">
            <h3>匹配项</h3>
          </div>
          <div class="flex-container k3rn-filter-mode">
            <select v-model="settings.filterMode" title="选择接管名单模式">
              <option value="blacklist">黑名单 - 排除以下匹配项</option>
              <option value="whitelist">白名单 - 仅接管以下匹配项</option>
            </select>
          </div>
          <div class="flex-container">
            <small>每行一条CSS选择器</small>
          </div>
          <div class="flex-container">
            <textarea
              v-model="activeSelectorText"
              class="k3rn-selector-textarea"
              rows="5"
              placeholder="#my_select_id&#10;.custom-select&#10;#extensions_settings2 select"
            ></textarea>
          </div>
          <div v-if="invalidSelectors.length" class="flex-container">
            <div class="info-block warning k3rn-selector-errors">
              <i class="fa-solid fa-triangle-exclamation"></i>
              <div>
                <div>以下行 Selector 语法无效：</div>
                <div v-for="item in invalidSelectors" :key="item.line">
                  第 {{ item.line }} 行：<code>{{ item.selector }}</code>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.flex-container:has(.checkbox_label small) {
  margin-bottom: 0.5rem;
}

.checkbox_label {
  align-items: center;
  > div {
    display: flex;
    flex-direction: column;
  }
}

.info-block.warning {
  display: flex;
  gap: 0.5rem;
  width: 100%;
}

.k3rn-theme-toolbar {
  display: flex;
  align-items: baseline;
  gap: 5px;
  flex-wrap: wrap;

  > select {
    flex: 1 1 140px;
    min-width: 120px;
  }
}

textarea.is-readonly {
  opacity: 0.8;
  background: rgba(0, 0, 0, 0.15);
  cursor: not-allowed;
}

.k3rn-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.k3rn-section-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.k3rn-selector-textarea {
  font-family: 'Consolas', Courier, monospace;
  resize: vertical;
}

.k3rn-selector-errors {
  align-items: flex-start;
  word-break: break-all;
}

.k3rn-color-grid {
  display: grid;
  margin-top: 0.5rem;
  width: max(80%, 400px);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  font-size: 0.8em;
  font-family: 'Consolas', Courier, monospace;
  > div:nth-child(even) {
    width: 100%;
  }
  > div:nth-child(2) {
    background-color: var(--SmartThemeBodyColor);
  }
  > div:nth-child(4) {
    background-color: var(--SmartThemeEmColor);
  }
  > div:nth-child(6) {
    background-color: var(--SmartThemeUnderlineColor);
  }
  > div:nth-child(8) {
    background-color: var(--SmartThemeQuoteColor);
  }
  > div:nth-child(10) {
    background-color: var(--SmartThemeBlurTintColor);
  }
  > div:nth-child(12) {
    background-color: var(--SmartThemeChatTintColor);
  }
  > div:nth-child(14) {
    background-color: var(--SmartThemeUserMesBlurTintColor);
  }
  > div:nth-child(16) {
    background-color: var(--SmartThemeBotMesBlurTintColor);
  }
  > div:nth-child(18) {
    background-color: var(--SmartThemeShadowColor);
  }
  > div:nth-child(20) {
    background-color: var(--SmartThemeBorderColor);
  }
}
</style>
