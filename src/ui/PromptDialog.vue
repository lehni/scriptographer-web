<template>
  <div class="backdrop" @keydown.escape="emit('answer', null)">
    <form ref="form" class="prompt" @submit.prevent="emit('answer', values)">
      <header>{{ title }}</header>
      <ComponentsForm
        :components="shown"
        @event="
          (type, name, value) => type === 'change' && (values[name] = value)
        "
      />
      <footer>
        <button type="button" @click="emit('answer', null)">Cancel</button>
        <button ref="ok" type="submit">OK</button>
      </footer>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, useTemplateRef } from 'vue'
import ComponentsForm from './ComponentsForm.vue'
import type { Component } from './ComponentsForm.vue'

const { title, components } = defineProps<{
  title: string
  components: Component[]
}>()

const emit = defineEmits<{ answer: [values: Record<string, unknown> | null] }>()

// What the person enters, by name, given back on OK. The components in
// groups give theirs like the others:
const values = reactive(
  Object.fromEntries(
    flatten(components).map(({ name, value }) => [name, value])
  )
)

// `autofocus` works only once in a page, so for the keys to reach the form,
// in its first field where it has one:
const form = useTemplateRef('form')
const ok = useTemplateRef('ok')
onMounted(() => {
  const field = form.value!.querySelector<HTMLElement>(
    'input, select, textarea'
  )
  ;(field ?? ok.value!).focus()
})

const shown = computed(() => show(components))

function show(components: Component[]): Component[] {
  return components.map(component =>
    component.content
      ? { ...component, content: show(component.content) }
      : { ...component, value: values[component.name] }
  )
}

function flatten(components: Component[]): Component[] {
  return components.flatMap(component =>
    component.content ? flatten(component.content) : component
  )
}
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
  border-radius: var(--radius-surface);
  background: var(--panel);
  box-shadow: var(--shadow-raised);
}

header {
  padding: 8px;
  border-bottom: 1px solid var(--divider);
  font-weight: 600;
}

footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px;
}
</style>
