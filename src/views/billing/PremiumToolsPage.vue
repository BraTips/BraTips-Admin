<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';

const passData = ref<any>(null), passes = ref<any[]>([]), passesEnabled = ref(true);
const channel = ref({ premiumChannelEnabled: false, premiumChatId: '', premiumChannelName: 'BraTipsters Premium' });
const channelStatus = ref<any>(null), telegramConfigured = ref(false);
const busy = ref(''), message = ref(''), error = ref('');
const money = (n: any) => Number(n || 0).toFixed(2);

async function load() {
  error.value = '';
  try {
    passData.value = await apiFetch('/admin/billing/passes');
    passesEnabled.value = passData.value.settings?.passesEnabled ?? true;
    passes.value = (passData.value.settings?.passes || []).map((p: any) => ({ ...p }));
  } catch (e: any) { error.value = e.message; }
  try {
    const m = await apiFetch('/admin/marketing/status');
    telegramConfigured.value = Boolean(m.telegramConfigured);
    channel.value = { premiumChannelEnabled: Boolean(m.settings?.premiumChannelEnabled), premiumChatId: m.settings?.premiumChatId || '', premiumChannelName: m.settings?.premiumChannelName || 'BraTipsters Premium' };
    channelStatus.value = await apiFetch('/admin/marketing/premium-channel/status');
  } catch (e: any) { if (!error.value) error.value = e.message; }
}
async function act(key: string, fn: () => Promise<string>) {
  busy.value = key; message.value = ''; error.value = '';
  try { message.value = await fn(); } catch (e: any) { error.value = e.message; } finally { busy.value = ''; }
}
const addPass = () => passes.value.push({ days: 14, price: 60, label: '14-day pass', enabled: true });
const savePasses = () => act('passes', async () => {
  await apiFetch('/admin/billing/passes', { method: 'PUT', body: JSON.stringify({ passesEnabled: passesEnabled.value, passes: passes.value.map((p) => ({ days: Number(p.days), price: Number(p.price), label: p.label, enabled: Boolean(p.enabled) })) }) });
  await load(); return 'Pass prices saved. They show on the Premium page straight away.';
});
const saveChannel = () => act('channel', async () => {
  await apiFetch('/admin/marketing/settings', { method: 'PUT', body: JSON.stringify(channel.value) });
  return 'Premium channel settings saved.';
});
const connect = () => act('connect', async () => {
  const r = await apiFetch('/admin/marketing/premium-channel/connect', { method: 'POST', body: '{}' });
  channelStatus.value = await apiFetch('/admin/marketing/premium-channel/status');
  return `Bot connected. Telegram now sends join requests to ${r.url}.`;
});
const sweep = () => act('sweep', async () => {
  const r = await apiFetch('/admin/marketing/premium-channel/sweep', { method: 'POST', body: '{}' }, 120000);
  channelStatus.value = await apiFetch('/admin/marketing/premium-channel/status');
  return `${r.removed ?? 0} members without Premium removed.`;
});
onMounted(load);
</script>

