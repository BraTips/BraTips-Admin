<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';

const days = ref(60), perf = ref<any>(null), settings = ref<any>(null), loading = ref(false), busy = ref(''), message = ref(''), error = ref('');
const categories = ['Match result', 'Double chance', 'Draw no bet', 'Goals and totals', 'Both teams to score', 'Handicap and spread', 'Other'];
const pauseForm = ref({ category: 'Both teams to score', league: '' });
const auto = ref({ autoPauseEnabled: true, autoPauseMinPicks: 40, autoPauseRoi: -15, autoPauseDays: 60 });
const signed = (n: any) => { const v = Number(n || 0); return `${v > 0 ? '+' : ''}${v.toFixed(2)}`; };
const pct = (n: any) => (n == null ? '–' : `${Number(n).toFixed(1)}%`);
const tone = (n: any) => (Number(n) > 0 ? 'up' : Number(n) < 0 ? 'down' : '');
const leagues = computed(() => (perf.value?.byLeague || []).map((l: any) => l.name));

async function load() {
  loading.value = true; error.value = '';
  try {
    const [p, s] = await Promise.all([apiFetch(`/admin/ai/performance?days=${days.value}`), apiFetch('/admin/ai/settings')]);
    perf.value = p; settings.value = s;
    auto.value = { autoPauseEnabled: s.autoPauseEnabled ?? true, autoPauseMinPicks: s.autoPauseMinPicks ?? 40, autoPauseRoi: s.autoPauseRoi ?? -15, autoPauseDays: s.autoPauseDays ?? 60 };
  } catch (e: any) { error.value = e.message; } finally { loading.value = false; }
}
async function act(key: string, fn: () => Promise<string>) {
  busy.value = key; message.value = ''; error.value = '';
  try { message.value = await fn(); } catch (e: any) { error.value = e.message; } finally { busy.value = ''; }
}
const pause = (category: string, league = '') => act(`pause:${category}:${league}`, async () => {
  const list = await apiFetch('/admin/ai/pauses', { method: 'POST', body: JSON.stringify({ category, league }) });
  settings.value = { ...settings.value, pausedMarkets: list };
  return `${category}${league ? ` in ${league}` : ''} paused. The engine will stop publishing it from the next run.`;
});
const resume = (p: any) => act(`resume:${p.category}:${p.league || ''}`, async () => {
  const list = await apiFetch('/admin/ai/pauses/resume', { method: 'POST', body: JSON.stringify({ category: p.category, league: p.league || '' }) });
  settings.value = { ...settings.value, pausedMarkets: list };
  return `${p.category}${p.league ? ` in ${p.league}` : ''} resumed.`;
});
const saveAuto = () => act('auto', async () => {
  settings.value = await apiFetch('/admin/ai/auto-pause', { method: 'PUT', body: JSON.stringify(auto.value) });
  return 'Auto-pause rule saved.';
});
const runAuto = () => act('run', async () => {
  const r = await apiFetch('/admin/ai/auto-pause/run', { method: 'POST', body: '{}' }, 60000);
  await load();
  return r?.paused?.length ? `Paused: ${r.paused.join(', ')}.` : 'Nothing met the rule. No markets paused.';
});
const isPaused = (category: string, league = '') => (settings.value?.pausedMarkets || []).some((p: any) => p.category === category && (p.league || '') === league);
onMounted(load);
</script>

