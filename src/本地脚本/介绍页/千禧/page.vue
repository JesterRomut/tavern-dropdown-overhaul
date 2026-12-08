<script setup lang="ts">
import { createCDN, fetchGitHub, getAvailableHost, resetCDNContext } from '@util/cdn';
import AvatarSwitcher from '../AvatarSwitcher.vue';
import InfoSwipe from '../InfoSwipe.vue';
import StartsBrowser from '../StartsBrowser.vue';
import { vTooltip } from '../tooltip';

import { useParentTheme, withCodeFont, withTypography } from '@util/theme';
import { starts } from '../starts';
import { format, splitPages } from '../util';
import about1 from './about.md';

const cdn = createCDN({ fetchGitHub, getAvailableHost, resetCDNContext });
// const localBase = 'http://127.0.0.1:8765';
// const localCdn = {
//   getAvailableHost: async () => localBase,
//   resetCDNContext: () => {},
//   fetchGitHub: async (_repo: string, path: string) =>
//     fetch(`${localBase}/${path.replace(/^\/+/, '')}`, { cache: 'no-store' }),
// } as any;
useParentTheme([withTypography(), withCodeFont()]);
</script>

<template>
  <main>
    <p>作者@Kernschmelze。拥有着CEO、擦边主播、超强多模态零幻觉AGI的三重身份……千禧今天又要变成些什么呢？</p>
    <p>“根本就没有这样的主播！”</p>

    <StartsBrowser path="Millennium.Start" />
    <AvatarSwitcher
      path="Millennium.Avatar"
      :cdn="cdn"
      :manifest="{ repo: 'JesterRomut/tavern-resources', path: 'character/Millennium/avatar/index.json' }"
    ></AvatarSwitcher>
    <InfoSwipe :pages="splitPages(format(about1, { max_swipes: starts.length + 1 }))"></InfoSwipe>
    <footer>
      <h1>Millennium</h1>
      <h2>- Travel back in time... to erase your mind. -</h2>
    </footer>
  </main>
</template>
<script lang="ts">
export default {
  directives: {
    tooltip: vTooltip,
  },
};
</script>
<style lang="scss">
@use '../common.scss';
@import url('data:text/css,%40font-face%7Bfont-family%3A%22ZSFT-685%22%3Bsrc%3Aurl(%22https%3A%2F%2Ffontsapi.zeoseven.com%2F685%2Fmain.woff2%22)%20format(%22woff2%22)%3Bfont-style%3Anormal%3Bfont-weight%3A400%3Bfont-display%3Aswap%3B%7D');
@import url('data:text/css,%40font-face%7Bfont-family%3A%22ZSFT-651%22%3Bsrc%3Aurl(%22https%3A%2F%2Ffontsapi.zeoseven.com%2F651%2Fitalic.woff2%22)%20format(%22woff2%22)%3Bfont-style%3Aitalic%3Bfont-weight%3A100%20900%3Bfont-display%3Aswap%3B%7D%40font-face%7Bfont-family%3A%22ZSFT-651%22%3Bsrc%3Aurl(%22https%3A%2F%2Ffontsapi.zeoseven.com%2F651%2Fmain.woff2%22)%20format(%22woff2%22)%3Bfont-style%3Anormal%3Bfont-weight%3A100%20900%3Bfont-display%3Aswap%3B%7D');
:root {
  --oz-highlight: rgb(206, 84, 84);
}
main {
  /* background: linear-gradient(16
  0deg, rgba(45, 45, 45, 0.75), rgba(35, 35, 35, 0.85)); */

  font-family: var(--theme-font-family);
  background-image:
    linear-gradient(122deg, rgb(10, 10, 10), rgba(35, 35, 35, 0.85)),
    url('https://cdn.jsdelivr.net/gh/JesterRomut/tavern-resources@latest/character/Millennium/cover_background.png');
  background-size: cover;
  background-position: center;
  border-radius: 4px;
  background-blend-mode: multiply, normal;
  padding: var(--main-padding);
  color: aliceblue;
  font-size: 0.9rem;

  > p {
    padding: 0.5rem var(--section-padding);
  }

  > footer {
    text-align: center;
  }

  > footer h1 {
    font-family: 'ZSFT-685';
    font-weight: normal;
    font-size: 1.6rem;
  }

  > footer h2 {
    font-family: 'ZSFT-651';
    font-weight: lighter;
    font-size: 0.9rem;
  }

  > section {
    padding-left: var(--section-padding);
    padding-right: var(--section-padding);
  }
}

code {
  background-color: black;
  font-family: var(--theme-code-font-family);
}

@media screen and (max-width: 600px) {
  :root {
    --main-padding: 0.5rem;
    --section-padding: 0.5rem;
  }
  main {
    background-position: 65% center;
    font-size: 0.85rem;
  }
}

@media screen and (min-width: 600px) {
  :root {
    --main-padding: 1.5rem;
    --section-padding: 1rem;
  }
}

// .name-gen-wrapper {
//   display: flex;

//   flex-direction: column;

//   small {
//     min-height: 1em;
//   }
// }
</style>