<template>
  <PageHeader title="Premium" subtitle="Mobile money passes and the private Premium Telegram channel.">
    <template #actions><v-btn variant="outlined" @click="load">Refresh</v-btn></template>
  </PageHeader>

  <v-alert v-if="error" type="error" variant="tonal" class="mb-4" closable @click:close="error = ''">{{ error }}</v-alert>
  <v-alert v-if="message" type="success" variant="tonal" class="mb-4" closable @click:close="message = ''">{{ message }}</v-alert>

  <v-row dense>
    <v-col cols="12" lg="7">
      <div class="bt-panel mb-4">
        <div class="bt-panel-head"><h2>Premium passes</h2><v-switch v-model="passesEnabled" color="primary" label="Show on the Premium page" hide-details inset density="compact" /></div>
        <div class="bt-panel-body">
          <p class="text-body-2 text-medium-emphasis">One-off payments with mobile money or card that add days of Premium. Paystack charges in {{ passData?.currency || 'GHS' }}.<template v-if="passData && !passData.paystackConfigured"> Paystack is not configured yet: set PAYSTACK_SECRET_KEY on Render.</template></p>
          <div v-for="(p, i) in passes" :key="i" class="pt-pass">
            <v-text-field v-model="p.label" label="Name" density="compact" hide-details />
            <v-text-field v-model.number="p.days" type="number" label="Days" density="compact" hide-details />
            <v-text-field v-model.number="p.price" type="number" :label="`Price (${passData?.currency || 'GHS'})`" density="compact" hide-details />
            <v-switch v-model="p.enabled" color="primary" hide-details inset density="compact" :aria-label="`Offer ${p.label}`" />
            <v-btn icon="mdi-delete-outline" size="small" variant="text" :aria-label="`Remove ${p.label}`" @click="passes.splice(i, 1)" />
          </div>
          <div class="d-flex ga-2 mt-3">
            <v-btn variant="outlined" :disabled="passes.length >= 6" @click="addPass">Add pass</v-btn>
            <v-btn color="primary" :loading="busy === 'passes'" @click="savePasses">Save passes</v-btn>
          </div>
        </div>
      </div>

      <div class="bt-panel mb-4">
        <div class="bt-panel-head"><h2>Recent pass sales</h2>
          <span class="text-body-2 text-medium-emphasis">Last 30 days: <b v-for="t in passData?.last30Days || []" :key="t._id" class="mr-2">{{ t.count }}× {{ t._id }}d ({{ money(t.amount) }})</b></span>
        </div>
        <div v-for="r in passData?.recent || []" :key="r._id" class="bt-row">
          <div>{{ r.userId?.name || r.userId?.email || 'Member' }}<small>{{ r.days }}-day pass · {{ r.channel === 'mobile_money' ? 'Mobile money' : r.channel || 'Paystack' }} · {{ new Date(r.createdAt).toLocaleString() }}</small></div>
          <b class="bt-num">{{ r.currency }} {{ money(r.amount) }}</b>
        </div>
        <div v-if="!(passData?.recent || []).length" class="bt-panel-body text-medium-emphasis">No passes sold yet.</div>
      </div>
    </v-col>

    <v-col cols="12" lg="5">
      <div class="bt-panel mb-4">
        <div class="bt-panel-head"><h2>Premium Telegram channel</h2><span v-if="channelStatus" class="text-body-2"><b>{{ channelStatus.members }}</b> linked members</span></div>
        <div class="bt-panel-body pt-form">
          <v-alert v-if="!telegramConfigured" type="info" variant="tonal" density="compact">Set <b>TELEGRAM_BOT_TOKEN</b> on Render first (the same bot as your public channel works).</v-alert>
          <ol class="pt-steps text-body-2">
            <li>Create a private Telegram group or channel for Premium members.</li>
            <li>Add your bot as an admin with permission to invite users and ban users.</li>
            <li>Paste the chat id below (it starts with -100). Forward a message from the chat to <b>@userinfobot</b> to find it.</li>
            <li>Save, then press <b>Connect bot</b>.</li>
          </ol>
          <v-switch v-model="channel.premiumChannelEnabled" color="primary" label="Channel open to Premium members" hide-details inset />
          <v-text-field v-model="channel.premiumChatId" label="Chat id" placeholder="-1001234567890" density="compact" hide-details />
          <v-text-field v-model="channel.premiumChannelName" label="Name shown to members" density="compact" hide-details />
          <div class="d-flex ga-2 flex-wrap">
            <v-btn color="primary" :loading="busy === 'channel'" @click="saveChannel">Save</v-btn>
            <v-btn variant="outlined" :disabled="!telegramConfigured" :loading="busy === 'connect'" @click="connect">Connect bot</v-btn>
            <v-btn variant="text" :disabled="!telegramConfigured" :loading="busy === 'sweep'" @click="sweep">Remove lapsed members now</v-btn>
          </div>
          <div v-if="channelStatus?.webhook" class="text-body-2">
            <div class="d-flex align-center ga-2"><span :class="['bt-dot', channelStatus.webhook.url ? 'ok' : 'warn']"></span>{{ channelStatus.webhook.url ? 'Bot connected' : 'Bot not connected yet' }}</div>
            <small v-if="channelStatus.webhook.lastError" class="text-error">Last error: {{ channelStatus.webhook.lastError }}</small>
            <small v-if="channelStatus.webhook.error" class="text-medium-emphasis">{{ channelStatus.webhook.error }}</small>
          </div>
          <p class="text-body-2 text-medium-emphasis mb-0">Members tap <b>Join Premium Telegram</b> on the Premium page and are let in automatically if their Premium is active. Every hour, members whose Premium has ended are removed.</p>
        </div>
      </div>
    </v-col>
  </v-row>
</template>

<style scoped>
/* Stacked panels in one column: size to content instead of filling the row. */
.bt-panel { height: auto; }
.pt-pass { display: grid; grid-template-columns: 1.4fr .7fr .9fr auto auto; gap: 8px; align-items: center; margin-bottom: 8px; }
.pt-form { display: grid; gap: 12px; }
.pt-steps { margin: 0; padding-left: 18px; display: grid; gap: 4px; }
@media (max-width: 600px) { .pt-pass { grid-template-columns: 1fr 1fr; } }
</style>
