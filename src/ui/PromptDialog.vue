<template>
  <DialogFrame
    :title="title"
    @submit="emit('answer', values)"
    @cancel="emit('answer', null)"
  >
    <ComponentsForm
      :components="shown"
      @event="
        (type, name, value) => type === 'change' && (values[name] = value)
      "
    />
  </DialogFrame>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import ComponentsForm from './ComponentsForm.vue'
import type { Component } from './ComponentsForm.vue'
import DialogFrame from './DialogFrame.vue'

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
