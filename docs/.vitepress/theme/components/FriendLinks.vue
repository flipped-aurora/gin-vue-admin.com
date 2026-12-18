<template>
  <nav class="gva-friend-links" :class="tone === 'dark' ? 'gva-friend-links--dark' : 'gva-friend-links--light'" aria-label="友情链接">
    <span class="gva-friend-links__label">友情链接：</span>
    <a
      v-for="link in links"
      :key="link.href"
      :href="link.href"
      target="_blank"
      rel="noopener noreferrer"
      class="gva-friend-links__item"
      :title="link.title || link.text"
    >{{ link.text }}</a>
  </nav>
</template>

<script setup>
defineProps({
  tone: {
    type: String,
    default: 'light',
  },
})

const links = [
  { text: '万荷科技', href: 'https://www.weahe.com/' },
  { text: 'melody', href: 'https://github.com/flipped-aurora/melody' },
  { text: 'H5-Dooring', href: 'http://h5.dooring.cn/', title: 'H5 页面制作神器' },
  { text: 'golangs.cn', href: 'http://www.golangs.cn/', title: 'golang 开发工具包，json、sql 转 struct' },
]
</script>

<style scoped>
.gva-friend-links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 20px;
  font-size: 14px;
  line-height: 1.5;
}

.gva-friend-links__label {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.gva-friend-links__item {
  text-decoration: none;
  transition: color 0.18s ease;
}

.gva-friend-links--dark .gva-friend-links__label {
  color: rgba(255, 255, 255, 0.45);
}

.gva-friend-links--dark .gva-friend-links__item {
  color: rgba(255, 255, 255, 0.45);
}

.gva-friend-links--dark .gva-friend-links__item:hover {
  color: #fff;
}

.gva-friend-links--light .gva-friend-links__label {
  color: var(--gva-text-strong);
}

.gva-friend-links--light .gva-friend-links__item {
  color: var(--gva-text-body);
}

.gva-friend-links--light .gva-friend-links__item:hover {
  color: var(--gva-primary);
}
</style>
