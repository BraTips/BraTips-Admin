<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';

const status = ref<any>(null);
const tipsters = ref<any[]>([]);
const log = ref<any[]>([]);
const busy = ref('');
const message = ref('');
const error = ref('');
const backfillDays = ref(365);

async function load() {
  error.value = '';
  try {
    const [s, t] = await Promise.all([apiFetch('/admin/sports/status'), apiFetch('/admin/sports/ai-tipsters')]);
    status.value = s; tipsters.value = t.tipsters || []; log.value = t.log || [];
  } catch (e: any) { error.value = e.message; }
}
async function act(key: string, fn: () => Promise<string>) {
  busy.value = key; message.value = ''; error.value = '';
  try { message.value = await fn(); await load(); } catch (e: any) { error.value = e.message; } finally { busy.value = ''; }
}
const runSport = (sport: string, horizon: string) => act(`${sport}-${horizon}`, async () => {
  const r = await apiFetch(`/admin/sports/${sport}/run`, { method: 'POST', body: JSON.stringify({ horizon }) }, 600000);
  return `${sport.toUpperCase()} ${horizon}: ${r.games} games, ${r.created} picks (${r.aiGames} AI-decided, ${r.skipped} skipped, ${r.fallback} model fallback). Ratings from ${r.ratingsSource} (${r.historyGames} games).`;
});
const settle = (sport: string) => act(`${sport}-settle`, async () => { const r = await apiFetch(`/admin/sports/${sport}/settle`, { method: 'POST', body: '{}' }, 300000); return `${sport.toUpperCase()}: settled ${r.settled} picks.`; });
const runTipsters = () => act('tipsters', async () => {
  const r = await apiFetch('/admin/sports/ai-tipsters/run', { method: 'POST', body: '{}' }, 600000);
  return r.map((x: any) => `${x.persona}: ${x.created ?? 0}${x.reason ? ` (${x.reason})` : ''}${x.error ? ` error: ${x.error}` : ''}`).join(' · ');
});
const toggle = (t: any) => act(`toggle-${t.aiPersona}`, async () => { await apiFetch(`/admin/sports/ai-tipsters/${t.aiPersona}`, { method: 'PATCH', body: JSON.stringify({ active: !t.active }) }); return `${t.username} ${t.active ? 'paused' : 'activated'}.`; });
const backfill = () => act('backfill', async () => { await apiFetch('/admin/sync/backfill-history', { method: 'POST', body: JSON.stringify({ days: Number(backfillDays.value) }) }); return `Football history backfill started for ${backfillDays.value} days. Progress appears in Sync history.`; });
onMounted(load);
</script>

<template>
  <PageHeader title="Sports & AI Tipsters" subtitle="NBA, NFL and MLB predictions from the Python sports engine, AI tipsters on the public leaderboard, and free football data.">
    <template #actions><v-btn variant="tonal" prepend-icon="mdi-refresh" @click="load">Refresh</v-btn></template>
  </PageHeader>
  <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4">{{ message }}</v-alert>

  <v-card elevation="0" class="border rounded-lg mb-4">
    <v-card-title>Sports engine</v-card-title>
    <v-card-text v-if="status">
      <v-alert :type="status.engine.ok ? 'success' : 'warning'" variant="tonal" density="compact" class="mb-3">
        {{ status.engine.ok ? `Engine online at ${status.engine.url}` : `Engine offline at ${status.engine.url}: ${status.engine.error}. Start it with: docker compose up sports-engine` }}
      </v-alert>
      <v-table density="compact">
        <thead><tr><th>Sport</th><th>Picks (7 days)</th><th>Settled win rate</th><th>Profit (units)</th><th>Ratings data</th><th></th></tr></thead>
        <tbody>
          <tr v-for="s in status.enabled" :key="s">
            <td class="font-weight-bold">{{ s.toUpperCase() }}</td>
            <td>{{ status.last7d.find((x: any) => x._id === s)?.picks || 0 }} <span class="text-caption">({{ status.last7d.find((x: any) => x._id === s)?.ai || 0 }} AI)</span></td>
            <td>{{ status.performance.find((x: any) => x.sport === s)?.winRate ?? '—' }}%</td>
            <td>{{ status.performance.find((x: any) => x.sport === s)?.profit ?? '—' }}</td>
            <td class="text-caption">{{ status.engine.cached?.[s] ? `${status.engine.cached[s].games} games via ${status.engine.cached[s].source}` : 'not built yet' }}</td>
            <td class="text-no-wrap">
              <v-btn size="small" variant="text" :loading="busy === `${s}-daily`" @click="runSport(s, 'daily')">Run today</v-btn>
              <v-btn size="small" variant="text" :loading="busy === `${s}-weekly`" @click="runSport(s, 'weekly')">Run week</v-btn>
              <v-btn size="small" variant="text" :loading="busy === `${s}-settle`" @click="settle(s)">Settle</v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card-text>
  </v-card>

  <v-card elevation="0" class="border rounded-lg mb-4">
    <v-card-title class="d-flex align-center">AI tipsters<v-spacer /><v-btn color="primary" :loading="busy === 'tipsters'" prepend-icon="mdi-robot" @click="runTipsters">Post today's AI tipster picks</v-btn></v-card-title>
    <v-card-subtitle>AI tipsters compete on the public leaderboard, are labelled AI on the site, and are excluded from cash rewards.</v-card-subtitle>
    <v-table density="compact">
      <thead><tr><th>Tipster</th><th>Sports</th><th>Today</th><th>Record</th><th>Profit</th><th>ROI</th><th>Streak</th><th>Status</th></tr></thead>
      <tbody>
        <tr v-for="t in tipsters" :key="t._id">
          <td><b>{{ t.username }}</b><div class="text-caption">{{ t.persona }}</div></td>
          <td>{{ (t.sports || []).join(', ').toUpperCase() }}</td>
          <td>{{ t.postedToday }}</td>
          <td>{{ t.wins }}W – {{ t.losses }}L</td>
          <td>{{ t.profit }}</td>
          <td>{{ t.roi }}%</td>
          <td>{{ t.currentStreak }} (best {{ t.longestStreak }})</td>
          <td><v-btn size="small" :color="t.active ? 'success' : 'grey'" variant="tonal" :loading="busy === `toggle-${t.aiPersona}`" @click="toggle(t)">{{ t.active ? 'Active' : 'Paused' }}</v-btn></td>
        </tr>
      </tbody>
    </v-table>
    <v-card-text v-if="log.length">
      <div class="text-subtitle-2 mb-2">Recent AI tipster activity</div>
      <div v-for="l in log.slice(0, 8)" :key="l._id" class="text-caption mb-1">{{ new Date(l.createdAt).toLocaleString() }} · {{ l.status }} · {{ l.summary || l.error }}</div>
    </v-card-text>
  </v-card>

  <v-card elevation="0" class="border rounded-lg">
    <v-card-title>Free football data</v-card-title>
    <v-card-text>
      Football now uses ESPN's free public feed (fixtures, live scores, results, odds, lineups, standings) instead of Sportmonks. The model needs past results: the server backfills a year automatically on first start, or you can run it here.
      <div class="d-flex ga-3 align-center mt-3">
        <v-text-field v-model="backfillDays" type="number" min="7" max="1095" label="Days of history" density="compact" variant="outlined" hide-details style="max-width:180px" />
        <v-btn :loading="busy === 'backfill'" @click="backfill">Backfill history</v-btn>
      </div>
    </v-card-text>
  </v-card>
</template>
