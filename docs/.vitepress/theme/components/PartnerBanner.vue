<template>
  <a
    class="gva-partner"
    :class="tone === 'dark' ? 'gva-partner--dark' : 'gva-partner--light'"
    :href="href"
    target="_blank"
    rel="noopener noreferrer sponsored"
    aria-label="随风云提供云计算服务，前往官网（新窗口打开）"
  >
    <span class="gva-partner__logo">
      <img src="/images/suifengy-logo.png" alt="随风云" width="86" height="32" loading="lazy" />
    </span>

    <span class="gva-partner__body">
      <span class="gva-partner__title">
        <span class="gva-partner__badge">赞助</span>
        随风云提供云计算服务
      </span>
      <span class="gva-partner__desc">云服务器 · 高防服务器 · 服务器托管</span>
    </span>

    <span class="gva-partner__cta">
      <span class="gva-partner__cta-text">前往官网</span>
      <svg class="gva-partner__arrow" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
        <path d="M3.5 8h9M8.5 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
  </a>
</template>

<script setup>
defineProps({
  tone: {
    type: String,
    default: 'light',
  },
  href: {
    type: String,
    default: 'https://www.suifengy.com/aff/LAAGJOEM',
  },
})
</script>

<style scoped>
.gva-partner {
  display: flex;
  align-items: center;
  gap: 14px;
  max-width: 660px;
  margin: 0 auto;
  padding: 12px 16px;
  border: 1px solid var(--gva-border);
  border-radius: var(--gva-radius);
  text-decoration: none;
  transition: border-color 0.18s ease, background-color 0.18s ease, transform 0.18s ease;
}

.gva-partner:hover {
  transform: translateY(-1px);
}

.gva-partner--light {
  background: var(--gva-bg-alt);
  border-color: var(--gva-border);
}

.gva-partner--light:hover {
  background: var(--gva-bg-base);
  border-color: var(--gva-border-strong);
}

.gva-partner--dark {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.1);
}

.gva-partner--dark:hover {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.18);
}

.gva-partner__logo {
  flex: none;
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: var(--gva-radius-sm);
  background: #fff;
  box-shadow: var(--gva-shadow-sm);
}

.gva-partner__logo img {
  display: block;
  width: auto;
  height: 30px;
}

.gva-partner__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.gva-partner__title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--gva-text-strong);
}

.gva-partner--dark .gva-partner__title {
  color: #fff;
}

.gva-partner__badge {
  flex: none;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--gva-primary-soft);
  color: var(--gva-primary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0.02em;
}

.gva-partner--dark .gva-partner__badge {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.gva-partner__desc {
  font-size: 13px;
  line-height: 1.5;
  color: var(--gva-text-muted);
}

.gva-partner--dark .gva-partner__desc {
  color: rgba(255, 255, 255, 0.55);
}

.gva-partner__cta {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  padding-left: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--gva-primary);
  transition: color 0.18s ease;
}

.gva-partner--dark .gva-partner__cta {
  color: #9db9ff;
}

.gva-partner__arrow {
  transition: transform 0.18s ease;
}

.gva-partner:hover .gva-partner__arrow {
  transform: translateX(3px);
}

@media (max-width: 560px) {
  .gva-partner {
    gap: 11px;
    padding: 10px 12px;
  }

  .gva-partner__logo {
    padding: 5px 8px;
  }

  .gva-partner__logo img {
    height: 24px;
  }

  .gva-partner__desc {
    display: none;
  }

  .gva-partner__title {
    font-size: 13px;
  }

  .gva-partner__cta-text {
    display: none;
  }
}
</style>