<template>
  <PageHeader title="AI performance" subtitle="How the AI's published picks are doing, and which markets to stop publishing. Profit is in units at 1 unit per pick.">
    <template #actions>
      <v-btn-toggle v-model="days" mandatory density="compact" variant="outlined" divided @update:model-value="load">
        <v-btn :value="30">30 days</v-btn><v-btn :value="60">60 days</v-btn><v-btn :value="180">180 days</v-btn>
      </v-btn-toggle>
    </template>
  </PageHeader>

  <v-alert v-if="error" type="error" variant="tonal" class="mb-4" closable @click:close="error = ''">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4" closable @click:close="message = ''">{{ message }}</v-alert>
  <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-3" />

  <template v-if="perf">
    <v-row dense class="mb-2">
      <v-col cols="6" lg="3"><div class="bt-kpi"><span class="bt-kpi-label">Profit</span><span class="bt-num bt-kpi-value" :class="tone(perf.overall.profit)">{{ signed(perf.overall.profit) }}</span><span class="bt-kpi-foot">{{ perf.overall.picks }} settled picks</span></div></v-col>
      <v-col cols="6" lg="3"><div class="bt-kpi"><span class="bt-kpi-label">Return</span><span class="bt-num bt-kpi-value" :class="tone(perf.overall.roi)">{{ perf.overall.roi == null ? '–' : signed(perf.overall.roi) + '%' }}</span><span class="bt-kpi-foot">per unit staked</span></div></v-col>
      <v-col cols="6" lg="3"><div class="bt-kpi"><span class="bt-kpi-label">Win rate</span><span class="bt-num bt-kpi-value">{{ pct(perf.overall.winRate) }}</span><span class="bt-kpi-foot">{{ perf.overall.won }} won, {{ perf.overall.lost }} lost</span></div></v-col>
      <v-col cols="6" lg="3"><div class="bt-kpi"><span class="bt-kpi-label">Average odds</span><span class="bt-num bt-kpi-value">{{ perf.overall.avgOdds?.toFixed(2) ?? '–' }}</span><span class="bt-kpi-foot">{{ (settings?.pausedMarkets || []).length }} markets paused</span></div></v-col>
    </v-row>

    <v-row dense>
      <v-col cols="12" lg="7">
        <div class="bt-panel mb-4">
          <div class="bt-panel-head"><h2>By market</h2></div>
          <v-table density="comfortable" class="ap-table">
            <thead><tr><th>Market</th><th class="text-right">Picks</th><th class="text-right">Win rate</th><th class="text-right">Profit</th><th class="text-right">Return</th><th></th></tr></thead>
            <tbody>
              <tr v-for="m in perf.byMarket" :key="m.name">
                <td><b>{{ m.name }}</b></td><td class="text-right">{{ m.picks }}</td><td class="text-right">{{ pct(m.winRate) }}</td>
                <td class="text-right" :class="tone(m.profit)">{{ signed(m.profit) }}</td><td class="text-right" :class="tone(m.roi)">{{ m.roi == null ? '–' : signed(m.roi) + '%' }}</td>
                <td class="text-right"><v-chip v-if="isPaused(m.name)" size="small" color="warning" variant="tonal">Paused</v-chip><v-btn v-else size="small" variant="text" color="error" :loading="busy === `pause:${m.name}:`" @click="pause(m.name)">Pause</v-btn></td>
              </tr>
            </tbody>
          </v-table>
        </div>

        <div class="bt-panel mb-4">
          <div class="bt-panel-head"><h2>Weakest market and competition pairs</h2><span class="text-medium-emphasis text-body-2">15+ picks</span></div>
          <v-table density="comfortable" class="ap-table">
            <thead><tr><th>Market</th><th>Competition</th><th class="text-right">Picks</th><th class="text-right">Return</th><th></th></tr></thead>
            <tbody>
              <tr v-for="c in perf.weakest" :key="c.name">
                <td>{{ c.category }}</td><td>{{ c.league }}</td><td class="text-right">{{ c.picks }}</td><td class="text-right" :class="tone(c.roi)">{{ c.roi == null ? '–' : signed(c.roi) + '%' }}</td>
                <td class="text-right"><v-chip v-if="isPaused(c.category, c.league) || isPaused(c.category)" size="small" color="warning" variant="tonal">Paused</v-chip><v-btn v-else size="small" variant="text" color="error" :loading="busy === `pause:${c.category}:${c.league}`" @click="pause(c.category, c.league)">Pause here</v-btn></td>
              </tr>
              <tr v-if="!perf.weakest.length"><td colspan="5" class="text-medium-emphasis">Not enough settled picks yet.</td></tr>
            </tbody>
          </v-table>
        </div>

        <v-row dense>
          <v-col cols="12" md="6">
            <div class="bt-panel mb-4"><div class="bt-panel-head"><h2>AI versus fallback</h2></div>
              <div v-for="r in perf.bySource" :key="r.name" class="bt-row"><div>{{ r.name }}<small>{{ r.picks }} picks · {{ pct(r.winRate) }} won</small></div><b class="bt-num" :class="tone(r.profit)">{{ signed(r.profit) }}</b></div>
            </div>
          </v-col>
          <v-col cols="12" md="6">
            <div class="bt-panel mb-4"><div class="bt-panel-head"><h2>Free versus Premium</h2></div>
              <div v-for="r in perf.byTier" :key="r.name" class="bt-row"><div>{{ r.name }}<small>{{ r.picks }} picks · {{ pct(r.winRate) }} won</small></div><b class="bt-num" :class="tone(r.profit)">{{ signed(r.profit) }}</b></div>
            </div>
          </v-col>
        </v-row>

        <div class="bt-panel mb-4">
          <div class="bt-panel-head"><h2>By competition</h2></div>
          <v-table density="comfortable" class="ap-table">
            <thead><tr><th>Competition</th><th class="text-right">Picks</th><th class="text-right">Win rate</th><th class="text-right">Profit</th></tr></thead>
            <tbody><tr v-for="l in perf.byLeague" :key="l.name"><td>{{ l.name }}</td><td class="text-right">{{ l.picks }}</td><td class="text-right">{{ pct(l.winRate) }}</td><td class="text-right" :class="tone(l.profit)">{{ signed(l.profit) }}</td></tr></tbody>
          </v-table>
        </div>
      </v-col>

      <v-col cols="12" lg="5">
        <div class="bt-panel mb-4">
          <div class="bt-panel-head"><h2>Paused markets</h2></div>
          <div v-for="p in settings?.pausedMarkets || []" :key="p.category + (p.league || '')" class="bt-row">
            <div><b>{{ p.category }}</b> {{ p.league ? `in ${p.league}` : 'everywhere' }}<small>{{ p.auto ? 'Auto-paused' : 'Paused by an admin' }} on {{ new Date(p.pausedAt).toLocaleDateString() }}<template v-if="p.reason && p.auto">: {{ p.reason }}</template></small></div>
            <v-btn size="small" variant="outlined" :loading="busy === `resume:${p.category}:${p.league || ''}`" @click="resume(p)">Resume</v-btn>
          </div>
          <div v-if="!(settings?.pausedMarkets || []).length" class="bt-panel-body text-medium-emphasis">Nothing is paused. Every market can be published.</div>
          <div class="bt-panel-body ap-form">
            <v-select v-model="pauseForm.category" :items="categories" label="Market" density="compact" hide-details />
            <v-combobox v-model="pauseForm.league" :items="leagues" label="Competition (leave empty for everywhere)" density="compact" hide-details clearable />
            <v-btn color="error" variant="tonal" :loading="busy.startsWith('pause:')" @click="pause(pauseForm.category, pauseForm.league || '')">Pause market</v-btn>
          </div>
        </div>

        <div class="bt-panel mb-4">
          <div class="bt-panel-head"><h2>Auto-pause rule</h2></div>
          <div class="bt-panel-body ap-form">
            <v-switch v-model="auto.autoPauseEnabled" color="primary" label="Check every day at 03:00 GMT" hide-details inset />
            <p class="text-body-2 text-medium-emphasis mb-0">Pause a market, everywhere or in one competition, when its return over the last <b>{{ auto.autoPauseDays }} days</b> is <b>{{ auto.autoPauseRoi }}%</b> or worse after at least <b>{{ auto.autoPauseMinPicks }}</b> settled picks. Admins get a notification. Paused markets stay paused until you resume them.</p>
            <v-row dense>
              <v-col cols="4"><v-text-field v-model.number="auto.autoPauseDays" type="number" label="Days" density="compact" hide-details /></v-col>
              <v-col cols="4"><v-text-field v-model.number="auto.autoPauseRoi" type="number" label="Return %" density="compact" hide-details /></v-col>
              <v-col cols="4"><v-text-field v-model.number="auto.autoPauseMinPicks" type="number" label="Min picks" density="compact" hide-details /></v-col>
            </v-row>
            <div class="d-flex ga-2"><v-btn color="primary" :loading="busy === 'auto'" @click="saveAuto">Save rule</v-btn><v-btn variant="outlined" :loading="busy === 'run'" @click="runAuto">Run check now</v-btn></div>
          </div>
        </div>
      </v-col>
    </v-row>
  </template>
</template>

<style scoped>
/* Stacked panels in one column: size to content instead of filling the row. */
.bt-panel { height: auto; }
.up { color: rgb(var(--v-theme-success)); }
.down { color: rgb(var(--v-theme-error)); }
.ap-table :deep(th) { font-size: 12.5px !important; color: var(--muted) !important; }
.ap-form { display: grid; gap: 12px; }
</style>
