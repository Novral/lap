<template>
  <div class="sidebar-panel relative overflow-hidden">
    <!-- Face Indexing Progress Overlay -->
    <div v-if="isIndexing" 
      class="absolute inset-0 z-50 bg-base-200/80 backdrop-blur-md"
    >
      <div class="mt-8 px-2 flex flex-col items-center text-base-content/50">
        <IconUpdate class="w-8 h-8 mb-2 animate-spin" />
        <span class="text-sm text-center">
          {{ indexProgress.phase === 'clustering' 
            ? $t('face_index.clustering') 
            : $t('face_index.indexing', { current: indexProgress.current.toLocaleString(), total: indexProgress.total.toLocaleString() }) 
          }}
        </span>
        <span v-if="indexProgress.phase === 'clustering' && clusterProgressText" class="text-xs text-center mt-1">
          {{ clusterProgressText }}
        </span>
        <span v-else-if="indexProgress.faces_found > 0" class="text-xs text-center mt-1">
          {{ $t('face_index.faces_found', { count: indexProgress.faces_found.toLocaleString() }) }}
        </span>
        <button class="btn btn-primary btn-sm mt-4" @click="clickCancelIndex">
          <IconClose class="w-4 h-4" />
          {{ $t('face_index.cancel') }}
        </button>
      </div>
    </div>

    <!-- Incomplete Indexing Warning Banner -->
    <div v-if="allPersons.length > 0 && incompleteCount > 0 && !isIndexing" class="flex-none px-2 py-2">
        <div class="p-3 rounded-box flex flex-row items-center gap-2">
          <IconUpdate class="w-5 h-5 shrink-0" />
          <span class="text-xs flex-1">
            {{ $t('face_index.incomplete', { count: incompleteCount.toLocaleString() }) }}
          </span>
          <button class="btn btn-xs btn-primary" @click="clickIndexFaces">
            {{ $t('face_index.resume') }}
          </button>
        </div>
    </div>

    <PanelHeader :title="titlebar" :count="allPersonCount">
      <template #actions>
        <SortMenuButton v-model="config.settings.personSort" kind="category" />
        <ContextMenu :menuItems="personPanelMenuItems" :iconMenu="IconMore" :smallIcon="true" />
      </template>
    </PanelHeader>

    <div class="mx-1 mb-2 px-1 shrink-0">
      <SearchInput v-model="personSearch" :placeholder="$t('menu.person.search')" :disabled="personSearchDisabled" />
    </div>

    <!-- Gender filter: 全部 / 女生 / 男生 / 其他 -->
    <div class="mx-1 mb-2 flex flex-col gap-1 px-1 shrink-0">
      <div class="flex items-center gap-1">
        <button
          v-for="option in genderFilterOptions"
          :key="option.value"
          type="button"
          :class="[
            'flex-1 h-6 rounded-box text-xs transition-colors',
            personGenderFilter === option.value
              ? 'bg-primary/15 text-primary font-semibold'
              : 'text-base-content/50 hover:text-base-content/80 hover:bg-base-100/40',
          ]"
          @click="setGenderFilter(option.value)"
        >{{ $t(option.labelKey) }}</button>
        <button v-if="genderGroupsEnabled" type="button" class="h-6 px-2 rounded-box text-xs text-base-content/50 hover:bg-base-100/40" :title="$t('person.group.create_from_gender')" :disabled="personGenderFilter === null" @click="createGroupFromGenderFilter">+</button>
      </div>
      <div class="flex min-w-0 items-center gap-1">
        <div class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <button
            type="button"
            class="h-6 shrink-0 px-2 rounded-box text-xs whitespace-nowrap transition-colors"
            :class="personGroupFilter === 0 ? 'bg-primary/15 text-primary font-semibold' : 'text-base-content/50 hover:bg-base-100/40'"
            @click="setGroupFilter(personGroupFilter === 0 ? null : 0)"
          >{{ $t('person.group.ungrouped') }} <span class="opacity-60">{{ allPersons.filter(person => !person.group_id).length }}</span></button>
          <button
            v-for="group in visiblePersonGroups"
            :key="group.id"
            type="button"
            class="h-6 shrink-0 px-2 rounded-box text-xs whitespace-nowrap transition-colors"
            :class="personGroupFilter === group.id ? 'bg-primary/15 text-primary font-semibold' : 'text-base-content/50 hover:bg-base-100/40'"
            @click="setGroupFilter(personGroupFilter === group.id ? null : group.id)"
          >{{ groupLabel(group) }} <span class="opacity-60">{{ group.count }}</span></button>
        </div>
        <button type="button" class="h-6 shrink-0 px-2 rounded-box text-xs whitespace-nowrap text-base-content/50 hover:bg-base-100/40" @click="startCreateGroup">
          {{ $t('person.group.add') }}
        </button>
      </div>
    </div>

    <!-- Person List -->
    <div
      v-if="allPersons.length > 0"
      ref="personListRef"
      class="grow overflow-x-hidden overflow-y-auto"
      @scroll="handlePersonListScroll"
    >
      <ul>
        <li v-for="person in sortedPersons" :key="person.id" :id="'person-' + person.id">
          <div
            :class="[
              // person rows are taller than the generic ones: the faces need room to be recognisable
              'sidebar-item sidebar-item-person gap-2.5 group',
              selectedPerson && selectedPerson.id === person.id && !isRenamingPerson ? 'sidebar-item-selected' : 'sidebar-item-hover',
            ]"
            @click="selectPerson(person)"
            @contextmenu.prevent.stop="(e: MouseEvent) => handlePersonContextMenu(person, e)"
          >
            <!-- Face thumbnail -->
            <div class="w-12.5 h-12.5 rounded-full overflow-hidden bg-base-300/70 ring-1 ring-base-content/5 shrink-0 flex items-center justify-center">
              <img 
                v-if="person.thumbnail" 
                :src="'data:image/jpeg;base64,' + person.thumbnail" 
                class="w-full h-full object-cover"
              />
              <IconPerson v-else class="w-7 h-7 text-base-content/30" />
            </div>
            
            <!-- Name input or display -->
            <input v-if="selectedPerson && selectedPerson.id === person.id && isRenamingPerson"
              ref="personInputRef"
              type="text"
              maxlength="255"
              class="input px-1 flex-1 focus:border text-base"
              v-model="person.name"
              @keydown.enter="handleRenamePerson"
              @keydown.esc="cancelRenamePerson"
              @blur="handleRenamePerson"
            />
            <template v-else>
              <span class="sidebar-item-label" @dblclick.stop="startRenamePerson(person)">
                {{ getPersonDisplayName(person) }}
              </span>
              <span v-if="person.group_name && (genderGroupsEnabled || !isGenderSeededGroup(person.group_id))" class="text-[10px] text-base-content/40 shrink-0">{{ person.group_name }}</span>
              <div class="ml-auto flex flex-row items-center text-base-content/30">
                <IconPin
                  v-if="person.pin_order > 0"
                  class="w-3.5 h-3.5 shrink-0 mr-1 text-primary/70"
                  :title="$t('menu.person.pin')"
                />
                <IconLock
                  v-if="person.locked_faces"
                  class="w-3.5 h-3.5 shrink-0 mr-1"
                  :class="isPersonFullyLocked(person) ? '' : 'opacity-40'"
                  :title="isPersonFullyLocked(person) ? $t('person.lock.tip') : $t('person.lock.partial_tip')"
                />
                <span v-if="person.count" class="sidebar-item-count shrink-0">
                  {{ person.count.toLocaleString() }}
                </span>
                <div :class="[
                    selectedPerson?.id === person.id ? '' : 'hidden group-hover:flex'
                  ]"
                >
                  <ContextMenu
                    :ref="(el: any) => { if (el) personContextMenus[person.id] = el }"
                    :iconMenu="IconMore"
                    :menuItems="() => getMoreMenuItems(person)"
                    :smallIcon="true"
                  />
                </div>
              </div>
            </template>
          </div>
        </li>
      </ul>
    </div>

    <div v-else-if="isLoadingPersons" class="sidebar-empty text-sm">
      <span class="text-center">{{ $t('tooltip.loading') }}</span>
    </div>

    <div v-else-if="personSearch || personGenderFilter !== null" class="sidebar-empty text-sm">
      <span class="text-center">{{ $t('tooltip.not_found.person') }}</span>
    </div>

    <!-- No Persons Found Message -->
    <div v-else-if="!isIndexing && incompleteCount > 0" class="sidebar-empty">
      <span class="text-sm text-center">{{ $t('face_index.incomplete', { count: incompleteCount.toLocaleString() }) }}</span>
      <button class="btn btn-primary btn-sm mt-4 rounded-box" @click="clickIndexFaces">
        <IconUpdate class="w-4 h-4" />
        {{ $t('face_index.resume') }}
      </button>
    </div>

    <div v-else-if="!isIndexing" class="sidebar-empty text-sm">
      <span class="text-center">{{ $t('tooltip.not_found.person') }}</span>
    </div>

  </div>

  <!-- Delete person confirmation -->
  <MessageBox
    v-if="showDeletePersonMsgbox"
    :title="$t('msgbox.delete_person.title')"
    :message="`${$t('msgbox.delete_person.content', { person: getPersonDisplayName(selectedPerson) })}`"
    :OkText="$t('msgbox.delete_person.ok')"
    :cancelText="$t('msgbox.cancel')"
    :warningOk="true"
    @ok="clickDeletePerson"
    @cancel="showDeletePersonMsgbox = false"
  />

  <!-- Reset faces confirmation -->
  <MessageBox
    v-if="showResetFacesMsgbox"
    :title="$t('msgbox.reset_faces.title')"
    :message="$t('msgbox.reset_faces.content')"
    :OkText="$t('msgbox.reset_faces.ok')"
    :cancelText="$t('msgbox.cancel')"
    :warningOk="true"
    @ok="onResetFacesConfirm"
    @cancel="showResetFacesMsgbox = false"
  />

  <!-- Re-cluster confirmation -->
  <MessageBox
    v-if="showReclusterMsgbox"
    :title="$t('msgbox.recluster.title')"
    :message="$t('msgbox.recluster.content')"
    :OkText="$t('msgbox.recluster.ok')"
    :cancelText="$t('msgbox.cancel')"
    :warningOk="true"
    @ok="onReclusterConfirm"
    @cancel="showReclusterMsgbox = false"
  />

  <MessageBox
    v-if="showCreateGroupDialog"
    :title="$t('person.group.create_title')"
    :message="$t('person.group.create_hint')"
    :show-input="true"
    :input-placeholder="$t('person.group.name_placeholder')"
    :OkText="$t('person.group.create')"
    :cancelText="$t('msgbox.cancel')"
    @ok="createGroupFromInput"
    @cancel="showCreateGroupDialog = false"
  />

  <!-- Merge person: pick the target person to merge the selected one into -->
  <MergePersonDialog
    v-if="showMergePersonDialog && selectedPerson"
    :initial-person-id="selectedPerson.id"
    @applied="onMergePersonApplied"
    @cancel="showMergePersonDialog = false"
  />
