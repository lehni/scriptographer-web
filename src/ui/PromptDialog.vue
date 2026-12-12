<template>
  <div class="backdrop" @keydown.escape="emit('answer', null)">
    <form class="prompt" @submit.prevent="emit('answer', values)">
      <header>{{ title }}</header>
      <ComponentsForm
        :components="shown"
        @change="(name, value) => (values[name] = value)"
      />
      <footer>
        <button type="button" @click="emit('answer', null)">Cancel</button>
        <button type="submit" autofocus>OK</button>
      </footer>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import ComponentsForm from './ComponentsForm.vue'
import type { Component } from './ComponentsForm.vue'

const { title, components } = defineProps<{
  title: string
  components: Component[]
}>()

const emit = defineEmits<{ answer: [values: Record<string, unknown> | null] }>()

// What the person enters, by name, given back on OK:
const values = reactive(
  Object.fromEntries(components.map(({ name, value }) => [name, value]))
)

const shown = computed(() =>
  components.map(component => ({ ...component, value: values[component.name] }))
)
</script>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 0.2);
}

.prompt {
  width: 280px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 8px 32px rgb(0 0 0 / 0.25);
}

header {
  padding: 8px;
  border-bottom: 1px solid var(--border);
  font-weight: 600;
}

footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px;
}
</style>
