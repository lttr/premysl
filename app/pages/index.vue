<script setup lang="ts">
import ChatFileUploadButton from "~/components/chat/FileUploadButton.vue"
import ChatFiles from "~/components/chat/Files.vue"
import DragDropOverlay from "~/components/drag-drop/Overlay.vue"
import ModelSelect from "~/components/ModelSelect.vue"
import Navbar from "~/components/Navbar.vue"
import RetrievalSelect from "~/components/RetrievalSelect.vue"
import { useFileUploadWithStatus } from "~/composables/useFileUpload"
import { useRetrievalMode } from "~/composables/useRetrievalMode"
const input = ref("")
const loading = ref(false)
const chatId = crypto.randomUUID()

const { user } = useUserSession()
const { retrievalMode } = useRetrievalMode()

const greeting = computed(() => {
  const hour = new Date().getHours()
  let timeGreeting = "Good evening"
  if (hour < 12) timeGreeting = "Good morning"
  else if (hour < 18) timeGreeting = "Good afternoon"

  const name = user.value?.name?.split(" ")[0] || user.value?.username

  return name ? `${timeGreeting}, ${name}` : `${timeGreeting}`
})

const { dropzoneRef, dragging, open, files, uploading, uploadedFiles, removeFile, clearFiles } =
  useFileUploadWithStatus(chatId)

async function createChat(prompt: string) {
  input.value = prompt
  loading.value = true

  const parts: Array<{ type: string; text?: string; mediaType?: string; url?: string }> = [
    { type: "text", text: prompt },
  ]

  if (uploadedFiles.value.length > 0) {
    parts.push(...uploadedFiles.value)
  }

  const chat = await $fetch("/api/chats", {
    method: "POST",
    body: {
      id: chatId,
      retrievalMode: retrievalMode.value,
      message: {
        role: "user",
        parts,
      },
    },
  })

  refreshNuxtData("chats")
  navigateTo(`/chat/${chat?.id}`)
}

async function onSubmit() {
  await createChat(input.value)
  clearFiles()
}

const quickChats = [
  {
    label: "Summarize this for me",
    icon: "i-lucide-text",
  },
  {
    label: "Help me draft an email",
    icon: "i-lucide-mail",
  },
  {
    label: "Brainstorm ideas with me",
    icon: "i-lucide-lightbulb",
  },
  {
    label: "Explain a concept simply",
    icon: "i-lucide-graduation-cap",
  },
  {
    label: "Review and improve my writing",
    icon: "i-lucide-pencil",
  },
  {
    label: "What is the weather today?",
    icon: "i-lucide-sun",
  },
  {
    label: "Show me a chart of some data",
    icon: "i-lucide-line-chart",
  },
]
</script>

<template>
  <UDashboardPanel id="home" class="min-h-0" :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <Navbar />
    </template>

    <template #body>
      <div ref="dropzoneRef" class="flex flex-1">
        <DragDropOverlay :show="dragging" />

        <UContainer class="flex-1 flex flex-col justify-center gap-4 sm:gap-6 py-8">
          <h1 class="text-3xl sm:text-4xl text-highlighted font-bold">
            {{ greeting }}
          </h1>

          <UChatPrompt
            v-model="input"
            :status="loading ? 'streaming' : 'ready'"
            :disabled="uploading"
            class="[view-transition-name:chat-prompt]"
            variant="subtle"
            :ui="{ base: 'px-1.5' }"
            @submit="onSubmit"
          >
            <template v-if="files.length > 0" #header>
              <ChatFiles :files="files" @remove="removeFile" />
            </template>

            <template #footer>
              <div class="flex items-center gap-1.5">
                <ChatFileUploadButton :open="open" />

                <RetrievalSelect />

                <ModelSelect />
              </div>

              <UChatPromptSubmit color="neutral" size="sm" :disabled="uploading" />
            </template>
          </UChatPrompt>

          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="quickChat in quickChats"
              :key="quickChat.label"
              :icon="quickChat.icon"
              :label="quickChat.label"
              size="sm"
              color="neutral"
              variant="outline"
              class="rounded-full"
              @click="createChat(quickChat.label)"
            />
          </div>
        </UContainer>
      </div>
    </template>
  </UDashboardPanel>
</template>
