<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';

const report = ref<any>(null);
const loading = ref(false);
const running = ref(false);
const message = ref('');
const error = ref('');
const NAMES: Record<string, string> = { football: 'Football', nba: 'NBA', nfl: 'NFL', mlb: 'MLB', nhl: 'NHL', tennis: 'Tennis', mma: 'UFC' };
const pct = (v: number | null) => (v === null || v === undefined ? '–' : `${v}%`);
const num = (v: number | null | undefined) => (v === null || v === undefined ? '–' : v.toFixed(3));

function state(s: any) {
  if (!s.model) return { label: 'Needs more results', color: 'secondary' };
  if (s.trial.verdict === 'ready') return { label: 'Ready for review', color: 'success' };
  if (s.trial.verdict === 'not-better') return { label: 'Not better yet', color: 'warning' };
  return { label: `Testing: ${s.trial.matches} of ${s.trial.needed} matches`, color: 'info' };
}
async function load() {
  loading.value = true;
  error.value = '';
  try {
    report.value = await apiFetch('/admin/learning/report', {}, 60000);
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
async function run() {
  running.value = true;
  message.value = '';
  error.value = '';
  try {
    const r = await apiFetch('/admin/learning/run', { method: 'POST', body: '{}' }, 180000);
    const done = (r.trained || []).filter((t: any) => t.trained).map((t: any) => NAMES[t.sport] || t.sport);
    await load();
    if (!error.value) message.value = done.length ? `Learned from: ${done.join(', ')}. ${r.recorded} upcoming picks added to the test.` : 'No sport has 150 usable results yet, so nothing was learned.';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    running.value = false;
  }
}
onMounted(load);
</script>

<template>
  <PageHeader title="Learning trial" subtitle="The engine learns from its own results every week and tests the new version in secret. Published picks are never changed.">
    <template #actions>
      <v-btn variant="tonal" :loading="loading" prepend-icon="mdi-refresh" @click="load">Refresh</v-btn>
      <v-btn color="primary" :loading="running" :disabled="report && !report.enabled" @click="run">Learn now</v-btn>
    </template>
  </PageHeader>

  <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4">{{ message }}</v-alert>
  <v-alert v-if="report && !report.enabled" type="warning" variant="tonal" class="mb-4">The learning trial is turned off on the server (LEARNING_TRIAL=off).</v-alert>

  <v-card v-if="report" elevation="0" class="border rounded-lg">
    <v-table>
      <thead><tr><th>Sport</th><th>Status</th><th>Learned from</th><th>Picks won</th><th>Engine expected</th><th>New version expected</th><th>Engine error</th><th>New version error</th><th>Bookmaker comparison</th></tr></thead>
      <tbody>
        <tr v-for="s in report.sports" :key="s.sport">
          <td class="font-weight-bold">{{ NAMES[s.sport] || s.sport }}</td>
          <td><v-chip size="small" label variant="tonal" :color="state(s).color">{{ state(s).label }}</v-chip></td>
          <td>{{ s.model ? `${s.model.trainedOn} picks` : '–' }}</td>
          <td>{{ pct(s.trial.won) }}</td>
          <td>{{ pct(s.trial.currentSaid) }}</td>
          <td>{{ pct(s.trial.learnedSaid) }}</td>
          <td>{{ num(s.trial.currentError) }}</td>
          <td>{{ num(s.trial.learnedError) }}</td>
          <td><template v-if="s.trial.versusMarket">New {{ num(s.trial.versusMarket.learned) }} · Bookmaker {{ num(s.trial.versusMarket.market) }}</template><template v-else>–</template></td>
        </tr>
      </tbody>
    </v-table>
    <v-card-text class="text-medium-emphasis">
      Lower error is better. "Ready for review" needs {{ report.sports[0]?.trial.needed }} finished matches and a clear improvement. Nothing switches on by itself. If the bookmaker's error is still lower than the new version's, better ratings are unlikely to mean betting profit.
    </v-card-text>
  </v-card>
</template>
