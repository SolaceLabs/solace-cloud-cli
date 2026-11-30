export interface EventBrokerServiceVersion {
  capabilities?: string[]
  containerImageTag?: string
  currentMcaVersion?: string
  endOfFullSupport?: string
  endOfTechnicalSupport?: string
  id: string
  minimumK8sVersion?: string
  minimumMcaVersion?: string
  recommended?: boolean
  releaseChannel?: string
  releaseDate?: string
  releaseNotes?: string
  supportedServiceClasses?: string[]
  type?: string
  version?: string
}

export interface BrokerVersionListApiResponse {
  data: EventBrokerServiceVersion[]
  meta?: {
    pagination?: {
      count: number
      nextPage: null | string
      pageNumber: number
      pageSize: number
      totalPages: number
    }
  }
}