</template>

<script setup lang="ts">
import SearchInput from '@/components/SearchInput.vue';
import PanelHeader from '@/components/PanelHeader.vue';
import { ref, onMounted, onUnmounted, computed, nextTick, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { config, libConfig } from '@/common/config';
import { getPersonsPage, renamePerson, deletePerson, indexFaces, cancelFaceIndex, isFaceIndexing, listenFaceIndexProgress, listenFaceIndexFinished, listenClusterProgress, resetFaces, getFaceStats, mergePersons, setPersonLocked, setPersonPinned, setPersonGender, reclusterFaces, getPersonGroups, createPersonGroup, deletePersonGroup, assignPersonGroup } from '@/common/api';
import { useLibraryChangeRefresh } from '@/composables/useLibraryChangeRefresh';
import { SIDEBAR, PERSON_PAGE_SIZE } from '@/common/constants';
import {

  IconPerson, 
  IconMore, 
  IconRename, 
  IconRemove,
  IconRestore,
  IconUpdate,
  IconClose,
  IconMerge,
  IconTrash,
  IconLock,
  IconUnlock,
  IconGroup,
  IconPin,
  IconUnPin,
} from '@/common/icons';

import ContextMenu from '@/components/ContextMenu.vue';
import MessageBox from '@/components/MessageBox.vue';
import MergePersonDialog from '@/components/MergePersonDialog.vue';
import SortMenuButton from '@/components/SortMenuButton.vue';
import { PERSONS_CHANGED, notifyPersonContentChanged } from '@/common/personEvents';
import {
  autoPersonNameIndex,
  canonicalPersonName,
  personDisplayName,
} from '@/common/displayNames';

const props = defineProps({
  titlebar: {
    type: String,
    required: true
  }
});

const emit = defineEmits(['editDataChanged']);

/// i18n
const { locale, messages } = useI18n();
const localeMsg = computed(() => messages.value[locale.value] as any);

// persons
const allPersons = ref<any[]>([]);
const selectedPerson = ref<any>(null);
const isRenamingPerson = ref(false);
const originalPersonName = ref('');
const personInputRef = ref<HTMLInputElement[]>([]);
const isIndexing = ref(false);
const indexProgress = ref({
  current: 0,
  total: 0,
  faces_found: 0,
  phase: 'indexing'
});
const clusterProgress = ref({
  phase: '',
  current: 0,
  total: 0
});
const incompleteCount = ref(0);
const personContextMenus = ref<Record<number, any>>({});
const personListRef = ref<HTMLElement | null>(null);
const isUpdatingPersonPin = ref(false);
const isLoadingPersons = ref(true);
const isLoadingMorePersons = ref(false);
const hasMorePersons = ref(false);
const allPersonCount = ref(0);
const personSearch = ref('');
const isPersonSearchFocused = ref(false);
// Gender filter: null = 全部, 1 = 女生, 2 = 男生, 0 = 其他（不区分男女、未标记）
const personGenderFilter = ref<number | null>(null);
const personGroupFilter = ref<number | null>(null);
const personGroups = ref<any[]>([]);
const genderGroupsEnabled = computed(() => config.settings.face?.genderGroupsEnabled === true);
const visiblePersonGroups = computed(() => genderGroupsEnabled.value
  ? personGroups.value
  : personGroups.value.filter(group => group.gender_seed === null || group.gender_seed === undefined));
const genderFilterOptions = [
  { value: null, labelKey: 'menu.person.gender_all' },
  { value: 1, labelKey: 'menu.person.gender_female' },
  { value: 2, labelKey: 'menu.person.gender_male' },
  { value: 0, labelKey: 'menu.person.gender_other' },
];
function setGenderFilter(value: number | null) {
  personGenderFilter.value = value;
}
function setGroupFilter(value: number | null) {
  personGroupFilter.value = value;
}

function groupLabel(group: any) {
  const key = `person.group.defaults.${String(group.name).toLowerCase()}`;
  return t(key) === key ? group.name : t(key);
}

// Disable search only for a truly empty library; never lock it on a zero-match
// search (allPersonCount now reflects the query), so the user can always clear it.
const personSearchDisabled = computed(
  () => !isLoadingPersons.value && allPersonCount.value === 0 && !personSearch.value,
);

let personLoadRequest = 0;
let personSearchTimer: ReturnType<typeof setTimeout> | null = null;
let isPersonMounted = true;

function handlePersonContextMenu(person: any, event: MouseEvent) {
  selectPerson(person);
  personContextMenus.value[person.id]?.open?.(event.clientX, event.clientY);
}

// Event listener unsubscribe functions
let unlistenProgress: (() => void) | null = null;
let unlistenFinished: (() => void) | null = null;
let unlistenCluster: (() => void) | null = null;

const sortedPersons = computed(() => allPersons.value);

// Computed property to format cluster progress text using i18n
const { t } = useI18n();
// Auto-generated names ("Person 3") are stored untranslated and shown in the current
// language, so libraries filled before this existed read correctly too.
const getPersonDisplayName = (person: any) => personDisplayName(person, t);

/// A person counts as locked once every face of it is; partly locked persons still need
/// the lock action to protect the rest.
const isPersonFullyLocked = (person: any) =>
  !!person && person.face_count > 0 && person.locked_faces >= person.face_count;
const clusterProgressText = computed(() => {
  const { phase, current, total } = clusterProgress.value;
  switch (phase) {
    case 'graph':
      return t('face_index.cluster_graph', { percent: current });
    case 'iterate':
      return t('face_index.cluster_iterate', { current, total });
    case 'converged':
      return t('face_index.cluster_converged', { current });
    case 'assign':
      return t('face_index.cluster_assign', { current, total });
    case 'thumbnail':
      return t('face_index.cluster_thumbnail');
    default:
      return '';
  }
});

const personPanelMenuItems = computed(() => [
  {
    label: localeMsg.value.menu.person.index_faces,
    icon: IconUpdate,
    action: () => clickIndexFaces(),
    disabled: isIndexing.value,
  },
  { label: "-", action: null },
  {
    label: localeMsg.value.menu.person.recluster,
    icon: IconGroup,
    action: () => { showReclusterMsgbox.value = true; },
    disabled: isIndexing.value,
  },
  { label: "-", action: null },
  {
    label: localeMsg.value.menu.person.reset_index,
    icon: IconRestore,
    action: () => clickResetFaces(),
    disabled: isIndexing.value,
  },
]);

// message boxes
const showDeletePersonMsgbox = ref(false);
const showResetFacesMsgbox = ref(false);
const showMergePersonDialog = ref(false);
const showReclusterMsgbox = ref(false);
const showCreateGroupDialog = ref(false);
let pendingGroupGender: number | null = null;
let pendingGroupFilteredPeople = false;

// more menuitems
const getMoreMenuItems = (person: any) => {
  selectPerson(person);
  return [
    {
      label: t(person.pin_order > 0 ? 'menu.person.unpin' : 'menu.person.pin'),
      icon: person.pin_order > 0 ? IconUnPin : IconPin,
      action: () => { void clickTogglePersonPin(person); },
      disabled: isUpdatingPersonPin.value,
    },
    { label: "-", action: null },
    {
      label: localeMsg.value.menu?.person?.rename || 'Rename',
      icon: IconRename,
      action: () => startRenamePerson(selectedPerson.value),
    },
    { label: "-", action: null },
    {
      label: localeMsg.value.menu?.person?.merge || 'Merge into…',
      icon: IconMerge,
      action: () => { if (selectedPerson.value) showMergePersonDialog.value = true; },
    },
    ...(genderGroupsEnabled.value ? [
      { label: '-', action: null },
      {
      label: localeMsg.value.person?.gender?.menu_label || 'Gender',
      icon: IconPerson,
      children: [
        {
          label: localeMsg.value.person?.gender?.set_female || 'Mark as female',
          selected: selectedPerson.value?.gender === 1,
          action: () => { void clickSetPersonGender(1); },
        },
        {
          label: localeMsg.value.person?.gender?.set_male || 'Mark as male',
          selected: selectedPerson.value?.gender === 2,
          action: () => { void clickSetPersonGender(2); },
        },
        {
          label: localeMsg.value.person?.gender?.set_other || 'Mark as other',
          selected: selectedPerson.value?.gender === 0,
          action: () => { void clickSetPersonGender(0); },
        },
      ],
      },
      { label: '-', action: null },
    ] : []),
    {
      label: localeMsg.value.person?.group?.assign || 'Group',
      icon: IconGroup,
      children: [
        {
          label: localeMsg.value.person?.group?.ungrouped || 'Ungrouped',
          selected: !selectedPerson.value?.group_id,
          action: () => void assignSelectedPersonGroup(null),
        },
        ...visiblePersonGroups.value.map(group => ({
          label: group.name,
          selected: selectedPerson.value?.group_id === group.id,
          action: () => void assignSelectedPersonGroup(group.id),
        })),
        { label: '-', action: null },
        { label: localeMsg.value.person?.group?.create || 'Create group', action: () => startCreateGroup() },
        ...(selectedPerson.value?.group_id && visiblePersonGroups.value.find(group => group.id === selectedPerson.value.group_id && !group.is_default)
          ? [{ label: localeMsg.value.person?.group?.delete || 'Delete group', action: () => void deleteSelectedPersonGroup() }]
          : []),
      ],
    },
    { label: "-", action: null },
    {
      label: isPersonFullyLocked(selectedPerson.value)
        ? localeMsg.value.menu?.person?.unlock || 'Unlock person'
        : localeMsg.value.menu?.person?.lock || 'Lock person',
      icon: isPersonFullyLocked(selectedPerson.value) ? IconUnlock : IconLock,
      action: () => { void clickTogglePersonLock(); },
    },
    { label: "-", action: null },
    {
      label: localeMsg.value.menu?.person?.delete || 'Delete',
      icon: IconTrash,
      action: () => { showDeletePersonMsgbox.value = true; },
    },
  ];
};

onMounted(async () => {
  await refreshPersonGroups();
  loadPersons();
  checkFaceStats();
  
  // Check if indexing is already running and restore progress
  const [isRunning, progress] = await isFaceIndexing();
  
  if (isRunning) {
    isIndexing.value = true;
    if (progress) {
      indexProgress.value = progress;
    }
  }
  
  // Set up event listeners for face indexing progress
  unlistenProgress = await listenFaceIndexProgress((event: any) => {
    isIndexing.value = true; // Show overlay when receiving progress events
    indexProgress.value = event.payload;
  });
  
  unlistenFinished = await listenFaceIndexFinished((event: any) => {
    isIndexing.value = false;
    indexProgress.value = { current: 0, total: 0, faces_found: 0, phase: 'indexing' };
    clusterProgress.value = { phase: '', current: 0, total: 0 };
    // Reload persons after indexing completes. Re-clustering rebuilds the person rows from
    // scratch, so the selected person may no longer exist - fall back to the first one.
    loadPersons().then(() => {
      if (!selectedPerson.value) return;
      if (allPersons.value.some(p => p.id === selectedPerson.value.id)) return;
      if (allPersons.value.length > 0) {
        selectPerson(allPersons.value[0]);
      } else {
        selectedPerson.value = null;
        if (libConfig.person) {
          libConfig.person.id = null;
        }
      }
      notifyPersonContentChanged();
    });
    checkFaceStats();
  });
  
  // Listen for detailed clustering progress
  unlistenCluster = await listenClusterProgress((event: any) => {
    clusterProgress.value = event.payload;
  });

  // Refresh the list when another view (e.g. the image viewer's "not this person"
  // action) changes which faces belong to whom.
  window.addEventListener(PERSONS_CHANGED, onPersonsChanged);
});

function onPersonsChanged() {
  void refreshPersonsAfterChange();
}

async function refreshPersonsAfterChange() {
  const currentPersonId = Number(libConfig.person?.id || 0);
  if (!currentPersonId || Number(selectedPerson.value?.id || 0) !== currentPersonId) {
    selectedPerson.value = null;
  }
  await loadPersons(true, true);
  notifyPersonContentChanged();
}

watch(() => config.settings.personSort, () => {
  loadPersons();
});

watch(personSearch, () => {
  if (personSearchTimer) clearTimeout(personSearchTimer);
  personLoadRequest++;
  allPersons.value = [];
  hasMorePersons.value = false;
  isLoadingPersons.value = true;
  isLoadingMorePersons.value = false;
  personSearchTimer = setTimeout(() => {
    personSearchTimer = null;
    void loadPersons();
  }, 200);
});

watch(personGenderFilter, () => {
  personLoadRequest++;
  allPersons.value = [];
  hasMorePersons.value = false;
  isLoadingPersons.value = true;
  isLoadingMorePersons.value = false;
  void loadPersons();
});

watch(personGroupFilter, () => {
  personLoadRequest++;
  allPersons.value = [];
  hasMorePersons.value = false;
  isLoadingPersons.value = true;
  isLoadingMorePersons.value = false;
  void loadPersons();
});

onUnmounted(() => {
  isPersonMounted = false;
  personLoadRequest++;
  if (personSearchTimer) clearTimeout(personSearchTimer);
  if (unlistenProgress) unlistenProgress();
  if (unlistenFinished) unlistenFinished();
  if (unlistenCluster) unlistenCluster();
  window.removeEventListener(PERSONS_CHANGED, onPersonsChanged);
});

async function loadPersons(reset = true, validateSelectedPerson = false) {
  if (!reset && (!hasMorePersons.value || isLoadingMorePersons.value || isLoadingPersons.value)) return;

  const requestId = reset ? ++personLoadRequest : personLoadRequest;
  const libraryId = libConfig._libraryId;
  const search = personSearch.value.trim();
  if (reset) {
    isLoadingPersons.value = true;
    allPersons.value = [];
    hasMorePersons.value = false;
  } else {
    isLoadingMorePersons.value = true;
  }

  try {
    const page = await getPersonsPage({
      sort: config.settings.personSort,
      offset: reset ? 0 : allPersons.value.length,
      limit: PERSON_PAGE_SIZE,
      search,
      gender: personGenderFilter.value,
      groupId: personGroupFilter.value,
      refreshSummary: validateSelectedPerson
        ? { selectedPersonId: libConfig.person?.id ?? null }
        : null,
    });
    if (!isPersonMounted || requestId !== personLoadRequest || libraryId !== libConfig._libraryId) return;

    if (page) {
      const selectedPersonWasFiltered = validateSelectedPerson && page.selected_person_visible === false;
      if (selectedPersonWasFiltered) {
        selectedPerson.value = null;
        if (libConfig.person) {
          libConfig.person.id = null;
          libConfig.person.name = null;
        }
      }
      allPersons.value = reset
        ? page.persons
        : [...allPersons.value, ...page.persons];
      hasMorePersons.value = page.has_more;
      // `total` is the search-filtered visible count, so the header reflects the query.
      allPersonCount.value = page.total;
      if (allPersons.value.length > 0 && !selectedPerson.value) {
        const index = allPersons.value.findIndex(p => p.id === libConfig.person?.id);
        selectPerson(allPersons.value[index >= 0 ? index : 0]);
      }
    } else if (libConfig.person) {
      libConfig.person.id = null;
    }
  } finally {
    if (requestId === personLoadRequest) {
      isLoadingPersons.value = false;
      isLoadingMorePersons.value = false;
    }
  }
}

function handlePersonListScroll(event: Event) {
  const target = event.currentTarget as HTMLElement;
  if (target.scrollTop + target.clientHeight < target.scrollHeight - 24) return;
  void loadPersons(false);
}

function selectPerson(person: any) {
  if (isRenamingPerson.value) return;
  selectedPerson.value = person;
  if (!libConfig.person) {
    libConfig.person = { id: null, name: null };
  }
  libConfig.person.id = person.id;
  libConfig.person.name = person.name;
}

function startRenamePerson(person: any) {
  if (!person || isRenamingPerson.value) return;
  selectPerson(person);
  isRenamingPerson.value = true;
  originalPersonName.value = person.name || '';
  nextTick(() => {
    const input = Array.isArray(personInputRef.value) ? personInputRef.value[0] : personInputRef.value;
    input?.focus();
    input?.select();
  });
}

async function handleRenamePerson() {
  if (!isRenamingPerson.value) return;

  // Keep an auto name in its stored form: renaming a person to what is already displayed
  // must not write the translated text into the database.
  const newName = canonicalPersonName(
    String(selectedPerson.value?.name ?? '').trim(),
    autoPersonNameIndex(originalPersonName.value),
    t,
  );

  if (newName.length === 0 || newName === originalPersonName.value) {
    isRenamingPerson.value = false;
    if (selectedPerson.value) {
      selectedPerson.value.name = originalPersonName.value;
    }
    return;
  }

  const result = await renamePerson(selectedPerson.value.id, newName);
  if (result) {
    isRenamingPerson.value = false;
    await loadPersons();
  }
}

function cancelRenamePerson() {
  if (selectedPerson.value) {
    selectedPerson.value.name = originalPersonName.value;
  }
  isRenamingPerson.value = false;
}

// The merge dialog already performed the merge; refresh and keep the target selected.
async function onMergePersonApplied(result: any) {
  showMergePersonDialog.value = false;
  const targetId = result?.target_person_id ?? null;
  const previousId = Number(libConfig.person?.id || 0);
  await loadPersons(true, true);
  // The source person is gone; select the person it was merged into.
  const target = targetId !== null ? allPersons.value.find(p => p.id === targetId) : null;
  if (!target && targetId !== null) {
    // The target may be beyond the first page or excluded by the current gender filter.
    selectPerson({ id: targetId, name: null });
    notifyPersonContentChanged();
    return;
  }
  const next = target || allPersons.value[0] || null;
  if (next) {
    selectPerson(next);
  } else {
    selectedPerson.value = null;
    if (libConfig.person) {
      libConfig.person.id = null;
    }
  }
  // When the merge target is the person already being viewed, its id does not change, so
  // the content list would keep showing the photos it had before the merge.
  if (Number(libConfig.person?.id || 0) === previousId) {
    notifyPersonContentChanged();
  }
}

async function clickSetPersonGender(gender: number) {
  if (!selectedPerson.value) return;
  const result = await setPersonGender(selectedPerson.value.id, gender);
  if (result !== null) {
    // update in place so the row reflects it immediately without a full reload
    const person = allPersons.value.find(p => p.id === selectedPerson.value!.id);
    if (person) {
      person.gender = gender;
    }
    // If the active gender filter no longer shows this person (e.g. marking a
    // female-filtered person as male), the reload drops it and clears the selection.
    await loadPersons(true, true);
  }
}

async function refreshPersonGroups() {
  const groups = await getPersonGroups();
  if (Array.isArray(groups)) personGroups.value = groups;
}

function isGenderSeededGroup(groupId: number | null | undefined) {
  return personGroups.value.some(group => group.id === groupId && group.gender_seed !== null && group.gender_seed !== undefined);
}

watch(genderGroupsEnabled, (enabled) => {
  if (enabled || !isGenderSeededGroup(personGroupFilter.value)) return;
  personGroupFilter.value = null;
  void loadPersons();
});

function startCreateGroup(genderSeed: number | null = null, filteredPeople = false) {
  pendingGroupGender = genderSeed;
  pendingGroupFilteredPeople = filteredPeople;
  showCreateGroupDialog.value = true;
}

async function createGroupFromInput(name: string) {
  const group = await createPersonGroup(name, pendingGroupGender);
  if (!group) return;
  showCreateGroupDialog.value = false;
  await refreshPersonGroups();
  if (pendingGroupFilteredPeople) {
    personGroupFilter.value = group.id;
  } else if (selectedPerson.value && pendingGroupGender === null) {
    await assignSelectedPersonGroup(group.id);
  }
  pendingGroupGender = null;
  pendingGroupFilteredPeople = false;
}

async function createGroupFromGenderFilter() {
  if (!genderGroupsEnabled.value || personGenderFilter.value === null) return;
  startCreateGroup(personGenderFilter.value, true);
}

async function assignSelectedPersonGroup(groupId: number | null) {
  if (!selectedPerson.value) return;
  const personId = selectedPerson.value.id;
  if (await assignPersonGroup(personId, groupId) === null) return;
  const group = personGroups.value.find(item => item.id === groupId);
  for (const person of allPersons.value) {
    if (person.id === personId) {
      person.group_id = groupId;
      person.group_name = group?.name || null;
    }
  }
  await refreshPersonGroups();
  await loadPersons();
}

async function deleteSelectedPersonGroup() {
  const groupId = selectedPerson.value?.group_id;
  const group = personGroups.value.find(item => item.id === groupId);
  if (!group || group.is_default) return;
  if (await deletePersonGroup(groupId) === null) return;
  personGroupFilter.value = personGroupFilter.value === groupId ? null : personGroupFilter.value;
  await refreshPersonGroups();
  await loadPersons();
}

async function clickDeletePerson() {
  if (selectedPerson.value) {
    showDeletePersonMsgbox.value = false;
    // keepFaces = false: the person's faces are removed together with it, otherwise they
    // would stay in the database as orphan faces that no view can ever show again.
    const result = await deletePerson(selectedPerson.value.id, false);
    if (result) {
      const index = allPersons.value.findIndex(p => p.id === selectedPerson.value.id);
      allPersons.value = allPersons.value.filter(p => p.id !== selectedPerson.value.id);
      allPersonCount.value = Math.max(0, allPersonCount.value - 1);
      if (index > 0) {
        selectPerson(allPersons.value[index - 1]);
      } else if (index === 0) {
        if (allPersons.value.length > 0) {
          selectPerson(allPersons.value[0]);
        } else {
          selectedPerson.value = null;
          if (libConfig.person) {
            libConfig.person.id = null;
          }
        }
      } else {
        selectedPerson.value = null;
        if (libConfig.person) {
          libConfig.person.id = null;
        }
      }
      notifyPersonContentChanged();
    }
  }
}

// The clustering threshold the settings page exposes, as the epsilon the backend wants.
function clusterEpsilon() {
  const face = config.settings.face;
  const thresholdIndex = face?.clusterThresholdIndex ?? 2; // Default: Medium (index 2)
  const thresholds = config.faceClusterThresholds ?? [0.35, 0.45, 0.55, 0.65];
  return thresholds[thresholdIndex] ?? 0.55;
}

// Called from title bar context menu
async function clickIndexFaces() {
  if (isIndexing.value) {
    return;
  }
  
  isIndexing.value = true;
  try {
    await indexFaces(clusterEpsilon());
    await loadPersons();
    await checkFaceStats();
  } catch (e) {
    console.error('indexFaces error:', e);
    isIndexing.value = false;
  }
}

async function clickTogglePersonPin(person: any) {
  if (isUpdatingPersonPin.value) return;
  isUpdatingPersonPin.value = true;
  try {
    const pinned = !(person.pin_order > 0);
    const changed = await setPersonPinned(person.id, pinned);
    if (!changed) return;

    // An unpinned person can move beyond the first page; keep its selection current.
    if (!pinned) person.pin_order = 0;
    await loadPersons();
    const refreshed = allPersons.value.find(p => p.id === person.id);
    if (selectedPerson.value?.id === person.id && refreshed) {
      selectedPerson.value = refreshed;
    }
    await nextTick();
    personListRef.value?.scrollTo({ top: 0 });
  } finally {
    isUpdatingPersonPin.value = false;
  }
}

// Lock or unlock every face of the selected person, so re-clustering keeps (or stops
// keeping) their grouping. Locked persons survive "重新聚类"; the face scan never touches
// an owner at all, locked or not.
async function clickTogglePersonLock() {
  const person = selectedPerson.value;
  if (!person) return;

  const locked = !isPersonFullyLocked(person);
  const changed = await setPersonLocked(person.id, locked);
  if (changed === null) return;

  await loadPersons();
  // the reload replaced the list objects; keep the selection pointing at the fresh one
  const refreshed = allPersons.value.find(p => p.id === person.id);
  if (refreshed) selectedPerson.value = refreshed;
}

// Re-group every unlocked face. Asked for explicitly because it can split unlocked
// persons apart again - locking them first is how the user protects them.
async function onReclusterConfirm() {
  showReclusterMsgbox.value = false;
  if (isIndexing.value) return;

  isIndexing.value = true;
  try {
    const started = await reclusterFaces(clusterEpsilon());
    // the run reports its own progress; anything else means it never started
    if (!started) isIndexing.value = false;
  } catch (e) {
    console.error('reclusterFaces error:', e);
    isIndexing.value = false;
  }
}

// Cancel face indexing
async function clickCancelIndex() {
  await cancelFaceIndex();
}

// Reset faces
async function clickResetFaces() {
  showResetFacesMsgbox.value = true;
}

async function onResetFacesConfirm() {
  showResetFacesMsgbox.value = false;
  
  // Reset selection and config
  selectedPerson.value = null;
  if (libConfig.person) {
    libConfig.person.id = null;
    libConfig.person.name = null;
  }

  await resetFaces();
  if (personSearch.value) {
    personSearch.value = '';
    await nextTick();
    if (personSearchTimer) clearTimeout(personSearchTimer);
    personSearchTimer = null;
  }
  allPersonCount.value = 0;
  await loadPersons();
  checkFaceStats();
}

async function checkFaceStats() {
  const stats = await getFaceStats();
  if (stats) {
    incompleteCount.value = stats.unprocessed;
  }
}

useLibraryChangeRefresh(() => {
  void loadPersons(true, true);
  void checkFaceStats();
});

// Only refresh the active view. Inactive panel data is refreshed on re-entry.

watch(() => [config.main.sidebarIndex, libConfig.activePane], () => {
  if (libConfig.activePane === 'main' && config.main.sidebarIndex === SIDEBAR.PERSON) {
    void loadPersons(true, true);
    void checkFaceStats();
  }
});

defineExpose({
  clickIndexFaces,
  clickCancelIndex,
  loadPersons,
  clickResetFaces,
  isIndexing,
});

</script>
