import { createScriptIdDiv, teleportStyle } from '@util/script';
import { App } from 'vue';
import Comp from './comp.vue';

const MENU_ATTR = 'data-char-script-syncer-menu';

let activeApp: App<Element> | null = null;
let activePopup: { complete: (result: number) => void } | null = null;

function closeActivePopup() {
  if (activeApp) {
    activeApp.unmount();
    activeApp = null;
  }
  activePopup = null;
}

function openSyncerModal() {
  if (activePopup) return;
  const mountEl = createScriptIdDiv()[0];
  const app = createApp(Comp).use(createPinia());
  app.mount(mountEl);
  activeApp = app;

  const popup = new SillyTavern.Popup(mountEl, SillyTavern.POPUP_TYPE.TEXT, '', {
    wide: true,
    large: true,
    allowVerticalScrolling: true,
    okButton: '关闭',
    onClose: async () => {
      closeActivePopup();
    },
  });
  activePopup = popup;
  void popup.show();
}

function mountMenuItem(): JQuery {
  $(`#extensionsMenu [${MENU_ATTR}]`).remove();
  const $container = $(`<div ${MENU_ATTR} class="extension_container interactable" tabindex="0"></div>`);
  const $item = $(
    `<div class="list-group-item flex-container flexGap5 interactable" tabindex="0" role="listitem">
      <div class="fa-fw fa-solid fa-rotate extensionsMenuExtensionButton"></div>
      <span>角色卡脚本同步器</span>
    </div>`,
  );
  $item.on('click', () => {
    if ($('#extensionsMenu').is(':visible')) {
      $('#extensionsMenuButton').trigger('click');
    }
    openSyncerModal();
  });
  return $container.append($item).appendTo('#extensionsMenu');
}

$(() => {
  const { destroy } = teleportStyle();
  const $menu = mountMenuItem();

  $(window).on('pagehide', () => {
    if (activePopup) {
      activePopup.complete(SillyTavern.POPUP_RESULT.CANCELLED);
    }
    closeActivePopup();
    $menu.remove();
    destroy();
  });
});
