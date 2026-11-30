
export interface ModelReference {
  providerId: string;
  modelId: string;
}

export function getModelKey(model: ModelReference): string {
  return `${model.providerId}:${model.modelId}`;
}
