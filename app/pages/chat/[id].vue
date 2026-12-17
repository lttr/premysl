<script setup lang="ts">
import { getFileName } from "~/utils/url"
import ChatFilePreview from "~/components/chat/FilePreview.vue"
import ChatFileUploadButton from "~/components/chat/FileUploadButton.vue"
import ChatFiles from "~/components/chat/Files.vue"
import ChatIndicator from "~/components/chat/Indicator.vue"
import ChatMessageActions from "~/components/chat/message/MessageActions.vue"
import ChatMessageContent from "~/components/chat/message/MessageContent.vue"
import ChatTitle from "~/components/chat/ChatTitle.vue"
import ChatVisibility from "~/components/chat/ChatVisibility.vue"
import DragDropOverlay from "~/components/drag-drop/Overlay.vue"
import ModelSelect from "~/components/ModelSelect.vue"
import Navbar from "~/components/Navbar.vue"
import RetrievalBadge from "~/components/RetrievalBadge.vue"
import { useFileUploadWithStatus } from "~/composables/useFileUpload"
import { useModels } from "~/composables/useModels"
import { useChat } from "@ai-sdk/vue"
import { DefaultChatTransport } from "ai"
import type { UIMessage } from "ai"

const route = useRoute()
const toast = useToast()
const { model } = useModels()

const { data } = await useFetch(`/api/chats/${route.params.id}`, {
  key: `chat-${route.params.id}`,
  cache: "force-cache",
})

const isOwner = computed(() => data.value?.isOwner ?? false)
const visibility = ref<"public" | "private">(data.value?.visibility ?? "private")
const title = ref<string | null>(data.value?.title ?? null)

watch(
  () => data.value?.title,
  (next) => {
    title.value = next ?? null
  },
)

const { dropzoneRef, dragging, open, files, uploading, uploadedFiles, removeFile, clearFiles } =
  useFileUploadWithStatus(route.params.id as string)

const { data: votes } = await useLazyFetch(`/api/chats/${route.params.id}/votes`, {
  immediate: isOwner.value,
})

const input = ref("")

// reactive() unwraps the composable's refs, so `chat.messages` reads like a field.
const chat = reactive(
  useChat({
    id: data.value?.id,
    messages: data.value?.messages.map((message) => ({ ...message, parts: message.parts ?? [] })),
    transport: new DefaultChatTransport({
      api: `/api/chats/${data.value?.id}`,
      body: {
        model: model.value,
      },
    }),
    onData: async (dataPart) => {
      if (dataPart.type === "data-chat-title") {
        await refreshNuxtData("chats")
        const chatsCache = useNuxtData<{ id: string; label: string }[]>("chats")
        const updated = chatsCache.data.value?.find((c) => c.id === data.value?.id)
        if (updated && updated.label !== "Untitled") {
          title.value = updated.label
        }
      }
    },
    onError(error) {
      let message = error.message
      if (typeof message === "string" && message[0] === "{") {
        try {
          const parsed = JSON.parse(message) as { message?: string }
          message = parsed.message || message
        } catch {
          // keep original message on malformed JSON
        }
      }

      toast.add({
        description: message,
        icon: "i-lucide-alert-circle",
        color: "error",
        duration: 0,
      })
    },
  }),
)

async function handleSubmit(e: Event) {
  e.preventDefault()
  if (input.value.trim() && !uploading.value) {
    chat.sendMessage({
      text: input.value,
      files: uploadedFiles.value.length > 0 ? uploadedFiles.value : undefined,
    })
    input.value = ""
    clearFiles()
  }
}

const editingMessageId = ref<string | null>(null)

function startEdit(message: UIMessage) {
  if (editingMessageId.value) return

  editingMessageId.value = message.id
}

async function saveEdit(message: UIMessage, text: string) {
  const chatId = data.value?.id
  if (chatId === undefined) return
  try {
    await $fetch(`/api/chats/${chatId}/messages`, {
      method: "DELETE",
      body: { messageId: message.id, type: "edit" },
    })
  } catch {
    toast.add({
      description: "Failed to save edit.",
      icon: "i-lucide-alert-circle",
      color: "error",
    })
    return
  }

  editingMessageId.value = null
  chat.sendMessage({ text, messageId: message.id })
}

async function regenerateMessage(message: UIMessage) {
  const chatId = data.value?.id
  if (chatId === undefined) return
  try {
    await $fetch(`/api/chats/${chatId}/messages`, {
      method: "DELETE",
      body: { messageId: message.id, type: "regenerate" },
    })
  } catch {
    toast.add({
      description: "Failed to regenerate.",
      icon: "i-lucide-alert-circle",
      color: "error",
    })
    return
  }

  chat.regenerate({ messageId: message.id })
}

