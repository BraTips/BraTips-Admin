<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';
import StatusChip from '@/components/shared/StatusChip.vue';

const settings = ref<any>({});
const status = ref<any>(null);
const decisions = ref<any[]>([]);
const filter = ref<{ status: string; kind: string }>({ status: '', kind: '' });
const saving = ref(false);
const testing = ref(false);
const generating = ref(false);
const message = ref('');
const error = ref('');
const today = new Date().toISOString().slice(0, 10);

const tokenLine = computed(() => {
  const t = status.value?.last24h?.tokens || { input: 0, output: 0 };
  return `${Number(t.input || 0).toLocaleString()} in / ${Number(t.output || 0).toLocaleString()} out`;
});
const count = (kind: string, s: string) => status.value?.last24h?.decisions?.find((d: any) => d.kind === kind && d.status === s)?.count || 0;

async function loadAll() {
  error.value = '';
  try {
    const [s, st] = await Promise.all([apiFetch('/admin/ai/settings'), apiFetch('/admin/ai/status')]);
    settings.value = s; status.value = st;
    await loadDecisions();
  } catch (e: any) { error.value = e.message; }
}
async function loadDecisions() {
  const q = new URLSearchParams({ limit: '100' });
  if (filter.value.status) q.set('status', filter.value.status);
  if (filter.value.kind) q.set('kind', filter.value.kind);
  decisions.value = await apiFetch(`/admin/ai/decisions?${q}`);
}
async function save() {
  saving.value = true; message.value = ''; error.value = '';
  try {
    const s = settings.value;
    settings.value = await apiFetch('/admin/ai/settings', { method: 'PUT', body: JSON.stringify({
      enabled: s.enabled, aiModel: s.aiModel || '', concurrency: Number(s.concurrency), maxMatchesPerRun: Number(s.maxMatchesPerRun),
      respectSkips: s.respectSkips, maxPicksPerMatch: Number(s.maxPicksPerMatch), maxProbabilityShift: Number(s.maxProbabilityShift),
      cacheHours: Number(s.cacheHours), lineupCheckEnabled: s.lineupCheckEnabled
    }) });
    message.value = 'AI settings saved.';
    status.value = await apiFetch('/admin/ai/status');
  } catch (e: any) { error.value = e.message; } finally { saving.value = false; }
}
async function test() {
  testing.value = true; message.value = ''; error.value = '';
  try { const r = await apiFetch('/admin/ai/test', { method: 'POST', body: '{}' }, 40000); message.value = `AI connected (${r.model}, ${r.latencyMs} ms): ${r.message}`; }
  catch (e: any) { error.value = e.message; } finally { testing.value = false; status.value = await apiFetch('/admin/ai/status').catch(() => status.value); }
}
async function generateToday() {
  generating.value = true; message.value = ''; error.value = '';
  try {
    const r = await apiFetch('/admin/prediction-engine/generate', { method: 'POST', body: JSON.stringify({ date: today }) }, 600000);
    const d = r.daily || r; const w = r.weekly || {};
    message.value = `Daily: ${d.created ?? 0} picks (${d.aiMatches ?? 0} AI-decided matches, ${d.aiSkipped ?? 0} skipped, ${d.fallback ?? 0} ensemble fallback). Weekly: ${w.created ?? 0} picks.`;
    await loadAll();
  } catch (e: any) { error.value = e.message; } finally { generating.value = false; }
}
async function redecide(d: any) {
  error.value = ''; message.value = '';
  try { await apiFetch(`/admin/ai/redecide/${d.matchId}`, { method: 'POST', body: JSON.stringify({ horizon: d.horizon || 'daily' }) }, 120000); message.value = `AI re-decided ${d.fixture}.`; await loadDecisions(); }
  catch (e: any) { error.value = e.message; }
}
onMounted(loadAll);
</script>

