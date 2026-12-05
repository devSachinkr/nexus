import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import type {
  AIModel,
  ProviderImageAttachment,
} from "../../../../main/providers/core/types";
import type { ModelReference } from "../../types/model";
import { getModelKey } from "../../types/model";

import "../../styles/globals.css";

interface ActiveModelPull {
  operationId: string;
  model: ModelReference;
}
interface PendingImageAttachment {
  id: string;
  attachment: ProviderImageAttachment;
  previewUrl: string;
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return "Unknown";
  }

  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${bytes.toLocaleString()} bytes`;
}

type CapabilityFilter =
  | "all"
  | "vision"
  | "toolCalling"
  | "streaming"
  | "structuredOutput";

type ModelSort = "name" | "provider" | "size";

type FilterMenu = "provider" | "capability" | "sort" | null;

interface FilterOption {
  value: string;
  label: string;
  icon: string;
}

interface ChatComposerProps {
  models: AIModel[];
  selectedModel: ModelReference | null;
  onModelChange: (model: ModelReference) => void;
  onSend: (
    message: string,
    attachments: ProviderImageAttachment[],
  ) => Promise<void>;
  onStop: () => void;
  isGenerating: boolean;
  disabled?: boolean;
  onModelsRefresh: () => Promise<void>;
  providerIds: string[];
}

const capabilityLabels: Record<string, string> = {
  text: "Text generation",
  streaming: "Streaming",
  vision: "Vision",
  toolCalling: "Tool calling",
  structuredOutput: "Structured output",
};

function formatModelSize(sizeBytes?: number): string {
  if (sizeBytes === undefined || !Number.isFinite(sizeBytes)) {
    return "Unknown";
  }

  if (sizeBytes >= 1024 ** 3) {
    return `${(sizeBytes / 1024 ** 3).toFixed(2)} GB`;
  }

  if (sizeBytes >= 1024 ** 2) {
    return `${(sizeBytes / 1024 ** 2).toFixed(2)} MB`;
  }

  return `${sizeBytes} bytes`;
}

function formatCapabilityStatus(status: string | undefined): string {
  switch (status) {
    case "supported":
      return "Supported";
    case "unsupported":
      return "Not supported";
    default:
      return "Unknown";
  }
}

function formatDate(value?: string): string {
  if (!value) return "Unknown";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

export default function ChatComposer({
  models,
  selectedModel,
  onModelChange,
  onSend,
  onStop,
  isGenerating,
  disabled = false,
  onModelsRefresh,
  providerIds,
}: ChatComposerProps) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [attachments, setAttachments] = useState<PendingImageAttachment[]>([]);

  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const [isModelPickerOpen, setIsModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [detailsModel, setDetailsModel] = useState<AIModel | null>(null);
  const [detailsEstimate, setDetailsEstimate] =
    useState<ModelResourceEstimate | null>(null);
  const [detailsEstimateLoading, setDetailsEstimateLoading] = useState(false);
  const [detailsEstimateError, setDetailsEstimateError] = useState<
    string | null
  >(null);
  const [modelRiskPrompt, setModelRiskPrompt] = useState<{
    model: AIModel;
    estimate: ModelResourceEstimate;
  } | null>(null);
  const [isModelPreflightLoading, setIsModelPreflightLoading] = useState(false);

  const [providerFilter, setProviderFilter] = useState("all");
  const [capabilityFilter, setCapabilityFilter] =
    useState<CapabilityFilter>("all");
  const [modelSort, setModelSort] = useState<ModelSort>("name");

  const [activeFilterMenu, setActiveFilterMenu] = useState<FilterMenu>(null);

  // Model lifecycle state
  const [installProviderId, setInstallProviderId] = useState("");
  const [installModelId, setInstallModelId] = useState("");
  const [lifecycleCapabilities, setLifecycleCapabilities] = useState<
    Record<string, ModelLifecycleCapabilities>
  >({});
  const [activePull, setActivePull] = useState<ActiveModelPull | null>(null);
  const [pullProgress, setPullProgress] = useState<ModelPullProgress | null>(
    null,
  );
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [isPulling, setIsPulling] = useState(false);
  const [isCancellingPull, setIsCancellingPull] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [modelPendingDelete, setModelPendingDelete] = useState<AIModel | null>(
    null,
  );
  const modelPickerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  const [modelMenuStyle, setModelMenuStyle] = useState<React.CSSProperties>({
    position: "fixed",
    top: 12,
    bottom: "auto",
    left: 12,
    right: "auto",
    transform: "none",
    width: 520,
    maxWidth: "calc(100vw - 24px)",
    maxHeight: "calc(100vh - 24px)",
    overflowY: "auto",
    zIndex: 9999,
  });

  // Keep the portalled Model Hub inside the visible application viewport.
  useEffect(() => {
    if (!isModelPickerOpen) return;

    const updatePosition = () => {
      const trigger = modelPickerRef.current?.getBoundingClientRect();
      const menu = modelMenuRef.current;
      if (!trigger || !menu) return;

      const viewportPadding = 12;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const availableHeight = Math.max(
        180,
        viewportHeight - viewportPadding * 2,
      );
      const width = Math.min(520, viewportWidth - viewportPadding * 2);

      const left = Math.max(
        viewportPadding,
        Math.min(trigger.left, viewportWidth - width - viewportPadding),
      );

      // Read the full content height, then constrain it to the viewport.
      const menuHeight = Math.min(menu.scrollHeight, availableHeight);
      const spaceAbove = trigger.top - viewportPadding;
      const spaceBelow = viewportHeight - trigger.bottom - viewportPadding;

      const openAbove =
        spaceAbove >= Math.min(menuHeight, 320) || spaceAbove >= spaceBelow;
      const top = openAbove
        ? Math.max(viewportPadding, trigger.bottom - menuHeight - 14)
        : Math.min(
            trigger.bottom + 14,
            viewportHeight - menuHeight - viewportPadding,
          );

      setModelMenuStyle({
        position: "fixed",
        top,
        bottom: "auto",
        left,
        right: "auto",
        transform: "none",
        width,
        maxWidth: `calc(100vw - ${viewportPadding * 2}px)`,
        maxHeight: availableHeight,
        overflowY: "auto",
        overflowX: "hidden",
        boxSizing: "border-box",
        zIndex: 99999,
      });
    };

    // Run after the portal has mounted, then keep it aligned on viewport changes.
    const frame = requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [
    isModelPickerOpen,
    detailsModel,
    models.length,
    modelSearch,
    providerFilter,
    capabilityFilter,
    modelSort,
    activeFilterMenu,
    pullProgress?.completedBytes,
    lifecycleError,
  ]);

  const canSend =
    (message.trim().length > 0 || attachments.length > 0) &&
    Boolean(selectedModel) &&
    models.length > 0 &&
    !isGenerating &&
    !isSending &&
    !disabled;

  const selectedModelData = selectedModel
    ? models.find((model) => getModelKey(model) === getModelKey(selectedModel))
    : undefined;

  const providers = useMemo(
    () =>
      [
        ...new Set([
          ...providerIds,
          ...models.map((model) => model.providerId),
        ]),
      ].sort(),
    [providerIds, models],
  );

  const filteredModels = useMemo(() => {
    const search = modelSearch.toLowerCase().trim();

    const result = models.filter((model) => {
      const matchesSearch =
        model.displayName.toLowerCase().includes(search) ||
        model.modelId.toLowerCase().includes(search) ||
        model.providerId.toLowerCase().includes(search);

      const matchesProvider =
        providerFilter === "all" || model.providerId === providerFilter;

      const matchesCapability =
        capabilityFilter === "all" ||
        model.capabilities[capabilityFilter] === "supported";

      return matchesSearch && matchesProvider && matchesCapability;
    });

    return [...result].sort((a, b) => {
      switch (modelSort) {
        case "provider":
          return (
            a.providerId.localeCompare(b.providerId) ||
            a.displayName.localeCompare(b.displayName)
          );

        case "size":
          return (b.metadata?.sizeBytes ?? -1) - (a.metadata?.sizeBytes ?? -1);

        default:
          return a.displayName.localeCompare(b.displayName);
      }
    });
  }, [models, modelSearch, providerFilter, capabilityFilter, modelSort]);

  const activeFilterCount = [
    providerFilter !== "all",
    capabilityFilter !== "all",
    modelSort !== "name",
  ].filter(Boolean).length;

  const hasActiveFilters =
    modelSearch.trim().length > 0 ||
    providerFilter !== "all" ||
    capabilityFilter !== "all" ||
    modelSort !== "name";

  const canChangeModel = !isGenerating;

  const providerOptions: FilterOption[] = [
    { value: "all", label: "All providers", icon: "◈" },
    ...providers.map((provider) => ({
      value: provider,
      label: provider,
      icon: "◉",
    })),
  ];

  const capabilityOptions: FilterOption[] = [
    { value: "all", label: "All capabilities", icon: "✦" },
    { value: "vision", label: "Vision", icon: "◎" },
    { value: "toolCalling", label: "Tool calling", icon: "⌘" },
    { value: "streaming", label: "Streaming", icon: "ϟ" },
    {
      value: "structuredOutput",
      label: "Structured output",
      icon: "{ }",
    },
  ];

  const sortOptions: FilterOption[] = [
    { value: "name", label: "Name · A to Z", icon: "Aa" },
    { value: "provider", label: "Provider", icon: "◈" },
    { value: "size", label: "Largest first", icon: "↕" },
  ];

  const clearFilters = () => {
    setModelSearch("");
    setProviderFilter("all");
    setCapabilityFilter("all");
    setModelSort("name");
    setActiveFilterMenu(null);
  };

  const handleFilterMenuToggle = (menu: Exclude<FilterMenu, null>) => {
    setActiveFilterMenu((current) => (current === menu ? null : menu));
  };

  const renderFilterDropdown = (
    id: Exclude<FilterMenu, null>,
    label: string,
    value: string,
    options: FilterOption[],
    onSelect: (value: string) => void,
  ) => {
    const isOpen = activeFilterMenu === id;
    const selectedOption = options.find((option) => option.value === value);
    return (
      <div className={`nexus-filter-dropdown ${isOpen ? "is-open" : ""}`}>
        <button
          type="button"
          className="nexus-filter-dropdown__trigger"
          onClick={() => handleFilterMenuToggle(id)}
          aria-haspopup="menu"
          aria-expanded={isOpen}
        >
          <span className="nexus-filter-dropdown__label">
            <span className="nexus-filter-dropdown__eyebrow">{label}</span>

            <span className="nexus-filter-dropdown__value">
              {selectedOption?.label ?? "Select"}
            </span>
          </span>

          <svg
            className="nexus-filter-dropdown__chevron"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="m5 7.5 5 5 5-5"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {isOpen && (
          <div
            className="nexus-filter-dropdown__menu"
            role="menu"
            aria-label={label}
          >
            <div className="nexus-filter-dropdown__menu-header">
              <span>{label}</span>
              <span>SELECT OPTION</span>
            </div>

            {options.map((option) => {
              const isSelected = value === option.value;

              return (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  key={option.value}
                  className={`nexus-filter-dropdown__option ${
                    isSelected ? "is-selected" : ""
                  }`}
                  onClick={() => {
                    onSelect(option.value);
                    setActiveFilterMenu(null);
                  }}
                >
                  <span className="nexus-filter-dropdown__option-icon">
                    {option.icon}
                  </span>

                  <span className="nexus-filter-dropdown__option-label">
                    {option.label}
                  </span>

                  {isSelected && (
                    <span className="nexus-filter-dropdown__selected">✓</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // =========================================
  // MODEL LIFECYCLE MANAGEMENT
  // =========================================

  useEffect(() => {
    let cancelled = false;

    const loadCapabilities = async () => {
      const entries = await Promise.all(
        providerIds.map(async (providerId) => {
          try {
            const capabilities =
              await window.nexus.providers.getLifecycleCapabilities(providerId);
            return [providerId, capabilities] as const;
          } catch {
            return [providerId, null] as const;
          }
        }),
      );

      if (cancelled) return;

      const nextCapabilities: Record<string, ModelLifecycleCapabilities> = {};
      for (const [providerId, capabilities] of entries) {
        if (capabilities) nextCapabilities[providerId] = capabilities;
      }
      setLifecycleCapabilities(nextCapabilities);
      setInstallProviderId((current) =>
        current && providerIds.includes(current)
          ? current
          : (providerIds[0] ?? ""),
      );
    };

    void loadCapabilities();
    return () => {
      cancelled = true;
    };
  }, [providerIds]);

  const handleInstallModel = useCallback(async () => {
    const providerId = installProviderId.trim();
    const modelId = installModelId.trim();
    if (!providerId || !modelId || isPulling) return;

    const capabilities = lifecycleCapabilities[providerId];
    if (capabilities?.pull !== "supported") {
      setLifecycleError(
        "Model installation is not supported by this provider.",
      );
      return;
    }

    const operationId = crypto.randomUUID();
    const model: ModelReference = { providerId, modelId };
    const request = { operationId, model };

    setLifecycleError(null);
    setIsPulling(true);
    setActivePull({ operationId, model });
    setPullProgress(null);

    const unsubscribe = window.nexus.providers.onPullProgress((progress) => {
      if (progress.operationId === operationId) setPullProgress(progress);
    });

    try {
      await window.nexus.providers.pullModel(request);
      await onModelsRefresh();
      setInstallModelId("");
    } catch (error) {
      setLifecycleError(
        error instanceof Error ? error.message : "Model installation failed.",
      );
    } finally {
      unsubscribe();
      setActivePull(null);
      setPullProgress(null);
      setIsPulling(false);
      setIsCancellingPull(false);
    }
  }, [
    installProviderId,
    installModelId,
    isPulling,
    lifecycleCapabilities,
    onModelsRefresh,
  ]);

  const handleCancelPull = useCallback(async () => {
    if (!activePull || isCancellingPull) return;
    setIsCancellingPull(true);
    try {
      await window.nexus.providers.cancelPull(activePull);
    } catch (error) {
      setLifecycleError(
        error instanceof Error ? error.message : "Unable to cancel download.",
      );
      setIsCancellingPull(false);
    }
  }, [activePull, isCancellingPull]);

  const handleDeleteModel = useCallback(async () => {
    if (!modelPendingDelete || isDeleting) return;
    const model: ModelReference = {
      providerId: modelPendingDelete.providerId,
      modelId: modelPendingDelete.modelId,
    };
    if (lifecycleCapabilities[model.providerId]?.delete !== "supported") {
      setLifecycleError("Model deletion is not supported by this provider.");
      return;
    }

    setIsDeleting(true);
    setLifecycleError(null);
    try {
      await window.nexus.providers.deleteModel({ model });
      setModelPendingDelete(null);
      setDetailsModel(null);
      await onModelsRefresh();
    } catch (error) {
      setLifecycleError(
        error instanceof Error ? error.message : "Model deletion failed.",
      );
    } finally {
      setIsDeleting(false);
    }
  }, [modelPendingDelete, isDeleting, lifecycleCapabilities, onModelsRefresh]);

  // CLOSE PICKER ON OUTSIDE CLICK

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        !modelPickerRef.current?.contains(target) &&
        !modelMenuRef.current?.contains(target)
      ) {
        setIsModelPickerOpen(false);
        setModelSearch("");
        setDetailsModel(null);
        setActiveFilterMenu(null);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // FOCUS SEARCH WHEN PICKER OPENS

  useEffect(() => {
    if (isModelPickerOpen && !detailsModel) {
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }, [isModelPickerOpen, detailsModel]);

  // MODEL PICKER

  const toggleModelPicker = () => {
    if (isGenerating) return;

    setIsModelPickerOpen((previous) => !previous);
    setModelSearch("");
    setDetailsModel(null);
    setActiveFilterMenu(null);
  };

  const completeModelSelection = (model: AIModel) => {
    onModelChange({
      providerId: model.providerId,
      modelId: model.modelId,
    });
    setModelRiskPrompt(null);
    setIsModelPickerOpen(false);
    setModelSearch("");
    setDetailsModel(null);
    setActiveFilterMenu(null);
  };

  const handleModelSelect = async (model: AIModel) => {
    if (isModelPreflightLoading) return;
    setIsModelPreflightLoading(true);
    try {
      const estimate = await window.nexus.hardware.estimateModel({
        providerId: model.providerId,
        modelId: model.modelId,
        metadata: model.metadata,
      });

      if (
        estimate.compatibility === "insufficient" ||
        estimate.compatibility === "limited"
      ) {
        setModelRiskPrompt({ model, estimate });
        return;
      }

      completeModelSelection(model);
    } catch (error) {
      // Estimation failure must not silently block user choice.
      // Show an explicit unknown-risk confirmation instead.
      const fallback: ModelResourceEstimate = {
        providerId: model.providerId,
        modelId: model.modelId,
        generatedAt: new Date().toISOString(),
        compatibility: "unknown",
        confidence: "low",
        assumptions: [],
        warnings: [
          error instanceof Error
            ? error.message
            : "Hardware compatibility could not be checked.",
        ],
        model: {
          parameterCount: model.metadata?.parameterCount ?? null,
          quantization: model.metadata?.quantization ?? null,
          contextLength: model.metadata?.contextLength ?? 4096,
          weightMemoryBytes: null,
        },
        memory: {
          estimatedWeightsBytes: null,
          estimatedKvCacheBytes: null,
          estimatedRuntimeOverheadBytes: 0,
          estimatedTotalBytes: null,
          availableSystemMemoryBytes: 0,
          requiredSystemMemoryBytes: null,
          systemMemoryHeadroomBytes: null,
          availableVramBytes: null,
          requiredVramForFullOffloadBytes: null,
          estimatedGpuOffloadPercent: null,
        },
        recommendation: {
          mode: "unknown",
          suggestedContextLength: 4096,
          message:
            "NEXUS could not verify this model's hardware compatibility.",
        },
      };
      setModelRiskPrompt({ model, estimate: fallback });
    } finally {
      setIsModelPreflightLoading(false);
    }
  };

  useEffect(() => {
    if (!detailsModel) {
      setDetailsEstimate(null);
      setDetailsEstimateError(null);
      setDetailsEstimateLoading(false);
      return;
    }

    let cancelled = false;
    setDetailsEstimateLoading(true);
    setDetailsEstimateError(null);
    window.nexus.hardware
      .estimateModel({
        providerId: detailsModel.providerId,
        modelId: detailsModel.modelId,
        metadata: detailsModel.metadata,
      })
      .then((estimate) => {
        if (!cancelled) setDetailsEstimate(estimate);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setDetailsEstimateError(
            error instanceof Error
              ? error.message
              : "Resource estimate unavailable.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setDetailsEstimateLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [detailsModel]);

  const handleShowDetails = (model: AIModel) => {
    setActiveFilterMenu(null);
    setDetailsModel(model);
  };

  const handlePickerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      if (activeFilterMenu) {
        setActiveFilterMenu(null);
      } else if (detailsModel) {
        setDetailsModel(null);
      } else {
        setIsModelPickerOpen(false);
        setModelSearch("");
      }
    }
  };

  // MESSAGE HANDLING

  const handleSend = async () => {
    const content = message.trim();

    if ((!content && attachments.length === 0) || !canSend) {
      return;
    }

    setIsSending(true);

    try {
      const imageAttachments = attachments.map((item) => item.attachment);

      await onSend(content, imageAttachments);

      setMessage("");
      setAttachments([]);
      setAttachmentError(null);
    } finally {
      setIsSending(false);
    }
  };
  const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
  const MAX_ATTACHMENTS = 4;

  const SUPPORTED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
  ];

  const handleImageSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);

    setAttachmentError(null);

    if (attachments.length + files.length > MAX_ATTACHMENTS) {
      setAttachmentError("You can attach a maximum of 4 images.");
      event.target.value = "";
      return;
    }

    const newAttachments: PendingImageAttachment[] = [];

    for (const file of files) {
      if (!SUPPORTED_IMAGE_TYPES.includes(file.type)) {
        setAttachmentError(`${file.name}: Unsupported image format.`);
        continue;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        setAttachmentError(`${file.name}: Image exceeds the 10 MB limit.`);
        continue;
      }

      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();

          reader.onload = () => {
            if (typeof reader.result !== "string") {
              reject(new Error("Unable to read image."));
              return;
            }

            resolve(reader.result);
          };

          reader.onerror = () => reject(new Error("Unable to read image."));

          reader.readAsDataURL(file);
        });

        const base64Data = dataUrl.split(",")[1];

        if (!base64Data) {
          throw new Error("Invalid image data.");
        }

        newAttachments.push({
          id: crypto.randomUUID(),
          previewUrl: dataUrl,
          attachment: {
            type: "image",
            mimeType: file.type as ProviderImageAttachment["mimeType"],
            data: base64Data,
            fileName: file.name,
            altText: file.name,
          },
        });
      } catch {
        setAttachmentError(`${file.name}: Failed to read image.`);
      }
    }

    setAttachments((current) => [...current, ...newAttachments]);
    event.target.value = "";
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSend();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void handleSend();
    }
  };

  const hasModels = models.length > 0;

  return (
    <form className="nexus-chat-composer" onSubmit={handleSubmit}>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        hidden
        onChange={(event) => void handleImageSelect(event)}
      />
      {attachments.length > 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            padding: 12,
          }}
        >
          {attachments.map((item) => (
            <div
              key={item.id}
              style={{
                position: "relative",
                width: 90,
                height: 90,
              }}
            >
              <img
                src={item.previewUrl}
                alt={item.attachment.altText ?? "Attached image"}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  borderRadius: 8,
                }}
              />

              <button
                type="button"
                onClick={() => handleRemoveAttachment(item.id)}
                aria-label={`Remove ${item.attachment.fileName}`}
                style={{
                  position: "absolute",
                  top: -7,
                  right: -7,
                  borderRadius: "50%",
                  width: 23,
                  height: 23,
                  border: 0,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {attachmentError && (
        <p role="alert" style={{ color: "#ef7777", padding: "0 12px" }}>
          {attachmentError}
        </p>
      )}
      <textarea
        className="nexus-chat-composer__input"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          disabled
            ? "Select a session to start chatting..."
            : !hasModels
              ? "Connect a provider and select a model..."
              : "Message NEXUS..."
        }
        rows={1}
        disabled={disabled || !hasModels || isGenerating}
        aria-label="Message input"
      />

      <div className="nexus-chat-composer__footer">
        <div
          className="nexus-chat-composer__model"
          ref={modelPickerRef}
          onKeyDown={handlePickerKeyDown}
        >
          <button
            type="button"
            className={`nexus-model-picker__trigger ${
              isModelPickerOpen ? "is-open" : ""
            }`}
            onClick={toggleModelPicker}
            disabled={!canChangeModel}
            aria-haspopup="listbox"
            aria-expanded={isModelPickerOpen}
            aria-label="Select AI model"
          >
            <span className="nexus-model-picker__trigger-icon">◈</span>

            <span className="nexus-model-picker__trigger-name">
              {selectedModelData?.displayName ??
                (hasModels ? "Select model" : "Install a model")}
            </span>

            <svg
              className="nexus-model-picker__chevron"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="m5 7.5 5 5 5-5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {isModelPickerOpen &&
            createPortal(
              <div
                ref={modelMenuRef}
                className="nexus-model-picker__menu nexus-model-picker__menu--portal"
                style={modelMenuStyle}
                onKeyDown={handlePickerKeyDown}
              >
                {!detailsModel ? (
                  <>
                    <div className="nexus-model-picker__header">
                      <div>
                        <span className="nexus-model-picker__eyebrow">
                          NEXUS MODEL HUB
                        </span>
                        <h3>Select a model</h3>
                      </div>

                      <span className="nexus-model-picker__count">
                        {filteredModels.length} / {models.length} models
                      </span>
                    </div>

                    <section
                      className="nexus-model-lifecycle"
                      style={{
                        margin: "0 14px 14px",
                        padding: 12,
                        border: "1px solid #34313f",
                        borderRadius: 10,
                        background: "#100f15",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                          marginBottom: 10,
                        }}
                      >
                        <strong style={{ color: "#f4f1fa", fontSize: 12 }}>
                          Install a model
                        </strong>
                        <span style={{ color: "#a78bfa", fontSize: 10 }}>
                          PROVIDER DOWNLOAD
                        </span>
                      </div>
                      <select
                        value={installProviderId}
                        onChange={(event) =>
                          setInstallProviderId(event.target.value)
                        }
                        disabled={isPulling || providerIds.length === 0}
                        aria-label="Installation provider"
                        style={{
                          width: "100%",
                          marginBottom: 8,
                          padding: "9px 10px",
                          color: "#f4f1fa",
                          background: "#17161e",
                          border: "1px solid #34313f",
                          borderRadius: 7,
                        }}
                      >
                        {providerIds.length === 0 && (
                          <option value="">No providers registered</option>
                        )}
                        {providerIds.map((providerId) => (
                          <option key={providerId} value={providerId}>
                            {providerId}
                          </option>
                        ))}
                      </select>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input
                          value={installModelId}
                          onChange={(event) =>
                            setInstallModelId(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void handleInstallModel();
                            }
                          }}
                          placeholder={
                            installProviderId === "ollama"
                              ? "e.g. qwen2.5:3b"
                              : "Enter provider model ID"
                          }
                          aria-label="Model name or tag"
                          disabled={isPulling || !installProviderId}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            padding: "9px 10px",
                            color: "#f4f1fa",
                            background: "#17161e",
                            border: "1px solid #34313f",
                            borderRadius: 7,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => void handleInstallModel()}
                          disabled={
                            isPulling ||
                            !installModelId.trim() ||
                            !installProviderId ||
                            lifecycleCapabilities[installProviderId]?.pull !==
                              "supported"
                          }
                          style={{
                            padding: "0 12px",
                            color: "white",
                            background: "#6d4aff",
                            border: 0,
                            borderRadius: 7,
                            cursor: "pointer",
                            opacity: isPulling ? 0.6 : 1,
                          }}
                        >
                          {isPulling ? "Installing…" : "Install"}
                        </button>
                      </div>
                      {isPulling && pullProgress && (
                        <div style={{ marginTop: 10 }}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: 8,
                              color: "#c9c5d3",
                              fontSize: 10,
                              marginBottom: 6,
                            }}
                          >
                            <span>
                              {pullProgress.statusMessage ||
                                pullProgress.status}
                            </span>
                            <span>
                              {pullProgress.totalBytes &&
                              pullProgress.completedBytes !== undefined
                                ? `${Math.min(100, Math.round((pullProgress.completedBytes / pullProgress.totalBytes) * 100))}%`
                                : formatBytes(pullProgress.completedBytes)}
                            </span>
                          </div>
                          {pullProgress.totalBytes &&
                            pullProgress.completedBytes !== undefined && (
                              <div
                                style={{
                                  height: 5,
                                  overflow: "hidden",
                                  background: "#34313f",
                                  borderRadius: 10,
                                }}
                              >
                                <div
                                  style={{
                                    width: `${Math.min(100, Math.max(0, (pullProgress.completedBytes / pullProgress.totalBytes) * 100))}%`,
                                    height: "100%",
                                    background: "#8b5cf6",
                                  }}
                                />
                              </div>
                            )}
                          <div
                            style={{
                              color: "#858191",
                              fontSize: 10,
                              marginTop: 5,
                            }}
                          >
                            {formatBytes(pullProgress.completedBytes)} /{" "}
                            {formatBytes(pullProgress.totalBytes)}
                          </div>
                        </div>
                      )}
                      {isPulling && (
                        <button
                          type="button"
                          onClick={() => void handleCancelPull()}
                          disabled={isCancellingPull}
                          style={{
                            marginTop: 9,
                            padding: "6px 10px",
                            color: "#fca5a5",
                            background: "transparent",
                            border: "1px solid #713b46",
                            borderRadius: 7,
                            cursor: "pointer",
                          }}
                        >
                          {isCancellingPull ? "Cancelling…" : "Cancel download"}
                        </button>
                      )}
                      {lifecycleError && (
                        <p
                          role="alert"
                          style={{
                            color: "#fca5a5",
                            fontSize: 11,
                            margin: "9px 0 0",
                          }}
                        >
                          {lifecycleError}
                        </p>
                      )}
                    </section>

                    <div className="nexus-model-picker__search">
                      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <circle
                          cx="8.8"
                          cy="8.8"
                          r="5.8"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        />
                        <path
                          d="m13.2 13.2 4 4"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>

                      <input
                        ref={searchInputRef}
                        type="text"
                        value={modelSearch}
                        onChange={(event) => setModelSearch(event.target.value)}
                        placeholder="Search models or providers..."
                        aria-label="Search models"
                      />

                      {modelSearch && (
                        <button
                          type="button"
                          className="nexus-model-picker__clear"
                          onClick={() => setModelSearch("")}
                          aria-label="Clear search"
                        >
                          ×
                        </button>
                      )}
                    </div>

                    <div className="nexus-model-picker__filters">
                      {renderFilterDropdown(
                        "provider",
                        "01 / PROVIDER",
                        providerFilter,
                        providerOptions,
                        setProviderFilter,
                      )}

                      {renderFilterDropdown(
                        "capability",
                        "02 / CAPABILITY",
                        capabilityFilter,
                        capabilityOptions,
                        (value) =>
                          setCapabilityFilter(value as CapabilityFilter),
                      )}

                      {renderFilterDropdown(
                        "sort",
                        "03 / SORT PROTOCOL",
                        modelSort,
                        sortOptions,
                        (value) => setModelSort(value as ModelSort),
                      )}
                    </div>

                    {hasActiveFilters && (
                      <div className="nexus-model-picker__filter-summary">
                        <span>
                          {filteredModels.length} matching models
                          {activeFilterCount > 0
                            ? ` · ${activeFilterCount} active filters`
                            : ""}
                        </span>

                        <button type="button" onClick={clearFilters}>
                          Reset filters ↺
                        </button>
                      </div>
                    )}

                    <div
                      className="nexus-model-picker__list"
                      role="listbox"
                      aria-label="Available AI models"
                    >
                      {filteredModels.length > 0 ? (
                        filteredModels.map((model) => {
                          const isSelected =
                            selectedModel !== null &&
                            getModelKey(model) === getModelKey(selectedModel);

                          return (
                            <div
                              className="nexus-model-picker__row"
                              key={getModelKey(model)}
                            >
                              <button
                                type="button"
                                className={`nexus-model-picker__option ${
                                  isSelected ? "is-selected" : ""
                                }`}
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => handleModelSelect(model)}
                              >
                                <span className="nexus-model-picker__model-icon">
                                  ◈
                                </span>

                                <span className="nexus-model-picker__model-info">
                                  <span className="nexus-model-picker__model-name">
                                    {model.displayName}
                                  </span>

                                  <span className="nexus-model-picker__provider">
                                    <span className="nexus-model-picker__provider-dot" />
                                    {model.providerId}
                                  </span>
                                </span>

                                {isSelected && (
                                  <svg
                                    className="nexus-model-picker__check"
                                    viewBox="0 0 20 20"
                                    fill="none"
                                    aria-hidden="true"
                                  >
                                    <path
                                      d="m4 10 4 4 8-8"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                )}
                              </button>

                              <button
                                type="button"
                                className="nexus-model-picker__info"
                                onClick={() => handleShowDetails(model)}
                                aria-label={`View details for ${model.displayName}`}
                                title="Model details"
                              >
                                <span aria-hidden="true">ⓘ</span>
                              </button>
                            </div>
                          );
                        })
                      ) : (
                        <div className="nexus-model-picker__empty">
                          <span>⌕</span>
                          <strong>No models found</strong>
                          <p>
                            Try changing your search or clearing the filters.
                          </p>

                          {hasActiveFilters && (
                            <button type="button" onClick={clearFilters}>
                              Clear all filters
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="nexus-model-picker__footer">
                      <span>Models managed by NEXUS</span>

                      <span className="nexus-model-picker__footer-brand">
                        N <span>MODEL HUB</span>
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="nexus-model-details__header">
                      <button
                        type="button"
                        className="nexus-model-details__back"
                        onClick={() => setDetailsModel(null)}
                      >
                        ← Back to models
                      </button>

                      <span className="nexus-model-picker__eyebrow">
                        MODEL INFORMATION
                      </span>

                      <h3>{detailsModel.displayName}</h3>

                      <span className="nexus-model-details__provider">
                        {detailsModel.providerId} · {detailsModel.modelId}
                      </span>
                    </div>

                    <div className="nexus-model-details__content">
                      <section className="nexus-model-details__section">
                        <h4>Model metadata</h4>

                        <div className="nexus-model-details__grid">
                          <div className="nexus-model-details__item">
                            <span>Family</span>
                            <strong>
                              {detailsModel.metadata?.family ?? "Unknown"}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Architecture</span>
                            <strong>
                              {detailsModel.metadata?.architecture ?? "Unknown"}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Parameters</span>
                            <strong>
                              {detailsModel.metadata?.parameterSize ??
                                "Unknown"}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Quantization</span>
                            <strong>
                              {detailsModel.metadata?.quantization ?? "Unknown"}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Format</span>
                            <strong>
                              {detailsModel.metadata?.format ?? "Unknown"}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Context length</span>
                            <strong>
                              {detailsModel.metadata?.contextLength !==
                              undefined
                                ? detailsModel.metadata.contextLength.toLocaleString()
                                : "Unknown"}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Layers</span>
                            <strong>
                              {detailsModel.metadata?.layerCount ?? "Unknown"}
                            </strong>
                          </div>
                          <div className="nexus-model-details__item">
                            <span>Attention heads</span>
                            <strong>
                              {detailsModel.metadata?.attentionHeads ??
                                "Unknown"}
                            </strong>
                          </div>
                          <div className="nexus-model-details__item">
                            <span>KV heads</span>
                            <strong>
                              {detailsModel.metadata?.keyValueHeads ??
                                "Unknown"}
                            </strong>
                          </div>
                          <div className="nexus-model-details__item">
                            <span>Embedding length</span>
                            <strong>
                              {detailsModel.metadata?.embeddingLength ??
                                "Unknown"}
                            </strong>
                          </div>
                          <div className="nexus-model-details__item">
                            <span>Ollama file type</span>
                            <strong>
                              {detailsModel.metadata?.fileType ?? "Unknown"}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Model size</span>
                            <strong>
                              {formatModelSize(
                                detailsModel.metadata?.sizeBytes,
                              )}
                            </strong>
                          </div>

                          <div className="nexus-model-details__item">
                            <span>Last modified</span>
                            <strong>
                              {formatDate(detailsModel.metadata?.modifiedAt)}
                            </strong>
                          </div>
                        </div>

                        {detailsModel.metadata?.digest && (
                          <div className="nexus-model-details__digest">
                            <span>Digest</span>
                            <code>{detailsModel.metadata.digest}</code>
                          </div>
                        )}
                      </section>

                      <section className="nexus-model-details__section">
                        <h4>Hardware compatibility & resource estimate</h4>
                        {detailsEstimateLoading ? (
                          <p className="nexus-resource-estimate__muted">
                            Checking current hardware and estimating model
                            requirements…
                          </p>
                        ) : detailsEstimateError ? (
                          <p className="nexus-resource-estimate__warning">
                            {detailsEstimateError}
                          </p>
                        ) : detailsEstimate ? (
                          <>
                            <div className="nexus-model-details__grid">
                              <div className="nexus-model-details__item">
                                <span>Compatibility</span>
                                <strong
                                  className={`nexus-resource-estimate__status is-${detailsEstimate.compatibility}`}
                                >
                                  {detailsEstimate.compatibility.toUpperCase()}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Execution mode</span>
                                <strong>
                                  {detailsEstimate.recommendation.mode.toUpperCase()}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Confidence</span>
                                <strong>
                                  {detailsEstimate.confidence.toUpperCase()}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Estimated total memory</span>
                                <strong>
                                  {formatBytes(
                                    detailsEstimate.memory
                                      .estimatedTotalBytes ?? undefined,
                                  )}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Model weights</span>
                                <strong>
                                  {formatBytes(
                                    detailsEstimate.memory
                                      .estimatedWeightsBytes ?? undefined,
                                  )}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>KV cache</span>
                                <strong>
                                  {formatBytes(
                                    detailsEstimate.memory
                                      .estimatedKvCacheBytes ?? undefined,
                                  )}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Runtime overhead</span>
                                <strong>
                                  {formatBytes(
                                    detailsEstimate.memory
                                      .estimatedRuntimeOverheadBytes,
                                  )}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Available system RAM</span>
                                <strong>
                                  {formatBytes(
                                    detailsEstimate.memory
                                      .availableSystemMemoryBytes,
                                  )}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Available VRAM</span>
                                <strong>
                                  {formatBytes(
                                    detailsEstimate.memory.availableVramBytes ??
                                      undefined,
                                  )}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Estimated GPU offload</span>
                                <strong>
                                  {detailsEstimate.memory
                                    .estimatedGpuOffloadPercent === null
                                    ? "Unavailable"
                                    : `${detailsEstimate.memory.estimatedGpuOffloadPercent}%`}
                                </strong>
                              </div>
                              <div className="nexus-model-details__item">
                                <span>Suggested context</span>
                                <strong>
                                  {detailsEstimate.recommendation.suggestedContextLength.toLocaleString()}
                                </strong>
                              </div>
                            </div>
                            <p className="nexus-resource-estimate__message">
                              {detailsEstimate.recommendation.message}
                            </p>
                            {detailsEstimate.warnings.length > 0 && (
                              <div className="nexus-resource-estimate__notes">
                                <strong>Warnings</strong>
                                {detailsEstimate.warnings.map(
                                  (warning, index) => (
                                    <p key={index}>{warning}</p>
                                  ),
                                )}
                              </div>
                            )}
                            {detailsEstimate.assumptions.length > 0 && (
                              <div className="nexus-resource-estimate__notes">
                                <strong>Estimation assumptions</strong>
                                {detailsEstimate.assumptions.map(
                                  (assumption, index) => (
                                    <p key={index}>{assumption}</p>
                                  ),
                                )}
                              </div>
                            )}
                          </>
                        ) : null}
                      </section>

                      <section className="nexus-model-details__section">
                        <h4>Capabilities</h4>

                        <div className="nexus-model-details__capabilities">
                          {Object.entries(capabilityLabels).map(
                            ([key, label]) => {
                              const status =
                                detailsModel.capabilities[
                                  key as keyof typeof detailsModel.capabilities
                                ];

                              return (
                                <div
                                  className="nexus-model-details__capability"
                                  key={key}
                                >
                                  <span>{label}</span>

                                  <span
                                    className={`nexus-model-details__status is-${status ?? "unknown"}`}
                                  >
                                    {formatCapabilityStatus(status)}
                                  </span>
                                </div>
                              );
                            },
                          )}
                        </div>
                      </section>
                    </div>

                    <div className="nexus-model-details__footer">
                      <span>
                        Information provided by {detailsModel.providerId}
                      </span>

                      <div style={{ display: "flex", gap: 8 }}>
                        {lifecycleCapabilities[detailsModel.providerId]
                          ?.delete === "supported" && (
                          <button
                            type="button"
                            onClick={() => setModelPendingDelete(detailsModel)}
                            disabled={isDeleting}
                            style={{
                              color: "#fca5a5",
                              background: "transparent",
                              border: "1px solid #713b46",
                              borderRadius: 7,
                              padding: "8px 10px",
                            }}
                          >
                            Delete model
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleModelSelect(detailsModel)}
                        >
                          Select this model
                        </button>
                      </div>
                    </div>
                  </>
                )}
                {modelRiskPrompt && (
                  <div
                    role="alertdialog"
                    aria-modal="true"
                    aria-label="Model hardware compatibility warning"
                    className="nexus-model-risk-overlay"
                  >
                    <div className="nexus-model-risk-dialog">
                      <div className="nexus-model-risk-title">
                        <span aria-hidden="true">⚠</span>
                        <div>
                          <h3>Hardware compatibility warning</h3>
                          <p>
                            {modelRiskPrompt.model.displayName} may exceed
                            available resources.
                          </p>
                        </div>
                      </div>
                      <div className="nexus-model-risk-stats">
                        <div>
                          <span>Estimated memory</span>
                          <strong>
                            {formatBytes(
                              modelRiskPrompt.estimate.memory
                                .estimatedTotalBytes ?? undefined,
                            )}
                          </strong>
                        </div>
                        <div>
                          <span>Available RAM</span>
                          <strong>
                            {formatBytes(
                              modelRiskPrompt.estimate.memory
                                .availableSystemMemoryBytes || undefined,
                            )}
                          </strong>
                        </div>
                        <div>
                          <span>Available VRAM</span>
                          <strong>
                            {formatBytes(
                              modelRiskPrompt.estimate.memory
                                .availableVramBytes ?? undefined,
                            )}
                          </strong>
                        </div>
                        <div>
                          <span>Compatibility</span>
                          <strong>
                            {modelRiskPrompt.estimate.compatibility.toUpperCase()}
                          </strong>
                        </div>
                      </div>
                      <p className="nexus-model-risk-message">
                        {modelRiskPrompt.estimate.recommendation.message}
                      </p>
                      <strong>Possible consequences</strong>
                      <ul>
                        <li>
                          Model loading may fail with an out-of-memory error.
                        </li>
                        <li>
                          Runtime may fall back to system RAM/CPU and become
                          slower.
                        </li>
                        <li>
                          High memory pressure may make other applications
                          unresponsive.
                        </li>
                      </ul>
                      <p className="nexus-model-risk-disclaimer">
                        These are possible outcomes, not guaranteed predictions.
                        NEXUS will report actual runtime errors and resource
                        pressure separately.
                      </p>
                      {modelRiskPrompt.estimate.warnings.map(
                        (warning, index) => (
                          <p
                            className="nexus-resource-estimate__warning"
                            key={index}
                          >
                            {warning}
                          </p>
                        ),
                      )}
                      <div className="nexus-model-risk-actions">
                        <button
                          type="button"
                          onClick={() => setModelRiskPrompt(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            completeModelSelection(modelRiskPrompt.model)
                          }
                        >
                          Select anyway
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {modelPendingDelete && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Confirm model deletion"
                    style={{
                      position: "absolute",
                      inset: 0,
                      zIndex: 5,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 18,
                      background: "rgba(8, 7, 12, 0.88)",
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        padding: 18,
                        background: "#201d29",
                        border: "1px solid #51445f",
                        borderRadius: 12,
                      }}
                    >
                      <h3
                        style={{
                          color: "#f4f1fa",
                          margin: "0 0 8px",
                          fontSize: 15,
                        }}
                      >
                        Delete this model?
                      </h3>
                      <p
                        style={{
                          color: "#b8b3c5",
                          fontSize: 12,
                          lineHeight: 1.5,
                        }}
                      >
                        This will remove{" "}
                        <strong>{modelPendingDelete.modelId}</strong> from{" "}
                        {modelPendingDelete.providerId}. This action cannot be
                        undone.
                      </p>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setModelPendingDelete(null)}
                          disabled={isDeleting}
                          style={{
                            padding: "8px 11px",
                            color: "#ddd6e8",
                            background: "transparent",
                            border: "1px solid #51445f",
                            borderRadius: 7,
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteModel()}
                          disabled={isDeleting}
                          style={{
                            padding: "8px 11px",
                            color: "white",
                            background: "#b42336",
                            border: 0,
                            borderRadius: 7,
                          }}
                        >
                          {isDeleting ? "Deleting…" : "Delete model"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>,
              document.body,
            )}
        </div>

        <div className="nexus-chat-composer__actions">
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={disabled || !hasModels || isGenerating}
            aria-label="Attach images"
          >
            + Image
          </button>
          <span className="nexus-chat-composer__hint">
            Enter to send · Shift + Enter for new line
          </span>

          {isGenerating ? (
            <button
              type="button"
              className="nexus-chat-composer__stop"
              onClick={onStop}
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              className="nexus-chat-composer__send"
              disabled={!canSend}
              aria-label="Send message"
            >
              ↑
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
