<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { apiFetch } from '@/utils/api';

type UserOpt = { _id: string; name: string; email: string };

const route = useRoute();
const audience = ref<'selected' | 'all' | 'role'>('selected');
const role = ref<'user' | 'tipster' | 'admin'>('user');
const onlyOptedIn = ref(true);
const selected = ref<UserOpt[]>([]);
const options = ref<UserOpt[]>([]);
const searching = ref(false);
const subject = ref('');
const message = ref('');
const testTo = ref('');

const audienceCount = ref<number | null>(null);
const sending = ref(false);
const testing = ref(false);
const confirm = ref(false);
const info = ref('');
const error = ref('');
const history = ref<any[]>([]);

const recipientsLabel = computed(() => {
  if (audience.value === 'selected') return `${selected.value.length} selected user${selected.value.length === 1 ? '' : 's'}`;
  if (audienceCount.value === null) return 'counting…';
  return `${audienceCount.value} user${audienceCount.value === 1 ? '' : 's'}`;
});
const canSend = computed(() => subject.value.trim().length >= 3 && message.value.trim().length > 0 &&
  (audience.value !== 'selected' || selected.value.length > 0) && (audience.value === 'selected' || (audienceCount.value ?? 0) > 0));

let searchTimer: number | undefined;
function onSearch(text: string) {
  window.clearTimeout(searchTimer);
  if (!text || text.length < 2) return;
  searchTimer = window.setTimeout(async () => {
    searching.value = true;
    try {
      const rows = await apiFetch(`/admin/users?limit=20&search=${encodeURIComponent(text)}`);
      options.value = [...selected.value, ...rows.filter((r: UserOpt) => !selected.value.some((s) => s._id === r._id))];
    } catch { /* keep previous options */ }
    finally { searching.value = false; }
  }, 250);
}

async function loadCount() {
  audienceCount.value = null;
  if (audience.value === 'selected') return;
  try {
    const q = new URLSearchParams({ audience: audience.value, onlyOptedIn: String(onlyOptedIn.value) });
    if (audience.value === 'role') q.set('role', role.value);
    audienceCount.value = (await apiFetch(`/admin/email/audience?${q}`)).count;
  } catch (e: any) { error.value = e.message; }
}
async function loadHistory() {
  try { history.value = await apiFetch('/admin/email/history'); } catch { /* optional */ }
}

function payload() {
  return {
    audience: audience.value,
    userIds: audience.value === 'selected' ? selected.value.map((u) => u._id) : undefined,
    role: audience.value === 'role' ? role.value : undefined,
    onlyOptedIn: onlyOptedIn.value,
    subject: subject.value.trim(),
    message: message.value.trim()
  };
}

async function sendTest() {
  testing.value = true; info.value = ''; error.value = '';
  try {
    await apiFetch('/admin/email/send', { method: 'POST', body: JSON.stringify({ ...payload(), audience: 'all', testTo: testTo.value.trim() }) }, 30000);
    info.value = `Test email sent to ${testTo.value}.`;
  } catch (e: any) { error.value = e.message; }
  finally { testing.value = false; }
}

async function send() {
  confirm.value = false; sending.value = true; info.value = ''; error.value = '';
  try {
    const r = await apiFetch('/admin/email/send', { method: 'POST', body: JSON.stringify(payload()) }, 60000);
    info.value = r.queued
      ? `Sending to ${r.total} users in the background. Check the history below for progress.`
      : `Done: ${r.sent} sent${r.failed ? `, ${r.failed} failed` : ''}.`;
    subject.value = ""; message.value = "";
    await loadHistory();
  } catch (e: any) { error.value = e.message; }
  finally { sending.value = false; }
}

watch([audience, role, onlyOptedIn], loadCount);
onMounted(() => {
  const q = route.query;
  if (typeof q.userId === 'string' && q.userId) {
    const u = { _id: q.userId, name: String(q.name || ''), email: String(q.email || '') };
    selected.value = [u]; options.value = [u];
  }
  loadCount(); loadHistory();
});
const statusColor = (s: string) => (s === 'done' ? 'success' : 'warning');
</script>

