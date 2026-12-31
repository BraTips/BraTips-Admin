<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';
import StatCard from '@/components/shared/StatCard.vue';
import StatusChip from '@/components/shared/StatusChip.vue';

const form = ref<any>(null);
const savedMode = ref('off');
const lastRun = ref<any>(null);
const summary = ref<any>(null);
const bets = ref<any[]>([]);
const loading = ref(false);
const saving = ref(false);
const running = ref(false);
const message = ref('');
const error = ref('');

const modes = [
  { title: 'Off', value: 'off' },
  { title: 'Practice (virtual money)', value: 'practice' },
  { title: 'Practice + private Telegram alert', value: 'alert' }
];
const modeLabel = computed(() => ({ off: 'Off', practice: 'Practice', alert: 'Practice + alerts' })[savedMode.value] || savedMode.value);
const currency = computed(() => form.value?.currency || '');
const skipped = computed(() => Object.entries((lastRun.value?.skipped || {}) as Record<string, number>).sort((a, b) => b[1] - a[1]));

const money = (v: unknown) => Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v: unknown) => `${Number(v) > 0 ? '+' : ''}${money(v)}`;
const percent = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v}%`);
const when = (v: string) => new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

function applySettings(s: any) {
  savedMode.value = s.mode;
  lastRun.value = s.lastRun;
  // The API stores edge as a fraction; people read it as a percentage.
  form.value = { ...s, minEdge: Number((s.minEdge * 100).toFixed(2)), maxEdge: Number((s.maxEdge * 100).toFixed(2)) };
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [status, list] = await Promise.all([apiFetch('/admin/auto-bet/status'), apiFetch('/admin/auto-bet/bets?limit=200')]);
    applySettings(status.settings);
    summary.value = status.summary;
    bets.value = list;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

const NUMBERS = ['startBankroll', 'stakePct', 'maxStake', 'maxRiskPct', 'maxBetsPerDay', 'minOdds', 'maxOdds', 'maxOddsDropPct', 'minEdge', 'maxEdge'];

async function save() {
  message.value = '';
  error.value = '';
  const f = form.value;
  if (NUMBERS.some((k) => f[k] === '' || f[k] === null || !Number.isFinite(Number(f[k])))) {
    error.value = 'Fill in every number before saving.';
    return;
  }
  saving.value = true;
  try {
    const body: any = { mode: f.mode, currency: f.currency };
    for (const k of NUMBERS) body[k] = Number(f[k]);
    body.minEdge = Number((body.minEdge / 100).toFixed(4));
    body.maxEdge = Number((body.maxEdge / 100).toFixed(4));
    const chat = String(f.alertChatId || '').trim();
    if (chat) body.alertChatId = chat;
    await apiFetch('/admin/auto-bet/settings', { method: 'PUT', body: JSON.stringify(body) });
    await load();
    if (!error.value) message.value = `Settings saved. Mode: ${modeLabel.value}.`;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function runNow() {
  running.value = true;
  message.value = '';
  error.value = '';
  try {
    const r = await apiFetch('/admin/auto-bet/run', { method: 'POST', body: '{}' }, 120000);
    await load();
    if (!error.value) message.value = r.busy ? 'A check is already running.' : `Check finished: ${r.placed} practice bet${r.placed === 1 ? '' : 's'} recorded.`;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    running.value = false;
  }
}

onMounted(load);
</script>

<template>
  <PageHeader title="Practice Betting" subtitle="Tests your football picks with virtual money. No real bets are ever placed.">
    <template #actions>
      <v-btn variant="tonal" :loading="loading" prepend-icon="mdi-refresh" @click="load">Refresh</v-btn>
      <v-btn color="primary" :loading="running" :disabled="savedMode === 'off'" @click="runNow">Check matches now</v-btn>
    </template>
  </PageHeader>

  <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4">{{ message }}</v-alert>
  <v-alert v-if="form && savedMode === 'off'" type="info" variant="tonal" class="mb-4">Practice betting is off. Choose a mode under Settings and save to start.</v-alert>

  <template v-if="summary">
    <v-row>
      <v-col cols="12" sm="6" md="3"><StatCard label="Virtual balance" :value="`${money(summary.balance)} ${currency}`" :caption="`${money(summary.openStakes)} in open bets`" /></v-col>
      <v-col cols="12" sm="6" md="3"><StatCard label="Profit" :value="`${signed(summary.profit)} ${currency}`" :caption="`Return on stakes: ${percent(summary.roiPct)}`" /></v-col>
      <v-col cols="12" sm="6" md="3"><StatCard label="Settled bets" :value="summary.settled" :caption="`${summary.won} won · ${summary.lost} lost · ${summary.void} void`" /></v-col>
      <v-col cols="12" sm="6" md="3"><StatCard label="Versus closing odds" :value="percent(summary.avgClosingLineValuePct)" caption="Above 0% means you beat the final price" /></v-col>
    </v-row>
    <v-alert v-if="summary.note" type="warning" variant="tonal" density="compact" class="mt-4">{{ summary.note }}</v-alert>
  </template>

  <v-card v-if="form" elevation="0" class="border rounded-lg mt-4">
    <v-card-title>Settings</v-card-title>
    <v-card-text>
      <v-row>
        <v-col cols="12" md="4"><v-select v-model="form.mode" :items="modes" label="Mode" variant="outlined" density="compact" /></v-col>
        <v-col cols="12" md="4"><v-text-field v-model="form.alertChatId" label="Private Telegram chat ID" hint="Numbers only. Needed for alerts. Channels and groups are refused." persistent-hint variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="form.startBankroll" type="number" min="1" label="Starting balance" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="form.currency" label="Currency" variant="outlined" density="compact" /></v-col>

        <v-col cols="6" md="3"><v-text-field v-model="form.stakePct" type="number" step="0.1" min="0.1" max="5" label="Stake per bet (%)" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="3"><v-text-field v-model="form.maxStake" type="number" min="0.01" label="Largest stake" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="3"><v-text-field v-model="form.maxRiskPct" type="number" min="0.1" max="25" label="Daily risk limit (%)" hint="Today's losses plus open bets" persistent-hint variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="3"><v-text-field v-model="form.maxBetsPerDay" type="number" min="1" max="100" label="Bets per day" variant="outlined" density="compact" /></v-col>

        <v-col cols="6" md="2"><v-text-field v-model="form.minOdds" type="number" step="0.01" min="1.01" label="Lowest odds" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="form.maxOdds" type="number" step="0.01" min="1.01" label="Highest odds" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="form.minEdge" type="number" step="0.5" min="0" label="Lowest edge (%)" variant="outlined" density="compact" /></v-col>
        <v-col cols="6" md="2"><v-text-field v-model="form.maxEdge" type="number" step="0.5" min="0" label="Highest edge (%)" variant="outlined" density="compact" /></v-col>
        <v-col cols="12" md="4"><v-text-field v-model="form.maxOddsDropPct" type="number" step="0.5" min="0" max="50" label="Allowed odds drop (%)" hint="Skips the bet if odds fell further since the pick" persistent-hint variant="outlined" density="compact" /></v-col>
      </v-row>
    </v-card-text>
    <v-card-actions><v-spacer /><v-btn color="primary" :loading="saving" @click="save">Save settings</v-btn></v-card-actions>
  </v-card>

  <v-card v-if="lastRun?.at" elevation="0" class="border rounded-lg mt-4">
    <v-card-title>Last check</v-card-title>
    <v-card-text>
      <div class="mb-2">{{ when(lastRun.at) }} · {{ lastRun.placed }} recorded</div>
      <div v-if="skipped.length" class="d-flex flex-wrap ga-2">
        <v-chip v-for="[reason, n] in skipped" :key="reason" size="small" variant="tonal">{{ reason }}: {{ n }}</v-chip>
      </div>
      <div v-else class="text-medium-emphasis">No picks were skipped.</div>
    </v-card-text>
  </v-card>

  <v-card v-if="form" elevation="0" class="border rounded-lg mt-4">
    <v-card-title>Practice bets</v-card-title>
    <v-table density="compact">
      <thead><tr><th>Kickoff</th><th>Match</th><th>Pick</th><th>Odds</th><th>Closing</th><th>Edge</th><th>Stake</th><th>Status</th><th>Profit</th></tr></thead>
      <tbody>
        <tr v-for="b in bets" :key="b._id">
          <td class="text-no-wrap">{{ when(b.kickoff) }}</td>
          <td>{{ b.fixture }}<div class="text-caption text-medium-emphasis">{{ b.league }}</div></td>
          <td class="text-no-wrap">{{ b.prediction }}</td>
          <td>{{ Number(b.odds).toFixed(2) }}</td>
          <td>{{ b.closingOdds ? Number(b.closingOdds).toFixed(2) : '—' }}</td>
          <td>{{ (b.edge * 100).toFixed(1) }}%</td>
          <td class="text-no-wrap">{{ money(b.stake) }}</td>
          <td><StatusChip :status="b.status" :color-map="{ open: 'info' }" /><div v-if="b.alertError" class="text-caption text-error">Alert failed: {{ b.alertError }}</div></td>
          <td class="text-no-wrap">{{ b.status === 'open' ? '—' : signed(b.profit) }}</td>
        </tr>
        <tr v-if="!bets.length"><td colspan="9" class="text-center text-medium-emphasis py-6">No practice bets yet. Matches are checked 10 to 60 minutes before kickoff.</td></tr>
      </tbody>
    </v-table>
  </v-card>
</template>