<template>
  <PageHeader title="AI Control" subtitle="The AI makes the final call on every daily and weekly prediction. It picks from the statistical model's priced candidates, using live form, head-to-head, odds movement and confirmed lineups.">
    <template #actions>
      <v-btn variant="tonal" :loading="testing" prepend-icon="mdi-connection" @click="test">Test connection</v-btn>
      <v-btn color="primary" :loading="generating" prepend-icon="mdi-robot" @click="generateToday">Generate today now</v-btn>
    </template>
  </PageHeader>

  <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4">{{ message }}</v-alert>
  <v-alert v-if="status && !status.configured" type="warning" variant="tonal" class="mb-4">OPENAI_API_KEY is not set on the backend. Predictions are using the statistical ensemble only.</v-alert>
  <v-alert v-if="status?.lastError" type="warning" variant="tonal" class="mb-4">Last AI error ({{ new Date(status.lastError.at).toLocaleString() }}): {{ status.lastError.message }}</v-alert>

  <v-row v-if="status">
    <v-col cols="12" sm="6" md="3"><v-card elevation="0" class="border rounded-lg pa-4"><div class="text-caption text-medium-emphasis">Model</div><div class="text-h6">{{ status.model }}</div><div class="text-caption">{{ status.configured ? `Key ${status.keyLast4}` : 'No key' }} · {{ status.enabled ? 'AI on' : 'AI off' }}</div></v-card></v-col>
    <v-col cols="12" sm="6" md="3"><v-card elevation="0" class="border rounded-lg pa-4"><div class="text-caption text-medium-emphasis">Matches decided (24h)</div><div class="text-h6">{{ count('selection','decided') }}</div><div class="text-caption">{{ count('selection','skipped') }} skipped · {{ count('selection','failed') }} failed</div></v-card></v-col>
    <v-col cols="12" sm="6" md="3"><v-card elevation="0" class="border rounded-lg pa-4"><div class="text-caption text-medium-emphasis">Picks published (24h)</div><div class="text-h6">{{ status.last24h.aiPredictions }} AI</div><div class="text-caption">{{ status.last24h.fallbackPredictions }} ensemble fallback · {{ count('lineup-check','decided') }} lineup checks</div></v-card></v-col>
    <v-col cols="12" sm="6" md="3"><v-card elevation="0" class="border rounded-lg pa-4"><div class="text-caption text-medium-emphasis">Tokens (24h)</div><div class="text-h6" style="font-size:1rem!important">{{ tokenLine }}</div><div class="text-caption">Use this to track OpenAI cost</div></v-card></v-col>
  </v-row>

  <v-row v-if="status?.performance?.length">
    <v-col v-for="p in status.performance" :key="p.engine" cols="12" md="6">
      <v-card elevation="0" class="border rounded-lg pa-4">
        <div class="text-caption text-medium-emphasis">Settled results: {{ p.engine === 'ai' ? 'AI-decided picks' : 'Ensemble-only picks' }}</div>
        <div class="text-h6">{{ p.winRate }}% win rate</div>
        <div class="text-caption">{{ p.won }} / {{ p.total }} won · profit {{ p.profit }} units</div>
      </v-card>
    </v-col>
  </v-row>

  <v-card elevation="0" class="border rounded-lg mt-4">
    <v-card-title>Settings</v-card-title>
    <v-card-text>
      <v-row>
        <v-col cols="12" md="4"><v-switch v-model="settings.enabled" color="primary" label="AI controls predictions" hide-details /></v-col>
        <v-col cols="12" md="4"><v-switch v-model="settings.respectSkips" color="primary" label="Publish nothing when AI says skip" hide-details /></v-col>
        <v-col cols="12" md="4"><v-switch v-model="settings.lineupCheckEnabled" color="primary" label="Pre-kickoff lineup check" hide-details /></v-col>
        <v-col cols="12" md="4"><v-text-field v-model="settings.aiModel" label="Model override (blank = OPENAI_MODEL)" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="settings.maxPicksPerMatch" type="number" min="1" max="3" label="Picks per match" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="settings.concurrency" type="number" min="1" max="16" label="Parallel AI calls" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="settings.maxMatchesPerRun" type="number" min="1" label="Max matches / run" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="settings.cacheHours" type="number" min="0" max="72" label="Re-use decision (hours)" variant="outlined" density="compact" /></v-col>
        <v-col cols="12" md="4"><v-text-field v-model="settings.maxProbabilityShift" type="number" step="0.01" min="0" max="0.3" label="Max AI probability shift vs model" hint="0.12 = AI can move a model probability by up to 12 points" persistent-hint variant="outlined" density="compact" /></v-col>
      </v-row>
    </v-card-text>
    <v-card-actions><v-spacer /><v-btn color="primary" :loading="saving" @click="save">Save settings</v-btn></v-card-actions>
  </v-card>

  <v-card elevation="0" class="border rounded-lg mt-4">
    <v-card-title class="d-flex align-center ga-3 flex-wrap">
      AI decision log
      <v-spacer />
      <v-select v-model="filter.kind" :items="[{title:'All kinds',value:''},{title:'Selections',value:'selection'},{title:'Lineup checks',value:'lineup-check'}]" density="compact" variant="outlined" hide-details style="max-width:180px" @update:model-value="loadDecisions" />
      <v-select v-model="filter.status" :items="[{title:'All statuses',value:''},'decided','skipped','failed']" density="compact" variant="outlined" hide-details style="max-width:180px" @update:model-value="loadDecisions" />
    </v-card-title>
    <v-table density="compact">
      <thead><tr><th>Time</th><th>Fixture</th><th>Kind</th><th>Status</th><th>Picks</th><th>AI summary</th><th></th></tr></thead>
      <tbody>
        <tr v-for="d in decisions" :key="d._id">
          <td class="text-no-wrap">{{ new Date(d.createdAt).toLocaleString() }}</td>
          <td>{{ d.fixture }}<div class="text-caption text-medium-emphasis">{{ d.horizon || '' }}</div></td>
          <td>{{ d.kind }}</td>
          <td><StatusChip :status="d.status" /></td>
          <td><div v-for="p in d.picks" :key="p.market" class="text-no-wrap">{{ p.market }} <v-chip size="x-small" :color="p.tier==='premium'?'purple':'default'" variant="tonal">{{ p.tier }}</v-chip> {{ Math.round((p.probability||0)*100) }}%</div></td>
          <td style="max-width:380px">{{ d.summary || d.error }}</td>
          <td><v-btn v-if="d.kind==='selection'" size="small" variant="text" @click="redecide(d)">Re-decide</v-btn></td>
        </tr>
        <tr v-if="!decisions.length"><td colspan="7" class="text-center text-medium-emphasis py-6">No AI decisions yet.</td></tr>
      </tbody>
    </v-table>
  </v-card>
</template>
