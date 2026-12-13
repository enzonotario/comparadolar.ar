<script setup lang="ts">
import type { OpenDataOgKpi, OpenDataOgProvider } from "~/lib/open-data-og";

const props = defineProps<{
  title: string;
  range?: string | null;
  kpis: OpenDataOgKpi[];
  providers: OpenDataOgProvider[];
  accentColor?: string;
}>();

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const accent = props.accentColor ?? "#10b981";
const accentFaint = hexToRgba(accent, 0.12);
const accentMid = hexToRgba(accent, 0.07);
const accentBarEnd = hexToRgba(accent, 0.4);

const TREND_STYLES = {
  up: { color: "#047857", background: "rgba(16, 185, 129, 0.12)" },
  down: { color: "#dc2626", background: "rgba(239, 68, 68, 0.10)" },
  flat: { color: "#64748b", background: "rgba(148, 163, 184, 0.16)" },
} as const;

function trendStyle(kpi: OpenDataOgKpi) {
  return TREND_STYLES[kpi.trend ?? "flat"];
}

function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}
</script>

<template>
  <div
    :style="{
      display: 'flex',
      // Fill whatever size the module renders (1200x600 by default).
      width: '100%',
      height: '100%',
      backgroundColor: '#f8fafc',
      fontFamily: 'Inter, system-ui, sans-serif',
      color: '#0f172a',
      boxSizing: 'border-box',
      position: 'relative',
      overflow: 'hidden',
    }"
  >
    <!-- Gradient orbs (same as the other OG images) -->
    <div
      :style="{
        position: 'absolute',
        top: '-150px',
        right: '-150px',
        width: '550px',
        height: '550px',
        borderRadius: '50%',
        background: `radial-gradient(circle, ${accentFaint} 0%, transparent 70%)`,
      }"
    />
    <div
      :style="{
        position: 'absolute',
        bottom: '-100px',
        left: '-100px',
        width: '400px',
        height: '400px',
        borderRadius: '50%',
        background: `radial-gradient(circle, ${accentMid} 0%, transparent 70%)`,
      }"
    />

    <!-- Left accent bar -->
    <div
      :style="{
        display: 'flex',
        width: '6px',
        background: `linear-gradient(180deg, ${accent} 0%, ${accentBarEnd} 100%)`,
        flexShrink: '0',
        position: 'relative',
        zIndex: 1,
      }"
    />

    <div
      :style="{
        display: 'flex',
        flexDirection: 'column',
        flex: '1',
        padding: '40px 56px 36px',
        position: 'relative',
        zIndex: 1,
      }"
    >
      <!-- Header -->
      <div
        :style="{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
        }"
      >
        <div :style="{ display: 'flex', flexDirection: 'column', gap: '8px' }">
          <span
            :style="{ fontSize: '18px', color: '#475569', fontWeight: '800' }"
          >
            ComparaDolar.ar
          </span>
          <span
            :style="{
              fontSize: '56px',
              fontWeight: '800',
              color: '#020617',
              lineHeight: '1',
              letterSpacing: '-0.03em',
            }"
          >
            {{ title }}
          </span>
        </div>

        <div
          :style="{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: '4px',
            borderRadius: '18px',
            background: 'rgba(255,255,255,0.92)',
            border: '1px solid rgba(148, 163, 184, 0.16)',
            padding: '10px 16px',
          }"
        >
          <span :style="{ fontSize: '16px', fontWeight: '800', color: accent }">
            Últimos 30 días
          </span>
          <span
            v-if="range"
            :style="{ fontSize: '14px', fontWeight: '600', color: '#64748b' }"
          >
            {{ range }}
          </span>
        </div>
      </div>

      <!-- KPIs -->
      <div
        v-if="kpis.length"
        :style="{ display: 'flex', gap: '16px', marginTop: '28px' }"
      >
        <div
          v-for="kpi in kpis"
          :key="kpi.label"
          :style="{
            display: 'flex',
            flexDirection: 'column',
            flex: '1',
            borderRadius: '22px',
            background: 'rgba(255,255,255,0.92)',
            border: '1px solid rgba(148, 163, 184, 0.16)',
            boxShadow: '0 14px 30px rgba(15, 23, 42, 0.06)',
            padding: '16px 20px',
          }"
        >
          <span
            :style="{
              fontSize: '13px',
              fontWeight: '800',
              color: '#64748b',
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }"
          >
            {{ kpi.label }}
          </span>
          <div
            :style="{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '8px',
            }"
          >
            <span
              :style="{
                fontSize: '40px',
                fontWeight: '900',
                color: '#020617',
                lineHeight: '1',
              }"
            >
              {{ kpi.value }}
            </span>
            <span
              v-if="kpi.delta"
              :style="{
                fontSize: '17px',
                fontWeight: '800',
                borderRadius: '999px',
                padding: '5px 10px',
                color: trendStyle(kpi).color,
                background: trendStyle(kpi).background,
              }"
            >
              {{ kpi.delta }}
            </span>
          </div>
          <span
            v-if="kpi.delta"
            :style="{
              marginTop: '6px',
              fontSize: '13px',
              fontWeight: '600',
              color: '#94a3b8',
            }"
          >
            vs 30 días anteriores
          </span>
        </div>
      </div>

      <!-- Top providers -->
      <div
        v-if="providers.length"
        :style="{
          display: 'flex',
          flexDirection: 'column',
          marginTop: '22px',
          borderRadius: '22px',
          background: 'rgba(255,255,255,0.92)',
          border: '1px solid rgba(148, 163, 184, 0.16)',
          boxShadow: '0 14px 30px rgba(15, 23, 42, 0.06)',
          padding: '16px 22px',
          gap: '8px',
        }"
      >
        <div
          :style="{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }"
        >
          <span
            :style="{
              fontSize: '13px',
              fontWeight: '800',
              color: '#64748b',
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }"
          >
            Proveedores con más clics
          </span>
          <span
            :style="{ fontSize: '13px', fontWeight: '700', color: '#94a3b8' }"
          >
            Clics
          </span>
        </div>

        <div
          v-for="(provider, index) in providers"
          :key="provider.name"
          :style="{ display: 'flex', alignItems: 'center', gap: '12px' }"
        >
          <span
            :style="{
              width: '20px',
              fontSize: '16px',
              fontWeight: '800',
              color: '#94a3b8',
            }"
          >
            {{ index + 1 }}
          </span>
          <img
            v-if="provider.logo"
            :src="provider.logo"
            :alt="provider.name"
            :style="{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              objectFit: 'contain',
              background: '#ffffff',
            }"
          />
          <div
            v-else
            :style="{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: 'rgba(226,232,240,0.95)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '15px',
              fontWeight: '900',
              color: '#475569',
            }"
          >
            {{ initial(provider.name) }}
          </div>
          <span
            :style="{
              width: '220px',
              fontSize: '20px',
              fontWeight: '800',
              color: '#020617',
            }"
          >
            {{ provider.name }}
          </span>
          <div
            :style="{
              display: 'flex',
              flex: '1',
              height: '14px',
              borderRadius: '999px',
              background: 'rgba(226,232,240,0.7)',
            }"
          >
            <div
              :style="{
                width: `${Math.max(4, Math.round(provider.share * 100))}%`,
                height: '100%',
                borderRadius: '999px',
                background: `linear-gradient(90deg, ${accent} 0%, ${accentBarEnd} 100%)`,
              }"
            />
          </div>
          <span
            :style="{
              width: '80px',
              textAlign: 'right',
              fontSize: '20px',
              fontWeight: '800',
              color: '#047857',
            }"
          >
            {{ provider.clicks }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
