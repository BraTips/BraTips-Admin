<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { apiFetch } from '@/utils/api';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const d = ref<any>({}), ai = ref<any>(null), sports = ref<any>(null), mkt = ref<any>(null);
const loading = ref(true), error = ref('');
const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const firstName = computed(() => String(auth.user?.name || 'there').split(' ')[0]);
const money = (v: any) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });
const count = (kind: string, status: string) => ai.value?.last24h?.decisions?.find((x: any) => x.kind === kind && x.status === status)?.count || 0;
const lastTelegram = computed(() => mkt.value?.posts?.find((p: any) => p.channel === 'telegram' && p.status === 'sent'));

const queue = computed(() => [
  { label: 'Tipster applications to review', n: d.value.tipsterPending || 0, to: '/tipsters/applications', hot: (d.value.tipsterPending || 0) > 0 },
  { label: 'Open user reports', n: d.value.openReports || 0, to: '/reports', hot: (d.value.urgentReports || 0) > 0, sub: d.value.urgentReports ? `${d.value.urgentReports} urgent` : '' },
  { label: 'Payments past due', n: d.value.pastDueSubscriptions || 0, to: '/billing', hot: false },
  { label: 'Failed AI decisions (24h)', n: count('selection', 'failed'), to: '/ai-control', hot: count('selection', 'failed') > 0 }
]);

const health = computed(() => [
  { label: 'AI decisions', ok: ai.value ? ai.value.configured && ai.value.enabled && !ai.value.lastError : null, detail: ai.value ? (ai.value.configured ? `${ai.value.model}${ai.value.enabled ? '' : ' (off)'}` : 'No OpenAI key') : 'Checking…', to: '/ai-control' },
  { label: 'Sports engine (NBA/NFL/MLB)', ok: sports.value ? sports.value.engine?.ok : null, detail: sports.value ? (sports.value.engine?.ok ? 'Online' : 'Offline') : 'Checking…', to: '/sports-ai' },
  { label: 'Telegram posting', ok: mkt.value ? mkt.value.telegramConfigured && mkt.value.settings?.telegramEnabled : null, detail: mkt.value ? (!mkt.value.telegramConfigured ? 'No bot token' : mkt.value.settings?.telegramEnabled ? (lastTelegram.value ? `Last post ${new Date(lastTelegram.value.updatedAt || lastTelegram.value.createdAt).toLocaleString()}` : 'On, nothing posted yet') : 'Turned off') : 'Checking…', to: '/marketing' },
  { label: 'Football data (ESPN)', ok: d.value.matches ? true : null, detail: d.value.matches ? `${(d.value.matches || 0).toLocaleString()} matches stored, ${d.value.live || 0} live` : 'Checking…', to: '/sync' }
]);

async function load() {
  loading.value = true; error.value = '';
  try { d.value = await apiFetch('/admin/dashboard'); } catch (e: any) { error.value = e.message; }
  finally { loading.value = false; }
  apiFetch('/admin/ai/status').then((r: any) => (ai.value = r)).catch(() => (ai.value = { configured: false }));
  apiFetch('/admin/sports/status').then((r: any) => (sports.value = r)).catch(() => (sports.value = { engine: { ok: false } }));
  apiFetch('/admin/marketing/status').then((r: any) => (mkt.value = r)).catch(() => (mkt.value = null));
}
onMounted(load);
</script>

