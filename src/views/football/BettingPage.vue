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

// Live betting (real money)
const liveConfigured = ref(false);
const liveSummary = ref<any>(null);
const unconfirmed = ref(0);
const stopped = ref('');
const account = ref<any>(null);
const checking = ref(false);
const dialog = ref(false);
const going = ref(false);
const stopping = ref(false);
const dialogError = ref('');
const live = ref({ maxStake: '', maxDailyRisk: '', confirm: '' });
const isLive = computed(() => savedMode.value === 'live');
const liveReady = computed(() => live.value.confirm === 'LIVE' && Number(live.value.maxStake) > 0 && Number(live.value.maxDailyRisk) >= Number(live.value.maxStake));

const modes = [
  { title: 'Off', value: 'off' },
  { title: 'Practice (virtual money)', value: 'practice' },
  { title: 'Practice + private Telegram alert', value: 'alert' }
];
const modeLabel = computed(() => ({ off: 'Off', practice: 'Practice', alert: 'Practice + alerts', live: 'LIVE' })[savedMode.value] || savedMode.value);
const currency = computed(() => form.value?.currency || '');
const skipped = computed(() => Object.entries((lastRun.value?.skipped || {}) as Record<string, number>).sort((a, b) => b[1] - a[1]));

const money = (v: unknown) => Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v: unknown) => `${Number(v) > 0 ? '+' : ''}${money(v)}`;
const percent = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v}%`);
const when = (v: string) => new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

function applySettings(s: any) {
  savedMode.value = s.mode;
  lastRun.value = s.lastRun;
  stopped.value = s.mode === 'off' && s.stoppedReason ? s.stoppedReason : '';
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
    liveSummary.value = status.liveSummary;
    liveConfigured.value = Boolean(status.liveConfigured);
    unconfirmed.value = status.unconfirmed || 0;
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
    const body: any = { currency: f.currency };
    // While live, saving other settings must not switch the mode.
    if (!isLive.value) body.mode = f.mode;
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

async function checkAccount() {
  checking.value = true;
  account.value = null;
  try {
    account.value = await apiFetch('/admin/auto-bet/live-check', {}, 45000);
  } catch (e: any) {
    account.value = { ok: false, error: e.message };
  } finally {
    checking.value = false;
  }
}

function openLive() {
  live.value = { maxStake: String(form.value?.liveMaxStake || ''), maxDailyRisk: String(form.value?.liveMaxDailyRisk || ''), confirm: '' };
  dialogError.value = '';
  dialog.value = true;
}

async function goLive() {
  going.value = true;
  dialogError.value = '';
  message.value = '';
  try {
    await apiFetch(
      '/admin/auto-bet/live',
      { method: 'POST', body: JSON.stringify({ confirm: live.value.confirm, currency: account.value.currency, maxStake: Number(live.value.maxStake), maxDailyRisk: Number(live.value.maxDailyRisk) }) },
      45000
    );
    dialog.value = false;
    await load();
  } catch (e: any) {
    dialogError.value = e.message;
  } finally {
    going.value = false;
  }
}

async function stop() {
  stopping.value = true;
  message.value = '';
  error.value = '';
  try {
    await apiFetch('/admin/auto-bet/stop', { method: 'POST', body: '{}' });
    await load();
    if (!error.value) message.value = 'Live betting stopped. Bets already placed stay open on Pinnacle until their matches finish.';
  } catch (e: any) {
    error.value = `Could not stop live betting: ${e.message}`;
  } finally {
    stopping.value = false;
  }
}

async function runNow() {
  running.value = true;
  message.value = '';
  error.value = '';
  try {
    const r = await apiFetch('/admin/auto-bet/run', { method: 'POST', body: '{}' }, 120000);
    await load();
    if (!error.value) message.value = r.busy ? 'A check is already running.' : `Check finished: ${r.placed} ${isLive.value ? 'real' : 'practice'} bet${r.placed === 1 ? '' : 's'} ${isLive.value ? 'placed' : 'recorded'}.`;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    running.value = false;
  }
}

onMounted(load);
</script>

<template>
  <PageHeader title="Betting" subtitle="Test your football picks with virtual money, then switch to real bets on Pinnacle once your API access is approved.">
    <template #actions>
      <v-btn variant="tonal" :loading="loading" prepend-icon="mdi-refresh" @click="load">Refresh</v-btn>
      <v-btn color="primary" :loading="running" :disabled="savedMode === 'off'" @click="runNow">{{ isLive ? 'Check and place real bets now' : 'Check matches now' }}</v-btn>
    </template>
  </PageHeader>

  <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4">{{ message }}</v-alert>
  <v-alert v-if="isLive" type="error" variant="flat" class="mb-4">
    <div class="d-flex flex-wrap align-center ga-3">
      <div>
        <div class="font-weight-bold">LIVE: betting with real money on Pinnacle</div>
        <div>Up to {{ money(form.liveMaxStake) }} {{ form.liveCurrency }} per bet and {{ money(form.liveMaxDailyRisk) }} {{ form.liveCurrency }} at risk per day.</div>
      </div>
      <v-spacer />
      <v-btn variant="flat" class="stop-live" :loading="stopping" @click="stop">Stop live betting</v-btn>
    </div>
  </v-alert>
  <v-alert v-if="stopped" type="warning" variant="tonal" class="mb-4">Live betting switched itself off: {{ stopped }}</v-alert>
  <v-alert v-if="unconfirmed" type="warning" variant="tonal" class="mb-4">{{ unconfirmed }} real bet{{ unconfirmed === 1 ? ' is' : 's are' }} waiting for confirmation from Pinnacle. No new real bets are placed until this is settled.</v-alert>
  <v-alert v-if="form && savedMode === 'off'" type="info" variant="tonal" class="mb-4">Betting is off. Choose a mode under Settings and save to start.</v-alert>

  <template v-if="summary">
    <v-row>
      <v-col cols="12" sm="6" md="3"><StatCard label="Virtual balance" :value="`${money(summary.balance)} ${currency}`" :caption="`${money(summary.openStakes)} in open bets`" /></v-col>
      <v-col cols="12" sm="6" md="3"><StatCard label="Practice profit" :value="`${signed(summary.profit)} ${currency}`" :caption="`Return on stakes: ${percent(summary.roiPct)}`" /></v-col>
      <v-col cols="12" sm="6" md="3"><StatCard label="Settled practice bets" :value="summary.settled" :caption="`${summary.won} won · ${summary.lost} lost · ${summary.void} void`" /></v-col>
      <v-col cols="12" sm="6" md="3"><StatCard label="Versus closing odds" :value="percent(summary.avgClosingLineValuePct)" caption="Above 0% means you beat the final price" /></v-col>
    </v-row>
    <v-alert v-if="summary.note" type="warning" variant="tonal" density="compact" class="mt-4">{{ summary.note }}</v-alert>
  </template>

  <v-card v-if="form" elevation="0" class="border rounded-lg mt-4">
    <v-card-title>Live betting (real money)</v-card-title>
    <v-card-text>
      <div v-if="liveSummary && (liveSummary.settled || liveSummary.openStakes)" class="mb-4">
        Real results: <strong>{{ signed(liveSummary.profit) }} {{ form.liveCurrency }}</strong> · {{ liveSummary.won }} won · {{ liveSummary.lost }} lost · {{ liveSummary.void }} void · {{ money(liveSummary.openStakes) }} in open bets
      </div>
      <template v-if="!liveConfigured">
        <p class="mb-1">Locked. To unlock it after Pinnacle approves your API access:</p>
        <ol class="pl-5">
          <li>In Render, open the backend service and go to Environment.</li>
          <li>Add <code>PINNACLE_USERNAME</code> and <code>PINNACLE_PASSWORD</code>, then save and let it redeploy.</li>
          <li>Come back here and refresh.</li>
        </ol>
      </template>
      <template v-else>
        <div class="d-flex flex-wrap align-center ga-3">
          <v-btn variant="tonal" :loading="checking" @click="checkAccount">Check Pinnacle account</v-btn>
          <v-btn v-if="!isLive" color="error" :disabled="!account?.ok" @click="openLive">Switch to live</v-btn>
          <span v-if="account?.ok">Connected. Available: <strong>{{ money(account.available) }} {{ account.currency }}</strong></span>
          <span v-else-if="account" class="text-error">{{ account.error }}</span>
          <span v-else-if="!isLive" class="text-medium-emphasis">Check the account first. This places no bets.</span>
        </div>
      </template>
    </v-card-text>
  </v-card>

  <v-dialog v-model="dialog" max-width="520" :persistent="going">
    <v-card v-if="account?.ok">
      <v-card-title>Bet with real money?</v-card-title>
      <v-card-text>
        <p>The system will place bets on Pinnacle by itself, using your {{ money(account.available) }} {{ account.currency }}. Placed bets can't be undone, and you can lose this money.</p>
        <v-alert v-if="summary" :type="summary.note || summary.profit <= 0 ? 'warning' : 'info'" variant="tonal" density="compact" class="my-4">
          Practice so far: {{ summary.settled }} settled bets, {{ percent(summary.roiPct) }} return. {{ summary.note }}
        </v-alert>
        <v-text-field v-model="live.maxStake" type="number" min="0.01" :label="`Largest stake per bet (${account.currency})`" variant="outlined" density="compact" class="mb-2" />
        <v-text-field v-model="live.maxDailyRisk" type="number" min="0.01" :label="`Most to risk per day (${account.currency})`" hint="Today's losses plus open bets" persistent-hint variant="outlined" density="compact" class="mb-2" />
        <v-text-field v-model="live.confirm" label="Type LIVE to confirm" autocomplete="off" variant="outlined" density="compact" />
        <v-alert v-if="dialogError" type="error" variant="tonal" density="compact">{{ dialogError }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn :disabled="going" @click="dialog = false">Cancel</v-btn>
        <v-btn color="error" variant="flat" :loading="going" :disabled="!liveReady" @click="goLive">Start real betting</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-card v-if="form" elevation="0" class="border rounded-lg mt-4">
    <v-card-title>Settings</v-card-title>
    <v-card-text>
      <v-row>
        <v-col cols="12" md="4"><v-select v-if="!isLive" v-model="form.mode" :items="modes" label="Mode" variant="outlined" density="compact" /><v-text-field v-else model-value="LIVE (real money)" label="Mode" readonly hint="Use Stop live betting to change this" persistent-hint variant="outlined" density="compact" /></v-col>
        <v-col cols="12" md="4"><v-text-field v-model="form.alertChatId" label="Private Telegram chat ID" hint="Numbers only. Also used for live betting messages. Channels and groups are refused." persistent-hint variant="outlined" density="compact" /></v-col>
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
      <div class="mb-2">{{ when(lastRun.at) }} · {{ lastRun.placed }} bet{{ lastRun.placed === 1 ? '' : 's' }}</div>
      <div v-if="skipped.length" class="d-flex flex-wrap ga-2">
        <v-chip v-for="[reason, n] in skipped" :key="reason" size="small" variant="tonal">{{ reason }}: {{ n }}</v-chip>
      </div>
      <div v-else class="text-medium-emphasis">No picks were skipped.</div>
    </v-card-text>
  </v-card>

  <v-card v-if="form" elevation="0" class="border rounded-lg mt-4">
    <v-card-title>Bets</v-card-title>
    <v-table density="compact">
      <thead><tr><th>Type</th><th>Kickoff</th><th>Match</th><th>Pick</th><th>Odds</th><th>Closing</th><th>Edge</th><th>Stake</th><th>Status</th><th>Profit</th></tr></thead>
      <tbody>
        <tr v-for="b in bets" :key="b._id">
          <td><v-chip size="small" label variant="tonal" :color="b.real ? 'error' : 'secondary'">{{ b.real ? 'Real' : 'Practice' }}</v-chip></td>
          <td class="text-no-wrap">{{ when(b.kickoff) }}</td>
          <td>{{ b.fixture }}<div class="text-caption text-medium-emphasis">{{ b.league }}</div></td>
          <td class="text-no-wrap">{{ b.prediction }}</td>
          <td>{{ Number(b.odds).toFixed(2) }}</td>
          <td>{{ b.closingOdds ? Number(b.closingOdds).toFixed(2) : '—' }}</td>
          <td>{{ (b.edge * 100).toFixed(1) }}%</td>
          <td class="text-no-wrap">{{ money(b.stake) }} {{ b.currency }}</td>
          <td><StatusChip :status="b.status" :color-map="{ open: 'info', placing: 'warning' }" /><div v-if="b.errorCode" class="text-caption text-medium-emphasis">{{ b.errorCode }}</div><div v-if="b.alertError" class="text-caption text-error">Alert failed: {{ b.alertError }}</div></td>
          <td class="text-no-wrap">{{ ['open', 'placing', 'rejected'].includes(b.status) ? '—' : signed(b.profit) }}</td>
        </tr>
        <tr v-if="!bets.length"><td colspan="10" class="text-center text-medium-emphasis py-6">No bets yet. Matches are checked 10 to 60 minutes before kickoff.</td></tr>
      </tbody>
    </v-table>
  </v-card>
</template>

<style scoped>
.stop-live {
  background: #fff !important;
  color: #b3122e !important;
}
</style>
