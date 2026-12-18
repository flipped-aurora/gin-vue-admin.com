<template>
  <div class="gva-legal-footer">
    <!-- 赞助商：随风云（云服务推广位） -->
    <div class="gva-legal-footer__partner">
      <PartnerBanner tone="light" />
    </div>
    <div class="gva-legal-footer__friends">
      <FriendLinks tone="light" />
    </div>
    <div class="gva-legal-footer-links">
      <a href="/terms">Terms of Service</a>
      <a href="/privacy">Privacy Policy</a>
      <a href="/refund">Refund Policy</a>
    </div>
  </div>
</template>

<script setup>
import PartnerBanner from './PartnerBanner.vue'
import FriendLinks from './FriendLinks.vue'
</script>
