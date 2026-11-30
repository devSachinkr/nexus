
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import type { AIModel } from "../../../../main/providers/core/types";
import type { ModelReference } from "../../types/model";
import { getModelKey } from "../../types/model";

import "../../styles/globals.css";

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
  onSend: (message: string) => Promise<void>;
  onStop: () => void;
  isGenerating: boolean;
  disabled?: boolean;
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
}: ChatComposerProps) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const [isModelPickerOpen, setIsModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [detailsModel, setDetailsModel] = useState<AIModel | null>(null);

  const [providerFilter, setProviderFilter] = useState("all");
  const [capabilityFilter, setCapabilityFilter] =
    useState<CapabilityFilter>("all");
  const [modelSort, setModelSort] = useState<ModelSort>("name");

  const [activeFilterMenu, setActiveFilterMenu] =
    useState<FilterMenu>(null);

  const modelPickerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const canSend =
    message.trim().length > 0 &&
    Boolean(selectedModel) &&
    models.length > 0 &&
    !isGenerating &&
    !isSending &&
    !disabled;

  const selectedModelData = selectedModel
    ? models.find(
        (model) => getModelKey(model) === getModelKey(selectedModel),
      )
    : undefined;

  const providers = useMemo(
    () => [...new Set(models.map((model) => model.providerId))].sort(),
    [models],
  );

  const filteredModels = useMemo(() => {
    const search = modelSearch.toLowerCase().trim();

    const result = models.filter((model) => {
      const matchesSearch =
        model.displayName.toLowerCase().includes(search) ||
        model.modelId.toLowerCase().includes(search) ||
        model.providerId.toLowerCase().includes(search);

      const matchesProvider =
        providerFilter === "all" ||
        model.providerId === providerFilter;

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
          return (
            (b.metadata?.sizeBytes ?? -1) -
            (a.metadata?.sizeBytes ?? -1)
          );

        default:
          return a.displayName.localeCompare(b.displayName);
      }
    });
  }, [
    models,
    modelSearch,
    providerFilter,
    capabilityFilter,
    modelSort,
  ]);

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

  const canChangeModel = models.length > 0 && !isGenerating && !disabled;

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
    setActiveFilterMenu((current) => current === menu ? null : menu);
  };

  const renderFilterDropdown = (
    id: Exclude<FilterMenu, null>,
    label: string,
    value: string,
    options: FilterOption[],
    onSelect: (value: string) => void,
  ) => {
    const isOpen = activeFilterMenu === id;
    const selectedOption = options.find(
      (option) => option.value === value,
    );

    return (
      <div
        className={`nexus-filter-dropdown ${
          isOpen ? "is-open" : ""
        }`}
      >
        <button
          type="button"
          className="nexus-filter-dropdown__trigger"
          onClick={() => handleFilterMenuToggle(id)}
          aria-haspopup="menu"
          aria-expanded={isOpen}
        >
          <span className="nexus-filter-dropdown__label">
            <span className="nexus-filter-dropdown__eyebrow">
              {label}
            </span>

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
                    <span className="nexus-filter-dropdown__selected">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // CLOSE PICKER ON OUTSIDE CLICK

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        modelPickerRef.current &&
        !modelPickerRef.current.contains(event.target as Node)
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
    if (!canChangeModel) return;

    setIsModelPickerOpen((previous) => !previous);
    setModelSearch("");
    setDetailsModel(null);
    setActiveFilterMenu(null);
  };

  const handleModelSelect = (model: AIModel) => {
    onModelChange({
      providerId: model.providerId,
      modelId: model.modelId,
    });

    setIsModelPickerOpen(false);
    setModelSearch("");
    setDetailsModel(null);
    setActiveFilterMenu(null);
  };

  const handleShowDetails = (model: AIModel) => {
    setActiveFilterMenu(null);
    setDetailsModel(model);
  };

  const handlePickerKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
  ) => {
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

    if (!content || !canSend) return;

    setIsSending(true);

    try {
      await onSend(content);
      setMessage("");
    } finally {
      setIsSending(false);
    }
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
                (hasModels ? "Select model" : "No models available")}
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

          {isModelPickerOpen && (
            <div className="nexus-model-picker__menu">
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

                  <div className="nexus-model-picker__search">
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      aria-hidden="true"
                    >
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
                          getModelKey(model) ===
                            getModelKey(selectedModel);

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
                            {detailsModel.metadata?.parameterSize ?? "Unknown"}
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
                            {detailsModel.metadata?.contextLength !== undefined
                              ? detailsModel.metadata.contextLength.toLocaleString()
                              : "Unknown"}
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

                    <button
                      type="button"
                      onClick={() => handleModelSelect(detailsModel)}
                    >
                      Select this model
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="nexus-chat-composer__actions">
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
