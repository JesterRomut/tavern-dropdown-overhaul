<script setup lang="ts">
import {
  CharacterTargets,
  getCharacterTargets,
  pickLocalFile,
  SyncMapping,
  SyncTargetType,
  TargetOption,
  useSyncerStore,
} from './store';

type CharOption = {
  id: string;
  name: string;
};

const store = useSyncerStore();

const characters = ref<CharOption[]>([]);
const targetCache = ref<Record<string, CharacterTargets>>({});
const newCharId = ref('');
const copySourceCharId = ref('');
const copyTargetCharId = ref('');
const syncing = ref(false);

const charNameMap = computed(() => Object.fromEntries(characters.value.map(c => [c.id, c.name])));
const availableCharacters = computed(() => characters.value.filter(c => !store.charIds.includes(c.id)));

function copyableCharacters(excludeCharId: string): CharOption[] {
  return characters.value.filter(c => c.id !== excludeCharId);
}

function mappingsByChar(charId: string): SyncMapping[] {
  return store.mappings.filter(m => m.charId === charId);
}

function targetOptions(charId: string, type: SyncTargetType): TargetOption[] {
  const cached = targetCache.value[charId];
  if (!cached) return [];
  return type === 'script' ? cached.scripts : cached.regexes;
}

function isMappingValid(item: SyncMapping): boolean {
  if (!charNameMap.value[item.charId]) return false;
  if (!item.targetId) return false;
  const opts = targetOptions(item.charId, item.targetType);
  if (!opts.some(o => o.id === item.targetId)) return false;
  if (!item.fileName || !store.handleIds.has(item.id)) return false;
  return true;
}

async function loadCharacterTargets(charId: string) {
  if (!charNameMap.value[charId]) return;
  try {
    targetCache.value[charId] = await getCharacterTargets(charId);
  } catch {
    delete targetCache.value[charId];
  }
}

async function refreshAll() {
  const ids = getCharacterIds();
  const names = getCharacterNames();
  characters.value = ids.map((id, idx) => ({ id, name: names[idx] ?? id }));
  await store.refreshHandleIds();
  await Promise.all(store.charIds.map(loadCharacterTargets));
}

onMounted(() => {
  void refreshAll();
});

async function handleAddCharacter() {
  if (!newCharId.value) return;
  const charId = newCharId.value;
  newCharId.value = '';
  store.addCharacter(charId);
  await loadCharacterTargets(charId);
}

function startCopy(charId: string) {
  copySourceCharId.value = charId;
  copyTargetCharId.value = '';
}

function cancelCopy() {
  copySourceCharId.value = '';
  copyTargetCharId.value = '';
}

async function confirmCopy() {
  if (!copySourceCharId.value || !copyTargetCharId.value) return;
  const src = copySourceCharId.value;
  const dst = copyTargetCharId.value;
  cancelCopy();
  await store.copyCharacterMappings(src, dst);
  await loadCharacterTargets(dst);
  toastr.success(`已复制映射至 ${charNameMap.value[dst] ?? dst}`);
}

function onTypeChange(item: SyncMapping) {
  item.targetId = '';
  item.targetName = '';
}

function onTargetChange(item: SyncMapping) {
  const opt = targetOptions(item.charId, item.targetType).find(o => o.id === item.targetId);
  item.targetName = opt?.name ?? '';
}

async function handleBindFile(id: string) {
  try {
    const handle = await pickLocalFile();
    if (!handle) return;
    await store.bindFile(id, handle);
  } catch (err) {
    toastr.error((err as Error).message);
  }
}

async function runSync(ids?: string[]) {
  if (syncing.value) return;
  syncing.value = true;
  try {
    const { success, failed } = await store.syncMappings(ids);
    if (success > 0) {
      toastr.success(`同步成功 ${success} 项`);
    }
    if (failed.length > 0) {
      toastr.error(failed.join('\n'), '部分同步失败');
    }
  } finally {
    syncing.value = false;
  }
}

function handleSyncOne(id: string) {
  void runSync([id]);
}