<template>
  <div>
    <v-breadcrumbs :items="['Dashboard', 'Users', 'Send email']" class="px-0" />
    <v-card elevation="0" border>
      <v-card-title>Send email to users</v-card-title>
      <v-card-subtitle>Messages are sent from your configured BraTipsters sender with the standard branded template.</v-card-subtitle>
      <v-card-text>
        <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
        <v-alert v-if="info" type="success" variant="tonal" class="mb-4">{{ info }}</v-alert>

        <div class="text-subtitle-2 mb-2">Who should receive it?</div>
        <v-btn-toggle v-model="audience" mandatory color="primary" variant="outlined" divided class="mb-4">
          <v-btn value="selected">Specific users</v-btn>
          <v-btn value="role">A group (by role)</v-btn>
          <v-btn value="all">All users</v-btn>
        </v-btn-toggle>

        <v-autocomplete
          v-if="audience === 'selected'"
          v-model="selected" :items="options" :loading="searching" item-title="email" return-object multiple chips closable-chips
          label="Search users by name or email" variant="outlined" no-filter hide-no-data
          @update:search="onSearch"
        >
          <template #item="{ props, item }">
            <v-list-item v-bind="props" :title="item.raw.name" :subtitle="item.raw.email" />
          </template>
        </v-autocomplete>

        <v-select v-if="audience === 'role'" v-model="role" :items="['user', 'tipster', 'admin']" label="Role" variant="outlined" class="mb-2" />

        <v-switch
          v-if="audience !== 'selected'" v-model="onlyOptedIn" color="primary" hide-details class="mb-2"
          label="Only users who opted in to updates (recommended for bulk emails)"
        />
        <div class="text-body-2 text-medium-emphasis mb-4">Will reach: <strong>{{ recipientsLabel }}</strong> (active accounts only)</div>

        <v-text-field v-model="subject" label="Subject" variant="outlined" counter="150" maxlength="150" class="mb-2" />
        <v-textarea
          v-model="message" label="Message" variant="outlined" rows="9" auto-grow
          hint="Plain text. Leave a blank line for a new paragraph. Use {name} to insert each person's first name. Links starting with https:// become clickable."
          persistent-hint
        />

        <v-divider class="my-5" />
        <div class="text-subtitle-2 mb-2">Send yourself a test first</div>
        <v-row>
          <v-col cols="12" md="8"><v-text-field v-model="testTo" label="Test recipient email" type="email" variant="outlined" hide-details /></v-col>
          <v-col cols="12" md="4" class="d-flex align-center">
            <v-btn variant="outlined" :loading="testing" :disabled="!testTo || subject.trim().length < 3 || !message.trim()" @click="sendTest">Send test</v-btn>
          </v-col>
        </v-row>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="primary" :loading="sending" :disabled="!canSend" @click="confirm = true">Send to {{ recipientsLabel }}</v-btn>
      </v-card-actions>
    </v-card>

    <v-card elevation="0" border class="mt-6">
      <v-card-title>Recent sends</v-card-title>
      <v-card-text>
        <v-table v-if="history.length" density="comfortable">
          <thead><tr><th>Date</th><th>Subject</th><th>Audience</th><th>Sent</th><th>Failed</th><th>Status</th></tr></thead>
          <tbody>
            <tr v-for="h in history" :key="h._id">
              <td>{{ new Date(h.createdAt).toLocaleString() }}</td>
              <td>{{ h.subject }}</td>
              <td class="text-capitalize">{{ h.audience }}{{ h.role ? ` (${h.role})` : '' }}</td>
              <td>{{ h.sent }} / {{ h.total }}</td>
              <td>{{ h.failed }}</td>
              <td><v-chip size="small" :color="statusColor(h.status)">{{ h.status }}</v-chip></td>
            </tr>
          </tbody>
        </v-table>
        <div v-else class="text-medium-emphasis">Nothing sent yet.</div>
        <v-btn variant="text" size="small" class="mt-2" @click="loadHistory">Refresh</v-btn>
      </v-card-text>
    </v-card>

    <v-dialog v-model="confirm" max-width="460">
      <v-card>
        <v-card-title>Send this email?</v-card-title>
        <v-card-text>
          “{{ subject }}” will be sent to <strong>{{ recipientsLabel }}</strong>. Emails cannot be recalled once sent.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirm = false">Cancel</v-btn>
          <v-btn color="primary" @click="send">Yes, send</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
