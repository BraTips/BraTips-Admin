<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';

const status = ref<any>(null), s = ref<any>({}), busy = ref(''), message = ref(''), error = ref('');
const kind = ref<'morning' | 'results' | 'bet'>('morning');
const preview = ref<{ telegram: string; whatsapp: string } | null>(null);
const copied = ref(false);
const hours = Array.from({ length: 24 }, (_, h) => ({ title: `${String(h).padStart(2, '0')}:00 GMT`, value: h }));
const telegramPlain = computed(() => (preview.value?.telegram || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
const publicSite = computed(() => (import.meta.env.VITE_PUBLIC_SITE_URL || 'https://bratipsters.com').replace(/\/$/, ''));

async function load() {
  error.value = ''; loadCodes();
  try { status.value = await apiFetch('/admin/marketing/status'); s.value = { ...status.value.settings }; } catch (e: any) { error.value = e.message; }
  await loadPreview();
}
async function loadPreview() {
  try { preview.value = await apiFetch(`/admin/marketing/preview/${kind.value}`); } catch (e: any) { preview.value = null; error.value = e.message; }
}
async function act(key: string, fn: () => Promise<string>) {
  busy.value = key; message.value = ''; error.value = '';
  try { message.value = await fn(); status.value = await apiFetch('/admin/marketing/status'); } catch (e: any) { error.value = e.message; } finally { busy.value = ''; }
}
const codes = ref<any[]>([]); const codeForm = ref({ bookmaker: 'SportyBet', code: '', label: '', url: '', note: '' });
async function loadCodes() { try { codes.value = (await apiFetch('/admin/engagement/booking-codes')).data || []; } catch { /* optional */ } }
const addCode = () => act('code', async () => { const b: any = { ...codeForm.value, code: codeForm.value.code.trim(), kind: 'bet-of-day' }; if (!b.url) delete b.url; if (!b.note) delete b.note; await apiFetch('/admin/engagement/booking-codes', { method: 'POST', body: JSON.stringify(b) }); codeForm.value.code = ''; codeForm.value.label = ''; codeForm.value.url = ''; codeForm.value.note = ''; await loadCodes(); await loadPreview(); return 'Booking code saved. It now shows on the Bet of the Day page and in the Telegram post.'; });
const removeCode = (id: string) => act('code', async () => { await apiFetch(`/admin/engagement/booking-codes/${id}`, { method: 'DELETE' }); await loadCodes(); await loadPreview(); return 'Booking code removed.'; });
const hlMatch = ref(''); const hlUrl = ref('');
const setHighlight = () => act('hl', async () => { await apiFetch(`/admin/engagement/highlights/${hlMatch.value.trim()}`, { method: 'PUT', body: JSON.stringify({ url: hlUrl.value.trim() || null }) }); return hlUrl.value.trim() ? 'Highlight clip saved.' : 'Highlight clip removed.'; });
const runHighlights = () => act('hlrun', async () => { const r = await apiFetch('/admin/engagement/highlights/run', { method: 'POST', body: '{}' }); return r?.skipped ? 'Clip search is not set up yet. Add YOUTUBE_API_KEY and HIGHLIGHT_CHANNEL_IDS on the backend.' : `Checked recent matches. ${r?.found ?? 0} clips found.`; });
const save = () => act('save', async () => {
  const body = { telegramEnabled: s.value.telegramEnabled, telegramChannel: s.value.telegramChannel || '', morningHourUtc: Number(s.value.morningHourUtc), resultsHourUtc: Number(s.value.resultsHourUtc), morningPickCount: Number(s.value.morningPickCount), streakThreshold: Number(s.value.streakThreshold), digestEnabled: s.value.digestEnabled, digestHourUtc: Number(s.value.digestHourUtc), remindersEnabled: s.value.remindersEnabled, telegramLiveEnabled: !!s.value.telegramLiveEnabled, liveLeagues: s.value.liveLeagues || '', telegramPublicUrl: s.value.telegramPublicUrl || '', whatsappChannelUrl: s.value.whatsappChannelUrl || '', weeklyRecapEnabled: s.value.weeklyRecapEnabled !== false };
  s.value = await apiFetch('/admin/marketing/settings', { method: 'PUT', body: JSON.stringify(body) });
  return 'Marketing settings saved.';
});
const testTelegram = () => act('test', async () => { await apiFetch('/admin/marketing/test-telegram', { method: 'POST', body: '{}' }); return 'Test message posted to your Telegram channel.'; });
const send = (k: string) => act(k, async () => {
  const r = await apiFetch(`/admin/marketing/send/${k}`, { method: 'POST', body: '{}' }, 120000);
  if (r?.sent === false) throw new Error(r.reason || 'Nothing was sent.');
  return k === 'digest' ? `Morning email sent to ${r.sent ?? 0} subscribers.` : k === 'reminders' ? `${r.sent ?? 0} expiry reminders sent.` : k === 'streaks' ? `${r.sent ?? 0} streak posts sent.` : `${k === 'morning' ? 'Morning picks' : k === 'bet' ? 'Bet of the Day' : 'Results'} posted to Telegram.`;
});
async function copyWhatsApp() {
  try { await navigator.clipboard.writeText(preview.value?.whatsapp || ''); copied.value = true; setTimeout(() => (copied.value = false), 2000); } catch { error.value = 'Copy failed. Select the text and copy it manually.'; }
}
onMounted(load);
</script>

<template>
  <PageHeader title="Marketing" subtitle="The site promotes itself: daily Telegram posts, a ready-to-paste WhatsApp version, referrals, the morning email and search previews. All posts include the 18+ and responsible-gambling line.">
    <template #actions><v-btn variant="outlined" @click="load">Refresh</v-btn></template>
  </PageHeader>

  <v-alert v-if="error" type="error" variant="tonal" class="mb-4" closable @click:close="error = ''">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4" closable @click:close="message = ''">{{ message }}</v-alert>
  <v-alert v-if="status && !status.telegramConfigured" type="info" variant="tonal" class="mb-4">
    To post to Telegram: create a bot with <b>@BotFather</b>, add <b>TELEGRAM_BOT_TOKEN</b> to the backend environment on Render, make the bot an admin of your channel, then enter the channel below (for example <b>@bratipsters</b>).
  </v-alert>

  <v-row dense>
    <v-col cols="12" lg="7">
      <div class="bt-panel mb-4">
        <div class="bt-panel-head"><h2>Booking codes for today</h2></div>
        <div class="bt-panel-body">
          <p class="text-caption text-medium-emphasis mb-3">Build today's Bet of the Day slip in the SportyBet app, copy its booking code and paste it here. It appears on the website and in the Telegram post. Codes are not created or fetched automatically.</p>
          <v-row dense>
            <v-col cols="6" md="2"><v-text-field v-model="codeForm.bookmaker" label="Bookmaker" variant="outlined" density="compact" hide-details /></v-col>
            <v-col cols="6" md="2"><v-text-field v-model="codeForm.code" label="Code" placeholder="AB12CD" variant="outlined" density="compact" hide-details /></v-col>
            <v-col cols="6" md="2"><v-text-field v-model="codeForm.label" label="Label (optional)" placeholder="Ghana" variant="outlined" density="compact" hide-details /></v-col>
            <v-col cols="6" md="3"><v-text-field v-model="codeForm.url" label="Link (optional)" variant="outlined" density="compact" hide-details /></v-col>
            <v-col cols="12" md="3"><v-btn color="primary" variant="flat" block :loading="busy === 'code'" :disabled="codeForm.code.trim().length < 4" @click="addCode">Add code</v-btn></v-col>
          </v-row>
          <div v-if="codes.length" class="d-flex flex-wrap ga-2 mt-3">
            <v-chip v-for="c in codes" :key="c._id" closable @click:close="removeCode(c._id)">{{ c.bookmaker }} · {{ c.code }}<span v-if="c.label"> · {{ c.label }}</span></v-chip>
          </div>
        </div>
      </div>
      <div class="bt-panel">
        <div class="bt-panel-head">
          <h2>Today's posts</h2>
          <v-btn-toggle v-model="kind" mandatory density="compact" variant="outlined" divided @update:model-value="loadPreview">
            <v-btn value="morning">Morning picks</v-btn><v-btn value="bet">Bet of the Day</v-btn><v-btn value="results">Evening results</v-btn>
          </v-btn-toggle>
        </div>
        <div class="bt-panel-body">
          <v-row dense>
            <v-col cols="12" md="6">
              <div class="d-flex align-center justify-space-between mb-2"><b>Telegram</b><v-btn size="small" color="primary" variant="flat" :loading="busy === kind" :disabled="!status?.telegramConfigured || !s.telegramChannel" @click="send(kind)">Post now</v-btn></div>
              <pre class="bt-mono-block">{{ telegramPlain || 'Loading preview…' }}</pre>
            </v-col>
            <v-col cols="12" md="6">
              <div class="d-flex align-center justify-space-between mb-2"><b>WhatsApp</b><v-btn size="small" variant="outlined" :disabled="!preview" @click="copyWhatsApp">{{ copied ? 'Copied' : 'Copy text' }}</v-btn></div>
              <pre class="bt-mono-block">{{ preview?.whatsapp || 'Loading preview…' }}</pre>
              <p class="text-caption text-medium-emphasis mt-2 mb-0">WhatsApp Channels can't be posted to automatically. Copy this and paste it into your channel or status.</p>
            </v-col>
          </v-row>
        </div>
      </div>
    </v-col>

    <v-col cols="12" lg="5">
      <div class="bt-panel">
        <div class="bt-panel-head"><h2>Automation</h2><v-btn size="small" color="primary" variant="flat" :loading="busy === 'save'" @click="save">Save</v-btn></div>
        <div class="bt-panel-body">
          <v-switch v-model="s.telegramEnabled" color="primary" label="Post to Telegram automatically" hide-details density="compact" />
          <div class="d-flex ga-2 align-center mt-2">
            <v-text-field v-model="s.telegramChannel" label="Telegram channel" placeholder="@bratipsters" variant="outlined" density="compact" hide-details />
            <v-btn variant="outlined" :loading="busy === 'test'" :disabled="!status?.telegramConfigured" @click="testTelegram">Test</v-btn>
          </div>
          <v-row dense class="mt-3">
            <v-col cols="6"><v-select v-model="s.morningHourUtc" :items="hours" label="Morning picks at" variant="outlined" density="compact" hide-details /></v-col>
            <v-col cols="6"><v-select v-model="s.resultsHourUtc" :items="hours" label="Results at" variant="outlined" density="compact" hide-details /></v-col>
            <v-col cols="6"><v-text-field v-model="s.morningPickCount" type="number" min="1" max="10" label="Picks per post" variant="outlined" density="compact" hide-details /></v-col>
            <v-col cols="6"><v-text-field v-model="s.streakThreshold" type="number" min="3" max="20" label="Announce streaks from" suffix="wins" variant="outlined" density="compact" hide-details /></v-col>
          </v-row>
          <v-divider class="my-4" />
          <v-switch v-model="s.digestEnabled" color="primary" label="Send the morning email" hide-details density="compact" />
          <v-select v-model="s.digestHourUtc" :items="hours" label="Morning email at" variant="outlined" density="compact" hide-details class="mt-2" />
          <p class="text-caption text-medium-emphasis mt-2 mb-0">Only members who opted in get it ({{ status?.digest?.optedIn ?? 0 }} of {{ status?.digest?.users ?? 0 }}). Every email has an unsubscribe link.</p>
          <v-divider class="my-4" />
          <v-switch v-model="s.remindersEnabled" color="primary" label="Remind members before Premium expires" hide-details density="compact" />
          <p class="text-caption text-medium-emphasis mt-1 mb-0">For mobile money payers and referral bonus days, which don't renew by themselves.</p>
          <v-divider class="my-4" />
          <v-switch v-model="s.telegramLiveEnabled" color="primary" label="Post live goals and full-time scores to Telegram" hide-details density="compact" />
          <v-text-field v-model="s.liveLeagues" label="Only these leagues (optional)" placeholder="Premier League, La Liga" variant="outlined" density="compact" hide-details class="mt-2" />
          <p class="text-caption text-medium-emphasis mt-1 mb-0">Leave empty to post every league we track. Needs the Telegram channel above.</p>
          <v-text-field v-model="s.telegramPublicUrl" label="Public Telegram link" placeholder="https://t.me/bratipsters" variant="outlined" density="compact" hide-details class="mt-3" />
          <v-text-field v-model="s.whatsappChannelUrl" label="WhatsApp channel link" placeholder="https://whatsapp.com/channel/..." variant="outlined" density="compact" hide-details class="mt-2" />
          <p class="text-caption text-medium-emphasis mt-1 mb-0">Shown as join buttons on the home page. WhatsApp has no posting API, so paste the WhatsApp text from the previews above.</p>
          <v-divider class="my-4" />
          <v-switch v-model="s.weeklyRecapEnabled" color="primary" label="Send the Sunday weekly recap email" hide-details density="compact" />
          <p class="text-caption text-medium-emphasis mt-1 mb-0">Only members who opted in to emails get it. Every email has an unsubscribe link.</p>
          <v-divider class="my-4" />
          <b class="text-body-2">Match highlight clip</b>
          <p class="text-caption text-medium-emphasis mt-1">Clips are found automatically from official channels. To set one by hand, paste the match ID and a YouTube link. Leave the link empty to remove it.</p>
          <v-text-field v-model="hlMatch" label="Match ID" variant="outlined" density="compact" hide-details />
          <v-text-field v-model="hlUrl" label="YouTube link" placeholder="https://www.youtube.com/watch?v=..." variant="outlined" density="compact" hide-details class="mt-2" />
          <div class="d-flex ga-2 mt-2">
            <v-btn variant="outlined" :loading="busy === 'hl'" :disabled="!/^[a-f\d]{24}$/i.test(hlMatch.trim())" @click="setHighlight">Save clip</v-btn>
            <v-btn variant="text" :loading="busy === 'hlrun'" @click="runHighlights">Search for clips now</v-btn>
          </div>
        </div>
      </div>
    </v-col>

    <v-col cols="12" md="6" lg="4">
      <div class="bt-panel">
        <div class="bt-panel-head"><h2>Referrals</h2></div>
        <div class="bt-panel-body">
          <div class="ref-grid">
            <div><span class="bt-num">{{ status?.referrals?.rewarded ?? 0 }}</span><small>rewarded</small></div>
            <div><span class="bt-num">{{ status?.referrals?.pending ?? 0 }}</span><small>joined, not paid</small></div>
            <div><span class="bt-num">{{ status?.referrals?.capped ?? 0 }}</span><small>over monthly cap</small></div>
          </div>
          <p class="text-caption text-medium-emphasis mt-3 mb-2">Both people get 7 days of Premium when the invited friend makes their first payment. One person can earn at most 20 rewards in 30 days.</p>
        </div>
        <div v-for="t in status?.referrals?.top || []" :key="t._id" class="bt-row">
          <span>{{ t.name || 'Member' }}<small>{{ t.email }}</small></span>
          <span class="text-body-2">{{ t.rewarded }} of {{ t.invited }}</span>
        </div>
        <div v-if="!(status?.referrals?.top || []).length" class="bt-row text-medium-emphasis">No referrals in the last 30 days.</div>
      </div>
    </v-col>

    <v-col cols="12" md="6" lg="4">
      <div class="bt-panel">
        <div class="bt-panel-head"><h2>Run now</h2></div>
        <div class="bt-panel-body d-flex flex-column ga-2">
          <v-btn variant="outlined" block :loading="busy === 'streaks'" :disabled="!status?.telegramConfigured" @click="send('streaks')">Post winning streaks</v-btn>
          <v-btn variant="outlined" block :loading="busy === 'digest'" @click="send('digest')">Send today's morning email</v-btn>
          <v-btn variant="outlined" block :loading="busy === 'reminders'" @click="send('reminders')">Send expiry reminders</v-btn>
          <p class="text-caption text-medium-emphasis mb-0">These also run on their own every day. Nothing is sent twice to the same person for the same day.</p>
        </div>
      </div>
    </v-col>

    <v-col cols="12" lg="4">
      <div class="bt-panel">
        <div class="bt-panel-head"><h2>Search previews</h2></div>
        <div class="bt-panel-body">
          <p class="text-body-2 mb-3">Every match with a pick gets its own preview page that Google can index, listed in your sitemap.</p>
          <div class="d-flex flex-column ga-2">
            <v-btn variant="outlined" block :href="`${publicSite}/preview`" target="_blank">Open match previews</v-btn>
            <v-btn variant="outlined" block :href="`${publicSite}/sitemap.xml`" target="_blank">Open sitemap</v-btn>
          </div>
          <p class="text-caption text-medium-emphasis mt-3 mb-0">Submit the sitemap once in Google Search Console to speed up indexing.</p>
        </div>
      </div>
    </v-col>

    <v-col cols="12">
      <div class="bt-panel">
        <div class="bt-panel-head"><h2>Activity log</h2></div>
        <v-table density="comfortable">
          <thead><tr><th>Time</th><th>Type</th><th>Channel</th><th>Result</th><th>Details</th></tr></thead>
          <tbody>
            <tr v-for="p in status?.posts || []" :key="p._id">
              <td class="text-no-wrap">{{ new Date(p.updatedAt || p.createdAt).toLocaleString() }}</td>
              <td class="text-capitalize">{{ p.kind }}</td>
              <td class="text-capitalize">{{ p.channel }}</td>
              <td><v-chip size="small" :color="p.status === 'sent' ? 'success' : p.status === 'failed' ? 'error' : 'default'" variant="tonal">{{ p.status }}</v-chip></td>
              <td class="text-medium-emphasis" style="max-width:420px">{{ p.error || (p.recipients != null ? `${p.recipients} recipient${p.recipients === 1 ? '' : 's'}` : '') }}</td>
            </tr>
            <tr v-if="!(status?.posts || []).length"><td colspan="5" class="text-center text-medium-emphasis py-6">Nothing posted yet.</td></tr>
          </tbody>
        </v-table>
      </div>
    </v-col>
  </v-row>
</template>

<style scoped>
.ref-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.ref-grid > div { display: flex; flex-direction: column; padding: 10px 12px; border-radius: 12px; background: var(--surface-2); }
.ref-grid .bt-num { font-size: 28px; }
.ref-grid small { color: var(--muted); font-size: 12px; }
</style>
