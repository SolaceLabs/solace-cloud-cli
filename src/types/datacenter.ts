export interface Location {
  continent: string
  latitude: string
  longitude: string
}

export interface Datacenter {
  available?: boolean
  cloudAgentVersion?: string
  createdBy?: string
  createdTime?: string
  datacenterType?: string
  environmentId?: string
  id: string
  k8sServiceType?: string
  location?: Location
  name?: string
  numSupportedPrivateEndpoints?: number
  numSupportedPublicEndpoints?: number
  operState?: string
  organizationId?: string
  provider?: string
  regionId?: string
  selfServeEventBrokerUpgradesEnabled?: boolean
  supportedServiceClasses?: string[]
  type?: string
  updatedBy?: string
  updatedTime?: string
  visible?: boolean
}

export interface DatacenterListApiResponse {
  data: Datacenter[]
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
