<template>
  <section class="properties-panel">
    <div class="section-title">
      {{
        items.length === 0
          ? 'Artboard'
          : items.length === 1
            ? getName(first)
            : `${items.length} items`
      }}
    </div>
    <div v-if="!items.length" class="group fields">
      <div class="label">Name</div>
      <div class="label">Preset</div>
      <input
        title="Artboard name"
        :value="artboard.name"
        @change="onArtboardName"
      />
      <select
        title="Artboard preset"
        :value="preset"
        @change="setPreset(getText($event))"
      >
        <option v-if="!preset" value="" disabled>Custom</option>
        <option v-for="(size, name) in presets" :key="name" :value="name">
          {{ name }}
        </option>
      </select>
    </div>
    <!-- Of the selection, or the active artboard: -->
    <div class="group">
      <div class="label">
        Position and Size
        <button
          v-if="!items.length"
          class="icon"
          title="Swap width and height"
          @click="swapSides"
        >
          <Icon name="swap" :size="14" />
        </button>
      </div>
      <div class="fields">
        <label v-for="(letter, key) in boundsFields" :key="key" class="field">
          <span>{{ letter }}</span>
          <input
            type="number"
            :disabled="(key === 'width' || key === 'height') && !bounds[key]"
            :value="round(bounds[key])"
            @change="onBounds($event, key)"
          />
        </label>
      </div>
    </div>
    <template v-if="items.length">
      <div class="group fields">
        <div class="label">Opacity</div>
        <div class="label">Blend Mode</div>
        <label class="field">
          <span>%</span>
          <input
            type="number"
            min="0"
            max="100"
            :value="opacity === mixed ? '' : Math.round(opacity * 100)"
            :placeholder="opacity === mixed ? '—' : ''"
            @change="
              onNumber(
                $event,
                opacity === mixed ? '' : Math.round(opacity * 100),
                v =>
                  set('opacity', Math.min(Math.max(v, 0), 100) / 100, 'Opacity')
              )
            "
          />
        </label>
        <select
          title="Blend mode"
          :value="blendMode === mixed ? '' : blendMode"
          @change="set('blendMode', getText($event), 'Blend Mode')"
        >
          <option v-if="blendMode === mixed" value="" disabled>—</option>
          <option v-for="mode in blendModes" :key="mode" :value="mode">
            {{ getLabel(mode) }}
          </option>
        </select>
      </div>
      <div v-if="symbols.length" class="group fields">
        <div class="label">Symbol</div>
        <div class="label" />
        <select
          title="Symbol"
          :value="symbol === mixed ? '' : symbol"
          @change="swapSymbol(getText($event))"
        >
          <option v-if="symbol === mixed" value="" disabled>—</option>
          <option
            v-for="{ key, name } in project.definitions.symbols"
            :key="key!"
            :value="key"
          >
            {{ name || 'Symbol' }}
          </option>
        </select>
        <button
          class="break-link"
          title="Turn it into art of its own"
          @click="breakLinks(project, symbols)"
        >
          Break Link
        </button>
      </div>
    </template>
    <p v-else class="empty">The style below is the one of new items.</p>
    <!-- What symbols hold has its own style: -->
    <div
      v-for="paint in symbols.length ? [] : paints"
      :key="paint.key"
      class="group"
    >
      <div class="title">
        {{ paint.label }}
        <button
          class="icon"
          :title="
            style[paint.key] ? `Remove ${paint.label}` : `Add ${paint.label}`
          "
          @click="
            set(paint.key, style[paint.key] ? null : '#000000', paint.label)
          "
        >
          <Icon :name="style[paint.key] ? 'close' : 'plus'" :size="14" />
        </button>
      </div>
      <!-- Where the selected items differ, the fields show no value, and
      setting one gives it to all: -->
      <template v-if="style[paint.key]">
        <div class="row">
          <label class="swatch" :class="{ mixed: style[paint.key] === mixed }">
            <input
              type="color"
              :value="toHex(style[paint.key])"
              @input="apply(paint.key, getText($event))"
              @change="commitStyle(project, paint.label)"
            />
            <span v-if="style[paint.key] === mixed">?</span>
          </label>
          <input
            class="hex"
            :class="{ named: getLinkedPaint(style[paint.key]) }"
            :title="`${paint.label} color`"
            :value="getPaintText(style[paint.key])"
            :placeholder="style[paint.key] === mixed ? '—' : ''"
            @change="setHex(paint.key, $event, paint.label)"
          />
          <template v-if="paint.key === 'strokeColor'">
            <input
              class="width"
              type="number"
              min="0"
              step="0.5"
              title="Stroke width"
              :value="style.strokeWidth === mixed ? '' : style.strokeWidth"
              :placeholder="style.strokeWidth === mixed ? '—' : ''"
              @change="
                onNumber($event, style.strokeWidth, v =>
                  set('strokeWidth', Math.max(v, 0), 'Stroke Width')
                )
              "
            />
          </template>
        </div>
        <!-- Of a swatch: typing another color unlinks it too. -->
        <div v-if="getSwatch(paint.key)" class="row link">
          <label v-if="getSwatch(paint.key)!.color" class="field">
            <span>%</span>
            <input
              type="number"
              min="0"
              max="100"
              title="Tint"
              :value="getTint(paint.key)"
              @change="
                onNumber($event, getTint(paint.key), v =>
                  setTint(paint.key, Math.min(Math.max(v, 0), 100) / 100)
                )
              "
            />
          </label>
          <button
            class="unlink"
            title="Keep the color, but not the link to its swatch"
            @click="unlinkPaint(project, paint.key)"
          >
            Unlink
          </button>
        </div>
        <div v-if="paint.key === 'strokeColor'" class="fields stroke-options">
          <div class="label">Cap</div>
          <div class="label">Join</div>
          <select
            title="Stroke cap"
            :value="style.strokeCap === mixed ? '' : style.strokeCap"
            @change="set('strokeCap', getText($event), 'Stroke Cap')"
          >
            <option v-if="style.strokeCap === mixed" value="" disabled>
              —
            </option>
            <option v-for="cap in strokeCaps" :key="cap" :value="cap">
              {{ getLabel(cap) }}
            </option>
          </select>
          <select
            title="Stroke join"
            :value="style.strokeJoin === mixed ? '' : style.strokeJoin"
            @change="set('strokeJoin', getText($event), 'Stroke Join')"
          >
            <option v-if="style.strokeJoin === mixed" value="" disabled>
              —
            </option>
            <option v-for="join in strokeJoins" :key="join" :value="join">
              {{ getLabel(join) }}
            </option>
          </select>
          <div class="label">Align</div>
          <div class="label">Miter Limit</div>
          <select
            title="Stroke alignment"
            :value="
              style.strokeAlignment === mixed ? '' : style.strokeAlignment
            "
            @change="
              set('strokeAlignment', getText($event), 'Stroke Alignment')
            "
          >
            <option v-if="style.strokeAlignment === mixed" value="" disabled>
              —
            </option>
            <option
              v-for="alignment in strokeAlignments"
              :key="alignment"
              :value="alignment"
            >
              {{ getLabel(alignment) }}
            </option>
          </select>
          <input
            type="number"
            min="1"
            step="1"
            title="Miter limit"
            :disabled="
              style.strokeJoin !== 'miter' && style.strokeJoin !== mixed
            "
            :value="style.miterLimit === mixed ? '' : style.miterLimit"
            :placeholder="style.miterLimit === mixed ? '—' : ''"
            @change="
              onNumber($event, style.miterLimit, v =>
                set('miterLimit', Math.max(v, 1), 'Miter Limit')
              )
            "
          />
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Color, SymbolItem } from 'paper/hosted'
import type { Item } from 'paper/hosted'
import { getPreset, maxSide, presets } from '../project/artboards.ts'
import type { Artboard } from '../project/artboards.ts'
import { getSelection } from '../project/edit.ts'
import type { Project } from '../project/Project.ts'
import {
  commitStyle,
  getShared,
  getStyle,
  getStyleTargets,
  mixed,
  styleKeys
} from '../project/style.ts'
import type { PaintKey, StyleKey } from '../project/style.ts'
import {
  getLinkedPaint,
  getPaintName,
  unlinkPaint
} from '../project/swatches.ts'
import {
  breakLinks,
  getSelectedSymbols,
  swapSymbols
} from '../project/symbols.ts'
import { getText } from './dom.ts'
import Icon from './Icon.vue'
import { parseHex } from './paints.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const paints = [
  { key: 'fillColor', label: 'Fill' },
  { key: 'strokeColor', label: 'Stroke' }
] as const