<template>
  <div class="dash">
    <div class="page-header d-flex flex-wrap align-end justify-space-between ga-4 mb-5">
      <div>
        <h1>Good to see you, {{ firstName }}</h1>
        <p class="mb-0">{{ today }}. Here's how BraTipsters is doing.</p>
      </div>
      <div class="d-flex ga-2 flex-wrap">
        <v-btn variant="outlined" :loading="loading" @click="load">Refresh</v-btn>
        <v-btn color="primary" variant="flat" to="/marketing">Marketing</v-btn>
      </div>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-row dense class="mb-2">
      <v-col cols="12" sm="6" lg="3">
        <RouterLink to="/users" class="bt-kpi"><span class="bt-kpi-label">Members</span><span class="bt-num bt-kpi-value">{{ (d.users || 0).toLocaleString() }}</span><span class="bt-kpi-foot">{{ d.tipsters || 0 }} active tipsters</span></RouterLink>
      </v-col>
      <v-col cols="12" sm="6" lg="3">
        <RouterLink to="/billing" class="bt-kpi"><span class="bt-kpi-label">Paying subscribers</span><span class="bt-num bt-kpi-value">{{ (d.activeSubscriptions || 0).toLocaleString() }}</span><span class="bt-kpi-foot">{{ d.pastDueSubscriptions || 0 }} past due</span></RouterLink>
      </v-col>
      <v-col cols="12" sm="6" lg="3">
        <RouterLink to="/billing" class="bt-kpi"><span class="bt-kpi-label">Subscription revenue</span><span class="bt-num bt-kpi-value">{{ d.subscriptionRevenueCurrency || 'GHS' }} {{ money(d.subscriptionRevenue) }}</span><span class="bt-kpi-foot">All time, after refunds</span></RouterLink>
      </v-col>
      <v-col cols="12" sm="6" lg="3">
        <RouterLink to="/prediction-history" class="bt-kpi"><span class="bt-kpi-label">Win rate</span><span class="bt-num bt-kpi-value">{{ d.winRate || 0 }}%</span><span class="bt-kpi-foot">{{ (d.approvedPredictions || 0).toLocaleString() }} won, {{ (d.lostPredictions || 0).toLocaleString() }} lost</span></RouterLink>
      </v-col>
    </v-row>

    <v-row dense>
      <v-col cols="12" lg="7">
        <div class="bt-panel">
          <div class="bt-panel-head"><h2>Needs your attention</h2></div>
          <RouterLink v-for="q in queue" :key="q.label" :to="q.to" class="bt-row">
            <span>{{ q.label }}<small v-if="q.sub">{{ q.sub }}</small></span>
            <span class="bt-count" :class="{ hot: q.hot }">{{ q.n }}</span>
          </RouterLink>
        </div>
      </v-col>
      <v-col cols="12" lg="5">
        <div class="bt-panel">
          <div class="bt-panel-head"><h2>AI in the last 24 hours</h2><RouterLink to="/ai-control">AI Control</RouterLink></div>
          <div class="bt-panel-body ai-grid">
            <div><span class="bt-num">{{ count('selection', 'decided') }}</span><small>matches decided</small></div>
            <div><span class="bt-num">{{ ai?.last24h?.aiPredictions ?? 0 }}</span><small>AI picks published</small></div>
            <div><span class="bt-num">{{ count('lineup-check', 'decided') }}</span><small>lineup checks</small></div>
            <div><span class="bt-num">{{ count('selection', 'skipped') }}</span><small>matches skipped</small></div>
          </div>
        </div>
      </v-col>

      <v-col cols="12" lg="7">
        <div class="bt-panel">
          <div class="bt-panel-head"><h2>System health</h2></div>
          <RouterLink v-for="h in health" :key="h.label" :to="h.to" class="bt-row">
            <span class="d-flex align-center ga-3"><i class="bt-dot" :class="h.ok === null ? '' : h.ok ? 'ok' : 'bad'"></i><span>{{ h.label }}<small>{{ h.detail }}</small></span></span>
          </RouterLink>
        </div>
      </v-col>
      <v-col cols="12" lg="5">
        <div class="bt-panel">
          <div class="bt-panel-head"><h2>Growth</h2><RouterLink to="/marketing">Marketing</RouterLink></div>
          <div class="bt-panel-body ai-grid">
            <div><span class="bt-num">{{ mkt?.referrals?.rewarded ?? 0 }}</span><small>referrals rewarded</small></div>
            <div><span class="bt-num">{{ mkt?.referrals?.pending ?? 0 }}</span><small>invited, not paid yet</small></div>
            <div><span class="bt-num">{{ mkt?.digest?.optedIn ?? 0 }}</span><small>morning email subscribers</small></div>
            <div><span class="bt-num">{{ mkt?.posts?.filter((p: any) => p.status === 'sent').length ?? 0 }}</span><small>recent posts sent</small></div>
          </div>
        </div>
      </v-col>

      <v-col cols="12">
        <div class="bt-panel">
          <div class="bt-panel-head"><h2>Content</h2></div>
          <div class="bt-panel-body content-grid">
            <RouterLink to="/predictions"><span class="bt-num">{{ (d.predictions || 0).toLocaleString() }}</span><small>predictions</small></RouterLink>
            <RouterLink to="/matches"><span class="bt-num">{{ (d.matches || 0).toLocaleString() }}</span><small>matches</small></RouterLink>
            <RouterLink to="/leagues"><span class="bt-num">{{ d.leagues || 0 }}</span><small>leagues</small></RouterLink>
            <RouterLink to="/teams"><span class="bt-num">{{ (d.teams || 0).toLocaleString() }}</span><small>teams</small></RouterLink>
            <RouterLink to="/odds"><span class="bt-num">{{ (d.oddsSnapshots || 0).toLocaleString() }}</span><small>odds prices stored</small></RouterLink>
          </div>
        </div>
      </v-col>
    </v-row>
  </div>
</template>

<style scoped>
.ai-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.ai-grid > div { display: flex; flex-direction: column; padding: 12px 14px; border-radius: 12px; background: var(--surface-2); }
.ai-grid .bt-num { font-size: 32px; }
.ai-grid small, .content-grid small { color: var(--muted); font-size: 12.5px; }
.content-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
.content-grid a { display: flex; flex-direction: column; text-decoration: none; color: var(--ink); padding: 8px 4px; }
.content-grid .bt-num { font-size: 30px; }
.content-grid a:hover .bt-num { color: var(--signal-ink); }
@media (max-width: 760px) { .content-grid { grid-template-columns: 1fr 1fr; } }
</style>
