export const SyncTargetTypeSchema = z.enum(['script', 'regex']);
export type SyncTargetType = z.infer<typeof SyncTargetTypeSchema>;

export const SyncMappingSchema = z.object({
  id: z.string(),
  charId: z.string(),
  targetType: SyncTargetTypeSchema,
  targetId: z.string(),
  targetName: z.string(),
  fileName: z.string(),
  lastSyncAt: z.number().nullable().default(null),
});
export type SyncMapping = z.infer<typeof SyncMappingSchema>;

const StoreDataSchema = z
  .object({
    charIds: z.array(z.string()).default([]),
    mappings: z.array(SyncMappingSchema).default([]),
  })
  .prefault({});

export type TargetOption = {
  id: string;
  name: string;
  folderName?: string;
};

export type CharacterTargets = {
  scripts: TargetOption[];
  regexes: TargetOption[];
};

function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const DB_NAME = 'tavern_char_script_syncer';
const STORE_NAME = 'handles';

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function runHandleTx<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openHandleDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const request = action(tx.objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

export async function pickLocalFile(): Promise<FileSystemFileHandle | null> {
  const picker = (window as Window & { showOpenFilePicker?: (opts?: unknown) => Promise<FileSystemFileHandle[]> })
    .showOpenFilePicker;
  if (!picker) {
    throw new Error('当前浏览器不支持 File System Access API');
  }
  try {
    const [handle] = await picker({
      multiple: false,
      types: [
        {
          description: 'JS / HTML 文件',
          accept: {
            'text/javascript': ['.js'],
            'text/html': ['.html'],
          },
        },
      ],
    });
    return handle ?? null;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

async function readHandleText(id: string): Promise<string> {
  const handle = await runHandleTx<FileSystemFileHandle | undefined>('readonly', store => store.get(id));
  if (!handle) {
    throw new Error('未找到本地文件句柄，请重新选择文件');
  }
  const permHandle = handle as FileSystemFileHandle & {
    queryPermission: (desc: { mode: 'read' }) => Promise<PermissionState>;
    requestPermission: (desc: { mode: 'read' }) => Promise<PermissionState>;
  };
  let permission = await permHandle.queryPermission({ mode: 'read' });
  if (permission !== 'granted') {
    permission = await permHandle.requestPermission({ mode: 'read' });
  }
  if (permission !== 'granted') {
    throw new Error(`未获得文件 ${handle.name} 的读取权限`);
  }
  const file = await handle.getFile();
  return file.text();
}

function collectScripts(trees: ScriptTree[] = []): Script[] {
  const list: Script[] = [];
  for (const node of trees) {
    if (node.type === 'script') {
      list.push(node);
    } else if (node.type === 'folder') {
      list.push(...node.scripts);
    }
  }
  return list;
}

export async function getCharacterTargets(charId: string): Promise<CharacterTargets> {
  const char = await getCharacter(charId);
  const scripts: TargetOption[] = [];
  for (const node of char.extensions?.tavern_helper?.scripts ?? []) {
    if (node.type === 'script') {
      scripts.push({ id: node.id, name: node.name });
    } else if (node.type === 'folder') {
      for (const sub of node.scripts) {
        scripts.push({ id: sub.id, name: sub.name, folderName: node.name });
      }
    }
  }
  const regexes: TargetOption[] = (char.extensions?.regex_scripts ?? []).map(item => ({
    id: item.id,
    name: item.script_name,
  }));
  return { scripts, regexes };
}

export const useSyncerStore = defineStore('char-script-syncer', () => {
  const parsed = StoreDataSchema.parse(getVariables({ type: 'script' }));
  const mergedCharIds = Array.from(new Set([...parsed.charIds, ...parsed.mappings.map(m => m.charId)]));
  const state = ref({ charIds: mergedCharIds, mappings: parsed.mappings });
  const handleIds = ref<Set<string>>(new Set());

  watchEffect(() => {
    replaceVariables(klona(state.value), { type: 'script' });
  });

  async function refreshHandleIds(): Promise<void> {
    const keys = await runHandleTx<IDBValidKey[]>('readonly', store => store.getAllKeys());
    handleIds.value = new Set(keys.map(String));
  }

  function addCharacter(charId: string): void {
    if (charId && !state.value.charIds.includes(charId)) {
      state.value.charIds.push(charId);
    }
  }

  async function removeCharacter(charId: string): Promise<void> {
    const toRemove = state.value.mappings.filter(m => m.charId === charId);
    state.value.charIds = state.value.charIds.filter(id => id !== charId);
    state.value.mappings = state.value.mappings.filter(m => m.charId !== charId);
    for (const item of toRemove) {
      await runHandleTx('readwrite', store => store.delete(item.id));
      handleIds.value.delete(item.id);
    }
  }

  function addMapping(charId: string): SyncMapping {
    addCharacter(charId);
    const item: SyncMapping = {
      id: createId(),
      charId,
      targetType: 'script',
      targetId: '',
      targetName: '',
      fileName: '',
      lastSyncAt: null,
    };
    state.value.mappings.push(item);
    return item;
  }

  async function copyCharacterMappings(sourceCharId: string, targetCharId: string): Promise<void> {
    addCharacter(targetCharId);
    const sourceItems = state.value.mappings.filter(m => m.charId === sourceCharId);
    const targets = await getCharacterTargets(targetCharId);

    for (const src of sourceItems) {
      const pool = src.targetType === 'script' ? targets.scripts : targets.regexes;
      const matched = pool.find(t => t.id === src.targetId) ?? pool.find(t => t.name === src.targetName);
      const newId = createId();
      const handle = await runHandleTx<FileSystemFileHandle | undefined>('readonly', store => store.get(src.id));
      if (handle) {
        await runHandleTx('readwrite', store => store.put(handle, newId));
        handleIds.value.add(newId);
      }
      state.value.mappings.push({
        id: newId,
        charId: targetCharId,
        targetType: src.targetType,
        targetId: matched?.id ?? '',
        targetName: matched?.name ?? src.targetName,
        fileName: src.fileName,
        lastSyncAt: null,
      });
    }
  }

  async function bindFile(id: string, handle: FileSystemFileHandle): Promise<void> {
    const item = state.value.mappings.find(m => m.id === id);
    if (!item) return;
    await runHandleTx('readwrite', store => store.put(handle, id));
    handleIds.value.add(id);
    item.fileName = handle.name;
  }

  async function removeMapping(id: string): Promise<void> {
    state.value.mappings = state.value.mappings.filter(m => m.id !== id);
    await runHandleTx('readwrite', store => store.delete(id));
    handleIds.value.delete(id);
  }

  async function syncMappings(targetIds?: string[]): Promise<{ success: number; failed: string[] }> {
    const targets = targetIds ? state.value.mappings.filter(m => targetIds.includes(m.id)) : state.value.mappings;

    const grouped = _.groupBy(targets, 'charId');
    let success = 0;
    const failed: string[] = [];

    for (const [charId, items] of Object.entries(grouped)) {
      const prepared: Array<{ item: SyncMapping; content: string }> = [];
      for (const item of items) {
        if (!item.targetId) {
          failed.push(`${charId}: 存在未选择目标条目的映射`);
          continue;
        }
        try {
          const content = await readHandleText(item.id);
          prepared.push({ item, content });
        } catch (err) {
          failed.push(`${item.targetName || item.fileName || item.id}: ${(err as Error).message}`);
        }
      }
      if (prepared.length === 0) continue;

      try {
        await updateCharacterWith(charId, char => {
          const scripts = collectScripts(char.extensions?.tavern_helper?.scripts ?? []);
          const regexes = char.extensions?.regex_scripts ?? [];
          for (const { item, content } of prepared) {
            if (item.targetType === 'script') {
              const found = scripts.find(s => s.id === item.targetId);
              if (!found) {
                failed.push(`${item.targetName}: 角色卡 ${charId} 中未找到该脚本`);
                continue;
              }
              found.content = content;
              item.targetName = found.name;
            } else {
              const found = regexes.find(r => r.id === item.targetId);
              if (!found) {
                failed.push(`${item.targetName}: 角色卡 ${charId} 中未找到该正则`);
                continue;
              }
              found.replace_string = content;
              item.targetName = found.script_name;
            }
            item.lastSyncAt = Date.now();
            success++;
          }
          return char;
        });
      } catch (err) {
        failed.push(`角色卡 ${charId}: ${(err as Error).message}`);
      }
    }

    return { success, failed };
  }

  return {
    charIds: computed(() => state.value.charIds),
    mappings: computed(() => state.value.mappings),
    handleIds,
    refreshHandleIds,
    addCharacter,
    removeCharacter,
    addMapping,
    copyCharacterMappings,
    bindFile,
    removeMapping,
    syncMappings,
  };
});