function getVote(messageId: string): boolean | null {
  const existing = votes.value?.find((v) => v.messageId === messageId)
  if (!existing) return null
  return Boolean(existing.isUpvoted)
}

async function vote(message: UIMessage, isUpvoted: boolean) {
  const chatId = data.value?.id
  if (chatId === undefined) return

  const snapshot: typeof votes.value = []
  for (const v of votes.value ?? []) {
    snapshot.push({ ...v })
  }
  const toggling = getVote(message.id) === isUpvoted
  const next = toggling ? null : isUpvoted

  votes.value =
    next === null
      ? (votes.value ?? []).filter((v) => v.messageId !== message.id)
      : [
          ...(votes.value ?? []).filter((v) => v.messageId !== message.id),
          { chatId, messageId: message.id, isUpvoted: next },
        ]

  try {
    await $fetch(`/api/chats/${chatId}/votes`, {
      method: "POST",
      body: next === null ? { messageId: message.id } : { messageId: message.id, isUpvoted: next },
    })
  } catch {
    votes.value = snapshot
    toast.add({
      description: "Failed to save vote",
      icon: "i-lucide-alert-circle",
      color: "error",
    })
  }
}

onMounted(() => {
  if (isOwner.value && data.value?.messages.length === 1) {
    chat.regenerate()
  }
})
</script>

<template>
  <UDashboardPanel
    v-if="data?.id"
    id="chat"
    class="relative min-h-0"
    :ui="{ body: 'p-0 sm:p-0 overscroll-none' }"
  >
    <template #header>
      <Navbar>
        <template #title>
          <ChatTitle
            :chat-id="data!.id"
            :title="title"
            :is-owner="isOwner"
            @update:title="title = $event"
          />
        </template>

        <ChatVisibility
          v-if="isOwner"
          :chat-id="data!.id"
          :visibility="visibility"
          @update:visibility="visibility = $event"
        />
      </Navbar>
    </template>

    <template #body>
      <div ref="dropzoneRef" class="flex flex-1">
        <DragDropOverlay v-if="isOwner" :show="dragging" />

        <UContainer class="flex-1 flex flex-col gap-4 sm:gap-6">
          <UChatMessages
            should-auto-scroll
            :messages="chat.messages"
            :status="chat.status"
            :spacing-offset="isOwner ? 160 : 0"
            class="pt-(--ui-header-height) pb-4 sm:pb-6"
          >
            <template #indicator>
              <div class="flex items-center gap-1.5">
                <ChatIndicator />

                <UChatShimmer text="Thinking..." class="text-sm" />
              </div>
            </template>

            <template #files="{ message, parts }">
              <ChatFilePreview
                v-for="(part, index) in parts"
                :key="`${message.id}-${index}`"
                :name="getFileName(part.url)"
                :type="part.mediaType"
                :preview-url="part.url"
                size="3xl"
              />
            </template>

            <template #content="{ message }">
              <ChatMessageContent
                :message="message"
                :editing="isOwner && editingMessageId === message.id"
                @save="saveEdit"
                @cancel-edit="editingMessageId = null"
              />
            </template>

            <template v-if="isOwner" #actions="{ message }">
              <ChatMessageActions
                :message="message"
                :streaming="
                  chat.status === 'streaming' &&
                  message.id === chat.messages[chat.messages.length - 1]?.id
                "
                :editing="editingMessageId === message.id"
                :vote="getVote(message.id)"
                @vote="(_message, isUpvoted) => vote(_message, isUpvoted)"
                @edit="startEdit"
                @regenerate="regenerateMessage"
              />
            </template>
          </UChatMessages>

          <UChatPrompt
            v-if="isOwner"
            v-model="input"
            :error="chat.error"
            :disabled="uploading"
            variant="subtle"
            class="sticky bottom-0 [view-transition-name:chat-prompt] rounded-b-none z-10"
            :ui="{ base: 'px-1.5' }"
            @submit="handleSubmit"
          >
            <template v-if="files.length > 0" #header>
              <ChatFiles :files="files" @remove="removeFile" />
            </template>

            <template #footer>
              <div class="flex items-center gap-1.5">
                <ChatFileUploadButton :open="open" />

                <RetrievalBadge v-if="data?.retrievalMode" :mode="data.retrievalMode" />

                <ModelSelect />
              </div>

              <UChatPromptSubmit
                :status="chat.status"
                :disabled="uploading"
                color="neutral"
                size="sm"
                @stop="chat.stop()"
                @reload="chat.regenerate()"
              />
            </template>
          </UChatPrompt>
        </UContainer>
      </div>
    </template>
  </UDashboardPanel>

  <UContainer v-else class="flex-1 flex flex-col gap-4 sm:gap-6">
    <UError :error="{ statusMessage: 'Chat not found', statusCode: 404 }" class="min-h-full" />
  </UContainer>
</template>