const boundsFields = { x: 'X', y: 'Y', width: 'W', height: 'H' } as const

const strokeCaps = ['butt', 'round', 'square']
const strokeJoins = ['miter', 'round', 'bevel']
const strokeAlignments = ['center', 'inside', 'outside']

const blendModes = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity'
]

const version = useProjectState(project)

const items = computed(() => {
  version.value
  return getSelection(project)
})

const first = computed(() => items.value[0])
// If nothing else is selected:
const symbols = computed(() => {
  version.value
  return getSelectedSymbols(project)
})
const symbol = computed(() => {
  version.value
  return getShared(symbols.value.map(({ definition }) => definition.key))
})
// What the paints show: the selection's, or the style of new items.
const style = computed(() => {
  version.value
  return Object.fromEntries(
    styleKeys.map(key => [key, getStyle(project, key)])
  ) as { [K in StyleKey]: Project['currentStyle'][K] | typeof mixed }
})
const blendMode = computed(() => {
  version.value
  return getShared(items.value.map(item => item.blendMode))
})
const opacity = computed(() => {
  version.value
  return getShared(items.value.map(item => item.opacity))
})

const artboard = computed(() => project.sheets.active)
const preset = computed(() => getPreset(artboard.value.bounds))

const itemBounds = computed(() =>
  items.value.reduce(
    (bounds, item) => bounds.unite(item.bounds),
    items.value[0].bounds.clone()
  )
)
const bounds = computed(() =>
  items.value.length ? itemBounds.value : artboard.value.bounds
)