function handleSyncAll() {
  void runSync();
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString();
}
</script>
<template>
  <div class="flex-container flexFlowColumn flexGap10 padding10 wide100p">
    <div class="flex-container justifySpaceBetween alignItemsCenter flexGap10">
      <h3 class="margin0">角色卡脚本同步器</h3>
      <div class="flex-container flexGap5">
        <div
          class="menu_button menu_button_icon interactable"
          :class="{ disabled: syncing || store.mappings.length === 0 }"
          @click="handleSyncAll"
        >
          <i class="fa-solid fa-rotate" :class="{ 'fa-spin': syncing }"></i>
          <span>一键全部同步 ({{ store.mappings.length }})</span>
        </div>
        <div class="menu_button menu_button_icon interactable" @click="refreshAll">
          <i class="fa-solid fa-arrows-rotate"></i>
          <span>刷新</span>
        </div>
      </div>
    </div>

    <div v-for="charId in store.charIds" :key="charId" class="flex-container flexFlowColumn flexGap5 padding10">
      <div
        class="flex-container justifySpaceBetween alignItemsCenter flexGap5 standoutHeader padding5"
        :class="{ chrSyncerNotValid: !charNameMap[charId] }"
      >
        <strong>{{ charNameMap[charId] ? `${charNameMap[charId]} (${charId})` : `${charId} (角色卡不存在)` }}</strong>

        <div class="flex-container flexGap5 alignItemsCenter">
          <template v-if="copySourceCharId === charId">
            <select v-model="copyTargetCharId" class="text_pole" @change="confirmCopy">
              <option value="" disabled>复制到角色卡...</option>
              <option v-for="c in copyableCharacters(charId)" :key="c.id" :value="c.id">
                {{ c.name }} ({{ c.id }})
              </option>
            </select>
            <div class="menu_button menu_button_icon interactable" @click="cancelCopy">
              <i class="fa-solid fa-xmark"></i>
            </div>
          </template>

          <div class="menu_button menu_button_icon interactable" title="添加映射" @click="store.addMapping(charId)">
            <i class="fa-solid fa-plus"></i>
          </div>
          <div
            class="menu_button menu_button_icon interactable"
            title="复制映射到其他角色卡"
            @click="startCopy(charId)"
          >
            <i class="fa-solid fa-copy"></i>
            <span>复制</span>
          </div>
          <div
            class="menu_button menu_button_icon interactable"
            title="移除此角色卡"
            @click="store.removeCharacter(charId)"
          >
            <i class="fa-solid fa-trash"></i>
          </div>
        </div>
      </div>

      <div
        v-for="item in mappingsByChar(charId)"
        :key="item.id"
        class="flex-container flexGap5 alignItemsCenter padding5"
        :class="{ chrSyncerNotValid: !isMappingValid(item) }"
      >
        <select v-model="item.targetType" class="text_pole" @change="onTypeChange(item)">
          <option value="script">脚本</option>
          <option value="regex">正则</option>
        </select>

        <select v-model="item.targetId" class="text_pole flex1" @change="onTargetChange(item)">
          <option value="" disabled>
            {{ item.targetName ? `${item.targetName} (未匹配)` : '选择条目...' }}
          </option>
          <option v-for="opt in targetOptions(charId, item.targetType)" :key="opt.id" :value="opt.id">
            {{ opt.folderName ? `[${opt.folderName}] ${opt.name}` : opt.name }}
          </option>
        </select>

        <div
          class="menu_button menu_button_icon interactable"
          :title="item.lastSyncAt ? `上次同步: ${formatTime(item.lastSyncAt)}` : '选择本地文件'"
          @click="handleBindFile(item.id)"
        >
          <i class="fa-solid fa-file-code"></i>
          <span>{{ item.fileName || '选择文件' }}</span>
        </div>

        <div
          class="menu_button menu_button_icon interactable"
          title="同步此项"
          :class="{ disabled: syncing || !isMappingValid(item) }"
          @click="handleSyncOne(item.id)"
        >
          <i class="fa-solid fa-rotate"></i>
        </div>

        <div class="menu_button menu_button_icon interactable" title="删除映射" @click="store.removeMapping(item.id)">
          <i class="fa-solid fa-trash"></i>
        </div>
      </div>
    </div>

    <select v-model="newCharId" class="text_pole wide100p" @change="handleAddCharacter">
      <option value="" disabled>添加角色卡...</option>
      <option v-for="c in availableCharacters" :key="c.id" :value="c.id">{{ c.name }} ({{ c.id }})</option>
    </select>
  </div>
</template>
<style>
.chrSyncerNotValid {
  opacity: 0.5;
  filter: grayscale(0.5);
}
</style>
