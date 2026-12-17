import type { LinkedRepo } from "#shared/utils/repos"

const ModalConfirm = defineAsyncComponent(async () => import("~/components/ModalConfirm.vue"))

interface Deps {
  data: Ref<LinkedRepo[]>
  toast: ReturnType<typeof useToast>
  linking: Ref<Set<string>>
  refreshing: Ref<Set<string>>
  linkedFullNames: ComputedRef<Set<string>>
  unlinkModal: ReturnType<ReturnType<typeof useOverlay>["create"]>
}

// Toggle a key in a reactive Set, copy-on-write so reactivity fires.
function setBusy(state: Ref<Set<string>>, key: string, busy: boolean): void {
  const next = new Set(state.value)
  if (busy) next.add(key)
  else next.delete(key)
  state.value = next
}

// Modal `instance.result` resolves to an unresolved (`error`) type under the
// lint tsconfig; funnel it through `unknown` before narrowing.
async function awaitModalResult(instance: { result: unknown }): Promise<unknown> {
  return instance.result
}

function errorToast(description: string) {
  return { description, icon: "i-lucide-alert-circle", color: "error" as const }
}

async function linkRepo(deps: Deps, fullName: string): Promise<void> {
  if (deps.linking.value.has(fullName) || deps.linkedFullNames.value.has(fullName)) return
  setBusy(deps.linking, fullName, true)
  try {
    const row = await deps.toast.promise(
      $fetch<LinkedRepo>("/api/repos/linked", { method: "POST", body: { fullName } }),
      {
        loading: `Linking ${fullName}`,
        success: { title: "Repository linked", icon: "i-lucide-link" },
        error: errorToast("Failed to link repository"),
      },
    )
    deps.data.value = [row, ...deps.data.value]
  } catch {
    // The toast reports the failure.
  } finally {
    setBusy(deps.linking, fullName, false)
  }
}

async function unlinkRepo(deps: Deps, id: string): Promise<void> {
  const confirmed = (await awaitModalResult(deps.unlinkModal.open())) === true
  if (!confirmed) return
  try {
    await $fetch(`/api/repos/linked/${id}`, { method: "DELETE" })
    deps.data.value = deps.data.value.filter((r) => r.id !== id)
    deps.toast.add({ title: "Repository unlinked", icon: "i-lucide-unlink" })
  } catch {
    deps.toast.add(errorToast("Failed to unlink repository"))
  }
}

async function refreshRepo(deps: Deps, id: string): Promise<void> {
  if (deps.refreshing.value.has(id)) return
  setBusy(deps.refreshing, id, true)
  try {
    const row = await deps.toast.promise(
      $fetch<LinkedRepo>(`/api/repos/linked/${id}/refresh`, { method: "POST" }),
      {
        loading: "Refreshing snapshot",
        success: { title: "Snapshot refreshed", icon: "i-lucide-refresh-cw" },
        error: errorToast("Failed to refresh snapshot"),
      },
    )
    deps.data.value = deps.data.value.map((r) => (r.id === id ? row : r))
  } catch {
    // The toast reports the failure.
  } finally {
    setBusy(deps.refreshing, id, false)
  }
}

export function useLinkedRepos(): {
  repos: Ref<LinkedRepo[]>
  refresh: () => Promise<void>
  linkedFullNames: ComputedRef<Set<string>>
  linking: Ref<Set<string>>
  refreshing: Ref<Set<string>>
  linkRepo: (fullName: string) => Promise<void>
  unlinkRepo: (id: string) => Promise<void>
  refreshRepo: (id: string) => Promise<void>
} {
  const toast = useToast()
  const overlay = useOverlay()
  const unlinkModal = overlay.create(ModalConfirm, {
    props: {
      title: "Unlink repository",
      description:
        "Unlink this repository? Its snapshot is deleted and the assistant can no longer search it.",
      color: "error",
    },
  })

  const { data, refresh } = useFetch<LinkedRepo[]>("/api/repos/linked", {
    key: "linked-repos",
    default: () => [],
  })

  const linkedFullNames = computed(() => new Set(data.value.map((r) => r.fullName)))
  const linking = useState<Set<string>>("linked-repos-linking", () => new Set())
  const refreshing = useState<Set<string>>("linked-repos-refreshing", () => new Set())

  const deps: Deps = { data, toast, linking, refreshing, linkedFullNames, unlinkModal }

  return {
    repos: data,
    refresh,
    linkedFullNames,
    linking,
    refreshing,
    linkRepo: async (fullName) => linkRepo(deps, fullName),
    unlinkRepo: async (id) => unlinkRepo(deps, id),
    refreshRepo: async (id) => refreshRepo(deps, id),
  }
}