// 'color-dodge' is 'Color Dodge':
function getLabel(mode: string) {
  return mode.replace(
    /(^|-)(\w)/g,
    (_, dash, letter) => `${dash && ' '}${letter.toUpperCase()}`
  )
}

function getName(item: Item) {
  return item instanceof SymbolItem
    ? item.name || item.definition.name || 'Symbol'
    : item.name || item.className
}

function round(value: number) {
  return Math.round(value * 100) / 100
}

// Vue's templates widen `mixed` to any symbol:
function toHex(color: Color | null | symbol) {
  return color && typeof color !== 'symbol' ? color.toCss(true) : '#000000'
}

// Both show what came of the value, which can differ from what was typed:
function onBounds(event: Event, key: keyof typeof boundsFields) {
  onNumber(event, '', value => setBounds(key, value))
  ;(event.target as HTMLInputElement).value = `${round(bounds.value[key])}`
}

function onArtboardName(event: Event) {
  changeArtboard({ name: getText(event).trim() }, 'Rename Artboard')
  ;(event.target as HTMLInputElement).value = artboard.value.name
}

function swapSymbol(key: string) {
  const symbol = project.definitions.symbols.find(it => it.key === key)!
  swapSymbols(project, symbols.value, symbol)
}

function setBounds(key: keyof typeof boundsFields, value: number) {
  if (items.value.length) {
    return key === 'x' || key === 'y' ? move(key, value) : resize(key, value)
  } else if (key === 'x' || key === 'y') {
    changeArtboard(
      { bounds: { ...artboard.value.bounds, [key]: value } },
      'Move Artboard'
    )
  } else {
    resizeArtboard({ [key]: value })
  }
}

function changeArtboard(change: Partial<Artboard>, label: string) {
  project.sheets.set(artboard.value.id, change)
  project.commit(label)
}

function resizeArtboard(size: { width?: number; height?: number }) {
  const { x, y, width, height } = { ...artboard.value.bounds, ...size }
  const clamp = (side: number) => Math.min(Math.max(side, 1), maxSide)
  changeArtboard(
    { bounds: { x, y, width: clamp(width), height: clamp(height) } },
    'Resize Artboard'
  )
}

function setPreset(name: string) {
  const [width, height] = presets[name]
  resizeArtboard({ width, height })
}

function swapSides() {
  const { width, height } = artboard.value.bounds
  resizeArtboard({ width: height, height: width })
}

function move(key: 'x' | 'y', value: number) {
  const delta = value - itemBounds.value[key]
  for (const item of items.value) {
    item.position = item.position.add(key === 'x' ? [delta, 0] : [0, delta])
  }
  project.commit('Move')
}

