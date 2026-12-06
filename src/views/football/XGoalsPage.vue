<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiFetch } from '@/utils/api';
import PageHeader from '@/components/shared/PageHeader.vue';

const fixtures = ref<any[]>([]);
const selected = ref('');
const fixture = ref<any>(null);
const loading = ref(false);
const error = ref('');
const showRaw = ref(false);

const unwrap = (r: any) => (r && r.data && !Array.isArray(r.data) && (r.data.id || r.data.participants) ? r.data : r);

async function loadFixtures() {
  try {
    const d = await apiFetch('/admin/providers/fixtures');
    const list = Array.isArray(d?.data) ? d.data : Array.isArray(d) ? d : [];
    fixtures.value = list.filter((f: any) => f.state?.short_name !== 'NS');
    if (!fixtures.value.length) fixtures.value = list;
    if (fixtures.value[0]) selected.value = String(fixtures.value[0].id);
  } catch (e: any) { error.value = e.message; }
}
async function loadStats() {
  if (!selected.value) return;
  loading.value = true; error.value = '';
  try { fixture.value = unwrap(await apiFetch(`/admin/providers/xgoals/${encodeURIComponent(selected.value)}`)); }
  catch (e: any) { error.value = e.message; fixture.value = null; }
  finally { loading.value = false; }
}
onMounted(async () => { await loadFixtures(); await loadStats(); });

const fixtureOptions = computed(() => fixtures.value.map((f: any) => ({ title: `${f.name} · ${f.league?.name || ''}`, value: String(f.id) })));
const side = (loc: string) => (fixture.value?.participants || []).find((p: any) => p.meta?.location === loc);
const home = computed(() => side('home'));
const away = computed(() => side('away'));
const score = (p: any) => (fixture.value?.scores || []).find((s: any) => s.participant_id === p?.id)?.score?.goals;

/** Team statistics from the match summary, aligned home vs away by stat name. */
const rows = computed(() => {
  const stats: any[] = fixture.value?.statistics || [];
  const names = [...new Set(stats.map((x: any) => x.type?.name))].filter(Boolean) as string[];
  const val = (name: string, loc: string) => stats.find((x: any) => x.type?.name === name && x.location === loc)?.data?.value ?? '—';
  return names.map((name) => ({ name, home: val(name, 'home'), away: val(name, 'away') }));
});
const lineups = computed(() => {
  const l: any[] = fixture.value?.lineups || [];
  return { home: l.filter((x) => x.team_id === home.value?.id && x.type_id === 11), away: l.filter((x) => x.team_id === away.value?.id && x.type_id === 11) };
});
</script>

<template>
  <PageHeader title="Match Stats" subtitle="Team statistics, key events and confirmed lineups from the free ESPN football feed.">
    <template #actions>
      <v-select v-model="selected" :items="fixtureOptions" label="Fixture" density="compact" variant="outlined" hide-details style="min-width: 320px" @update:model-value="loadStats" />
      <v-btn variant="tonal" prepend-icon="mdi-refresh" @click="loadStats">Refresh</v-btn>
    </template>
  </PageHeader>

  <v-alert v-if="error" type="warning" variant="tonal" class="mb-4">{{ error }}</v-alert>
  <v-skeleton-loader v-if="loading" type="article, article" />

  <template v-else-if="fixture">
    <v-card elevation="0" class="border rounded-lg mb-4">
      <v-card-item>
        <v-card-title>{{ home?.name }} {{ score(home) ?? '' }} – {{ score(away) ?? '' }} {{ away?.name }}</v-card-title>
        <v-card-subtitle>{{ fixture.league?.name }} · {{ fixture.starting_at ? new Date(fixture.starting_at).toLocaleString() : '' }} · {{ fixture.state?.short_name }}</v-card-subtitle>
      </v-card-item>
    </v-card>

    <v-row class="mb-1">
      <v-col cols="12" md="7">
        <v-card elevation="0" class="border rounded-lg" style="height:100%">
          <v-card-item><v-card-title class="text-subtitle-1 font-weight-bold">Team statistics</v-card-title></v-card-item>
          <v-table v-if="rows.length" density="compact">
            <thead><tr><th class="text-right">{{ home?.short_code || 'Home' }}</th><th class="text-center">Stat</th><th>{{ away?.short_code || 'Away' }}</th></tr></thead>
            <tbody><tr v-for="r in rows" :key="r.name"><td class="text-right font-weight-medium">{{ r.home }}</td><td class="text-center text-medium-emphasis">{{ r.name }}</td><td class="font-weight-medium">{{ r.away }}</td></tr></tbody>
          </v-table>
          <v-card-text v-else class="text-medium-emphasis text-center py-6">No statistics yet. They appear once the match has started.</v-card-text>
        </v-card>
      </v-col>
      <v-col cols="12" md="5">
        <v-card elevation="0" class="border rounded-lg mb-3">
          <v-card-item><v-card-title class="text-subtitle-1 font-weight-bold">Key events</v-card-title></v-card-item>
          <v-card-text>
            <div v-for="(e, i) in fixture.events || []" :key="i" class="text-body-2 mb-1"><b>{{ e.minute }}'</b> {{ e.type?.name }}<span v-if="e.player_name"> · {{ e.player_name }}</span></div>
            <div v-if="!(fixture.events || []).length" class="text-medium-emphasis text-body-2">No events.</div>
          </v-card-text>
        </v-card>
        <v-card elevation="0" class="border rounded-lg">
          <v-card-item><v-card-title class="text-subtitle-1 font-weight-bold">Starting lineups</v-card-title></v-card-item>
          <v-card-text v-if="lineups.home.length || lineups.away.length" class="d-flex ga-6 text-body-2">
            <div><b>{{ home?.name }}</b><div v-for="p in lineups.home" :key="p.player_name">{{ p.jersey_number }} {{ p.player_name }}</div></div>
            <div><b>{{ away?.name }}</b><div v-for="p in lineups.away" :key="p.player_name">{{ p.jersey_number }} {{ p.player_name }}</div></div>
          </v-card-text>
          <v-card-text v-else class="text-medium-emphasis text-body-2">Lineups are published about an hour before kickoff.</v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <v-card elevation="0" class="border rounded-lg">
      <v-card-item>
        <v-card-title class="text-subtitle-1 font-weight-bold">Raw feed response</v-card-title>
        <template #append><v-btn size="small" variant="text" @click="showRaw = !showRaw">{{ showRaw ? 'Hide' : 'Show' }}</v-btn></template>
      </v-card-item>
      <v-expand-transition><v-card-text v-if="showRaw"><pre class="provider-json">{{ JSON.stringify(fixture, null, 2) }}</pre></v-card-text></v-expand-transition>
    </v-card>
  </template>

  <v-card v-else elevation="0" class="border rounded-lg">
    <v-card-text class="text-center py-10 text-medium-emphasis">Choose a fixture to see its stats.</v-card-text>
  </v-card>
</template>

<style scoped>
.provider-json { white-space: pre-wrap; font-size: 12px; max-height: 480px; overflow: auto; }
</style>