function resize(key: 'width' | 'height', value: number) {
  const from = itemBounds.value
  if (from[key] > 0 && value > 0) {
    const scaleX = key === 'width' ? value / from.width : 1
    const scaleY = key === 'height' ? value / from.height : 1
    for (const item of items.value) {
      item.scale(scaleX, scaleY, from.topLeft)
    }
    project.commit('Resize')
    return true
  } else {
    return false
  }
}

// While a color or a slider is dragged, its changes wait for one step:
function apply(key: keyof Item, value: unknown) {
  for (const target of getStyleTargets(project)) {
    ;(target as any)[key] = value
  }
}

function set(key: keyof Item, value: unknown, label: string) {
  apply(key, value)
  commitStyle(project, label)
}

function setHex(key: PaintKey, event: Event, label: string) {
  const color = parseHex(getText(event))
  if (color) {
    set(key, color, label)
  }
  ;(event.target as HTMLInputElement).value = getPaintText(style.value[key])
}

// The name of a swatch or pattern, or the code of a color:
function getPaintText(color: Color | null | symbol) {
  const paint = getLinkedPaint(color)
  return paint
    ? getPaintName(paint)
    : color === mixed
      ? ''
      : toHex(color).slice(1).toUpperCase()
}

function getSwatch(key: PaintKey) {
  const color = style.value[key]
  return color && color !== mixed ? color.swatch : null
}

function getTint(key: PaintKey) {
  return Math.round((style.value[key] as Color).tint * 100)
}

function setTint(key: PaintKey, tint: number) {
  set(key, new Color({ swatch: getSwatch(key)!, tint }), 'Tint')
}

function onNumber(
  event: Event,
  fallback: number | string | symbol,
  update: (value: number) => boolean | void
) {
  const input = event.target as HTMLInputElement
  const trimmed = input.value.trim()
  const value = Number(trimmed)
  if (!trimmed || !Number.isFinite(value) || update(value) === false) {
    input.value = typeof fallback === 'symbol' ? '' : `${fallback}`
  }
}
</script>

<style scoped>
.group {
  padding: 4px 14px 12px;
  border-top: 1px solid var(--divider);
}

.section-title + .group {
  border-top: none;
}

.title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 30px;
  margin-right: -6px;
  font-weight: 600;
}

/* A paint that isn't set is its title alone, dimmed: */
.title:last-child {
  margin-bottom: -8px;
  color: var(--label);
}

.label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
  color: var(--label);
  font-size: 11px;
}

.fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 8px;
}

.group.fields .label {
  margin-bottom: -6px;
}

.fields select {
  min-width: 0;
}

.field {
  position: relative;
}

/* The letters naming the fields, small and faint, apart from the values: */
.field span {
  position: absolute;
  top: 0;
  left: 0;
  width: 24px;
  line-height: 26px;
  color: var(--label);
  font-size: 10px;
  font-weight: 500;
  text-align: center;
  pointer-events: none;
}

.field input {
  width: 100%;
  padding-left: 24px;
  font-variant-numeric: tabular-nums;
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.swatch {
  position: relative;
  display: flex;
}

.swatch.mixed input {
  opacity: 0;
}

.swatch.mixed {
  border-radius: var(--radius);
  background: var(--field);
}

.swatch span {
  position: absolute;
  inset: 0;
  color: var(--muted);
  font-weight: 600;
  line-height: 24px;
  text-align: center;
  pointer-events: none;
}

.hex {
  flex: 1;
  min-width: 0;
}

.hex:not(.named) {
  font-family: var(--mono);
  font-size: 11px;
}

.link {
  margin-top: 6px;
}

.link .field {
  width: 64px;
}

.unlink {
  height: 26px;
  background: var(--control);
}

.width {
  width: 56px;
}

.stroke-options {
  margin-top: 8px;
}

.stroke-options .label {
  margin-bottom: -4px;
}

.stroke-options input {
  width: 100%;
  font-variant-numeric: tabular-nums;
}

input:disabled {
  opacity: 0.4;
}

.break-link {
  height: 26px;
  background: var(--control);
}

.empty {
  margin: 0;
  padding: 0 12px 12px;
  color: var(--muted);
}

input[type='number']::-webkit-inner-spin-button {
  display: none;
}
</style>
